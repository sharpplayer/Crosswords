package com.crosswords;

import jakarta.servlet.http.HttpServletResponse;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
public class CrosswordWordController {
    private final JdbcTemplate jdbc;
    private final AccountAccess access;

    public CrosswordWordController(JdbcTemplate jdbc, AccountAccess access) {
        this.jdbc = jdbc;
        this.access = access;
    }

    @GetMapping("/api/designer/words")
    List<Map<String, Object>> words(Authentication authentication, @RequestParam String pattern,
            CsrfToken csrf, HttpServletResponse response) {
        access.requireAdmin(authentication);
        if (!pattern.matches("[A-Z.]{2,30}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Use 2 to 30 letters or dots.");
        }
        response.setHeader("X-CSRF-Header", csrf.getHeaderName());
        response.setHeader("X-CSRF-Token", csrf.getToken());
        Map<String, List<String>> matches = new LinkedHashMap<>();
        jdbc.query("""
                SELECT w.word, v.version
                FROM (SELECT word FROM crossword_words WHERE LENGTH(word) = ? AND word LIKE ?
                      ORDER BY word LIMIT 100) w
                LEFT JOIN crossword_word_versions v ON v.word = w.word
                ORDER BY w.word, v.version
                """, rs -> {
                    List<String> versions = matches.computeIfAbsent(rs.getString("word"), ignored -> new ArrayList<>());
                    String version = rs.getString("version");
                    if (version != null) {
                        versions.add(version);
                    }
                }, pattern.length(), pattern.replace('.', '_'));
        return matches.entrySet().stream()
                .map(entry -> Map.<String, Object>of("word", entry.getKey(), "versions", entry.getValue()))
                .toList();
    }

    @GetMapping("/api/designer/words/codeword-bank")
    List<String> codewordBank(Authentication authentication) {
        access.requireAdmin(authentication);
        return jdbc.queryForList("SELECT word FROM crossword_words ORDER BY word", String.class);
    }

    record LetterTemplate(Integer position, String template) {}

    @GetMapping("/api/designer/words/letter-counts")
    Map<String, Long> letterCounts(Authentication authentication, @RequestParam("pattern") String pattern) {
        access.requireAdmin(authentication);
        if (pattern.length() < 2 || pattern.length() > 50 || !pattern.matches("[A-Z.]*[*][A-Z.]*")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mark one empty square with *.");
        }
        Map<String, Long> counts = new LinkedHashMap<>();
        jdbc.query("""
                SELECT SUBSTRING(word, ?, 1) AS letter, COUNT(*)
                FROM crossword_words WHERE LENGTH(word) = ? AND word LIKE ?
                GROUP BY letter
                """, rs -> {
                    counts.put(rs.getString(1), rs.getLong(2));
                }, pattern.indexOf('*') + 1, pattern.length(), pattern.replace('.', '_').replace('*', '_'));
        return counts;
    }

    @GetMapping("/api/designer/words/pair-counts")
    Map<String, Long> pairCounts(Authentication authentication, @RequestParam("pattern") String pattern) {
        access.requireAdmin(authentication);
        if (pattern.length() > 50 || !pattern.matches("[A-Z.]*[*][A-Z.]*[*][A-Z.]*")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mark two empty squares with *.");
        }
        Map<String, Long> counts = new LinkedHashMap<>();
        jdbc.query("""
                SELECT CONCAT(SUBSTRING(word, ?, 1), SUBSTRING(word, ?, 1)) AS letters, COUNT(*)
                FROM crossword_words WHERE LENGTH(word) = ? AND word LIKE ?
                GROUP BY letters
                """, rs -> {
                    counts.put(rs.getString(1), rs.getLong(2));
                }, pattern.indexOf('*') + 1, pattern.lastIndexOf('*') + 1,
                pattern.length(), pattern.replace('.', '_').replace('*', '_'));
        return counts;
    }

    @GetMapping("/api/designer/words/counts")
    Map<String, Long> counts(Authentication authentication, @RequestParam("patterns") List<String> patterns) {
        access.requireAdmin(authentication);
        if (patterns.size() > 50 || patterns.stream().anyMatch(p -> !p.matches("[A-Z.]{2,50}"))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid word patterns.");
        }
        Map<String, Long> result = new LinkedHashMap<>();
        for (String pattern : patterns) {
            result.computeIfAbsent(pattern, key -> countMatches(key.replace('.', '_'), 10));
        }
        return result;
    }

    private long countMatches(String pattern, int limit) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) FROM (
                    SELECT 1 FROM crossword_words WHERE LENGTH(word) = ? AND word LIKE ? LIMIT ?
                ) matches
                """, Long.class, pattern.length(), pattern, limit);
    }

    @PostMapping("/api/designer/words/score")
    List<Integer> score(Authentication authentication, @RequestBody List<LetterTemplate> entries,
            HttpServletResponse response) {
        access.requireAdmin(authentication);
        Map<String, Long> counts = new LinkedHashMap<>();
        var positions = new LinkedHashSet<Integer>();
        long lowest = Long.MAX_VALUE;
        for (LetterTemplate entry : entries) {
            if (entry == null || entry.position() == null || entry.position() < 0
                    || entry.template() == null || !entry.template().matches("[a-zA-Z._]{2,50}")) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid position or word template.");
            }
            String pattern = entry.template().toUpperCase(Locale.ROOT).replace('.', '_');
            long count = counts.computeIfAbsent(pattern, key -> countMatches(key, 100));
            if (count < lowest) {
                lowest = count;
                positions.clear();
            }
            if (count == lowest) {
                positions.add(entry.position());
            }
        }
        if (!positions.isEmpty()) {
            response.setHeader("X-Word-Score", Long.toString(lowest));
        }
        return List.copyOf(positions);
    }

    @GetMapping("/api/designer/words/{word}")
    Map<String, Object> word(Authentication authentication, @PathVariable String word, CsrfToken csrf) {
        access.requireAdmin(authentication);
        validateWord(word);
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM crossword_words WHERE word = ?", Integer.class, word);
        return Map.of("word", word, "exists", count > 0, "versions", versions(word),
                "csrfHeader", csrf.getHeaderName(), "csrfToken", csrf.getToken());
    }

    @PutMapping("/api/designer/words/{word}/versions")
    @Transactional
    Map<String, Object> updateVersions(Authentication authentication, @PathVariable String word,
            @RequestBody List<String> requestedVersions) {
        access.requireAdmin(authentication);
        validateWord(word);
        if (requestedVersions == null || requestedVersions.isEmpty() || requestedVersions.size() > 10
                || requestedVersions.stream().anyMatch(version -> version == null || !version.matches("[A-Z0-9]{2,20}"))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid Bible versions.");
        }
        var unique = new LinkedHashSet<>(requestedVersions);
        if (unique.contains("NONE") && unique.size() > 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Generic words cannot have translation tags.");
        }
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM crossword_words WHERE word = ?", Integer.class, word);
        if (count == 0) {
            jdbc.update("INSERT INTO crossword_words (word) VALUES (?)", word);
        }
        jdbc.update("DELETE FROM crossword_word_versions WHERE word = ?", word);
        for (String version : unique) {
            jdbc.update("INSERT INTO crossword_word_versions (word, version) VALUES (?, ?)", word, version);
        }
        return Map.of("word", word, "exists", true, "versions", versions(word));
    }

    private List<String> versions(String word) {
        return jdbc.queryForList("SELECT version FROM crossword_word_versions WHERE word = ? ORDER BY version",
                String.class, word);
    }

    private static void validateWord(String word) {
        if (!word.matches("[A-Z]{2,30}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid word.");
        }
    }
}

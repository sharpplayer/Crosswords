package com.crosswords;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
public class PuzzleSearchController {
    private final JdbcTemplate jdbc;
    private final AccountAccess access;

    public PuzzleSearchController(JdbcTemplate jdbc, AccountAccess access) {
        this.jdbc = jdbc;
        this.access = access;
    }

    @GetMapping("/api/puzzles")
    Map<String, Object> search(Authentication authentication,
            @RequestParam(defaultValue = "") String name,
            @RequestParam(defaultValue = "") String type,
            @RequestParam(defaultValue = "all") String completed,
            @RequestParam(defaultValue = "recent") String sort,
            @RequestParam(defaultValue = "false") boolean underTest,
            @RequestParam(defaultValue = "") String releaseStatus,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size, CsrfToken csrf) {
        var account = access.requireLibraryAccount(authentication);
        String selectedStatus = releaseStatus.isEmpty() ? (underTest ? "underTest" : "released") : releaseStatus;
        if (("underTest".equals(selectedStatus) || "any".equals(selectedStatus)) && !account.canTest()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        if (!Set.of("", "crossword", "story", "riddle", "wordsearch", "tangle", "codeword", "jigsaw").contains(type)
                || !Set.of("all", "yes", "no").contains(completed)
                || !Set.of("recent", "likes", "incomplete").contains(sort)
                || !Set.of("released", "underTest", "any").contains(selectedStatus)
                || page < 0 || page > 1000000 || size < 1 || size > 100 || name.length() > 240) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid search parameters.");
        }
        String from = """
                FROM crossword_puzzles p
                LEFT JOIN puzzle_completions mine ON mine.puzzle_id = p.id AND mine.solver_key = ?
                """;
        List<Object> parameters = new ArrayList<>();
        parameters.add(PuzzleCompletions.accountSolver(account.email()));
        String where = " WHERE 1 = 1";
        if ("released".equals(selectedStatus)) {
            where += " AND NOT p.under_test";
            if (!account.canPlayReleased()) {
                where += " AND FALSE";
            }
        } else if ("underTest".equals(selectedStatus) || !account.canPlayReleased()) {
            where += " AND p.under_test";
        }
        if (!name.isBlank()) {
            where += " AND LOWER(p.title) LIKE ? ESCAPE '!'";
            parameters.add("%" + name.trim().toLowerCase(Locale.ROOT).replace("!", "!!").replace("%", "!%")
                    .replace("_", "!_") + "%");
        }
        if (!type.isEmpty()) {
            where += " AND p.type = ?";
            parameters.add(type);
        }
        if (!"all".equals(completed)) {
            where += "yes".equals(completed) ? " AND mine.puzzle_id IS NOT NULL" : " AND mine.puzzle_id IS NULL";
        }
        long total = jdbc.queryForObject("SELECT COUNT(*) " + from + where, Long.class, parameters.toArray());
        String order = switch (sort) {
            case "likes" -> "like_count DESC, p.created_at DESC, p.id";
            case "incomplete" -> "CASE WHEN mine.puzzle_id IS NULL THEN 0 ELSE 1 END, p.created_at DESC, p.id";
            default -> "p.created_at DESC, p.id";
        };
        String counts = account.admin() || "likes".equals(sort)
                ? ", (SELECT COUNT(*) FROM puzzle_likes l WHERE l.puzzle_id = p.id) AS like_count" : "";
        if (account.admin()) {
            counts += ", (SELECT COUNT(*) FROM puzzle_completions c WHERE c.puzzle_id = p.id) AS completion_count";
        }
        parameters.add(size);
        parameters.add((long) page * size);
        List<Map<String, Object>> items = jdbc.query("SELECT p.id, p.title, p.type, p.created_at, p.under_test, mine.puzzle_id AS completed_id"
                + counts + " " + from + where + " ORDER BY " + order + " LIMIT ? OFFSET ?", (rs, row) -> {
                    Map<String, Object> item = new HashMap<>();
                    item.put("puzzleId", rs.getString("id"));
                    item.put("title", rs.getString("title"));
                    item.put("type", rs.getString("type"));
                    item.put("completed", rs.getObject("completed_id") != null);
                    item.put("url", "/puzzles/" + rs.getString("id"));
                    if (account.admin()) {
                        item.put("released", !rs.getBoolean("under_test"));
                        item.put("likes", rs.getLong("like_count"));
                        item.put("completions", rs.getLong("completion_count"));
                    }
                    return item;
                }, parameters.toArray());
        Map<String, Object> result = new HashMap<>(Map.of("items", items, "total", total, "page", page, "size", size));
        if (account.admin()) {
            result.put("csrfToken", csrf.getToken());
            result.put("csrfHeader", csrf.getHeaderName());
        }
        return result;
    }

    @PutMapping("/api/puzzles/{puzzleId}/release")
    ResponseEntity<Void> setReleased(@PathVariable UUID puzzleId, @RequestBody ReleaseUpdate update,
            Authentication authentication) {
        access.requireAdmin(authentication);
        if (update.released() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        int updated = jdbc.update("UPDATE crossword_puzzles SET under_test = ? WHERE id = ?", !update.released(), puzzleId);
        return updated == 0 ? ResponseEntity.notFound().build() : ResponseEntity.noContent().build();
    }

    @PutMapping("/api/account/tester")
    ResponseEntity<Void> setTester(@RequestBody TesterUpdate update, Authentication authentication) {
        access.requireAdmin(authentication);
        if (update.email() == null || update.email().isBlank() || update.email().length() > 320 || update.tester() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        int updated = jdbc.update("UPDATE accounts SET is_tester = ? WHERE email = ?",
                update.tester(), update.email().trim().toLowerCase(Locale.ROOT));
        return updated == 0 ? ResponseEntity.notFound().build() : ResponseEntity.noContent().build();
    }

    record ReleaseUpdate(Boolean released) { }
    record TesterUpdate(String email, Boolean tester) { }
}

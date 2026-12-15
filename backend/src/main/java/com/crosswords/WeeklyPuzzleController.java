package com.crosswords;

import java.io.IOException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.Authentication;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@RestController
public class WeeklyPuzzleController {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final Clock clock;
    private final ZoneId weeklyZone;
    private final AccountAccess access;

    public WeeklyPuzzleController(JdbcTemplate jdbc, ObjectMapper mapper, Clock clock,
            @Value("${app.weekly-zone:Europe/London}") String weeklyZone, AccountAccess access) {
        this.jdbc = jdbc;
        this.mapper = mapper;
        this.clock = clock;
        this.weeklyZone = ZoneId.of(weeklyZone);
        this.access = access;
    }

    @GetMapping("/api/featured/weekly")
    ResponseEntity<WeeklyAppearance> currentWeekly() {
        LocalDate today = today();
        List<WeeklyAppearance> appearances = jdbc.query("""
                SELECT w.starts_on, p.id, p.title, p.type, p.slug
                FROM weekly_appearances w
                JOIN crossword_puzzles p ON p.id = w.puzzle_id
                WHERE w.starts_on BETWEEN ? AND ? AND NOT p.under_test
                ORDER BY w.starts_on DESC
                LIMIT 1
                """, (result, row) -> {
                    LocalDate date = result.getObject("starts_on", LocalDate.class);
                    return new WeeklyAppearance(date, (UUID) result.getObject("id"),
                            result.getString("title"), result.getString("type"),
                            result.getString("slug"), "/weekly/" + date);
                }, today.minusDays(6), today);
        if (appearances.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok(appearances.get(0));
    }

    @GetMapping("/api/weekly/{date}")
    ResponseEntity<Map<String, Object>> weeklyPuzzle(@PathVariable LocalDate date, Authentication authentication) throws IOException {
        if (date.isAfter(today())) {
            return ResponseEntity.notFound().build();
        }
        boolean archived = date.isBefore(today().minusDays(27)) && !access.subscribed(authentication);
        List<UUID> ids = releasedWeeklyIds(date);
        if (ids.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        return puzzle(ids.get(0), date, archived, true, false);
    }

    @GetMapping("/api/puzzles/{puzzleId}")
    ResponseEntity<Map<String, Object>> directPuzzle(@PathVariable UUID puzzleId,
            @RequestParam(defaultValue = "false") boolean expiredPreview, Authentication authentication) throws IOException {
        AccountAccess.Access account = access.requireLibraryAccount(authentication);
        if (expiredPreview && !account.admin()) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        return puzzle(puzzleId, null, expiredPreview, account.canPlayReleased(), account.canTest());
    }

    private ResponseEntity<Map<String, Object>> puzzle(UUID puzzleId, LocalDate date, boolean archived,
            boolean releasedAllowed, boolean underTestAllowed) {
        List<Map<String, Object>> puzzles = jdbc.query("""
                SELECT p.id, p.type, p.slug, p.title, p.definition, p.under_test
                FROM crossword_puzzles p
                WHERE p.id = ? AND CASE WHEN p.under_test THEN ? ELSE ? END
                """, (result, row) -> {
                    JsonNode definition = mapper.readTree(result.getString("definition"));
                    String type = result.getString("type");
                    Map<String, Object> response = new HashMap<>(Map.of(
                            "appearanceDate", date == null ? "" : date,
                            "puzzleId", result.getObject("id"),
                            "type", type,
                            "slug", result.getString("slug"),
                            "title", result.getString("title"),
                            "access", archived ? "PREVIEW" : "FULL",
                            "underTest", result.getBoolean("under_test")));
                    if ("riddle".equals(type)) {
                        response.putAll(RiddleDefinition.publicFields(definition, archived));
                        return response;
                    }
                    if ("codeword".equals(type)) {
                        response.put("grid", definition.path("grid"));
                        response.put("hints", definition.path("hints"));
                        String alphabet = definition.path("alphabet").asText();
                        response.put("hintLetters", definition.path("hints").values().stream()
                                .map(number -> String.valueOf(alphabet.charAt(number.asInt() - 1))).toList());
                        response.put("versePattern", definition.path("verse").values().stream()
                                .map(verseRow -> verseRow.asText().replaceAll("[A-Z]", ".")).toList());
                        response.put("verseNumbers", definition.path("verse").values().stream()
                                .map(verseRow -> verseRow.asText().chars().mapToObj(letter ->
                                        letter == '#' ? 0 : alphabet.indexOf(letter) + 1).toList()).toList());
                        return response;
                    }
                    if ("jigsaw".equals(type)) {
                        JsonNode solution = definition.path("solution");
                        response.put("grid", java.util.Collections.nCopies(solution.size(), ".".repeat(solution.get(0).asText().length())));
                        List<Map<String, Object>> pieces = JigsawDefinition.pieces(solution);
                        response.put("pieces", archived ? pieces.subList(0, Math.min(3, pieces.size())) : pieces);
                        response.put("clues", archived ? archivedClues(definition.path("clues"), definition.path("archiveClues")) : definition.path("clues"));
                        response.put("note", definition.path("note").asText(""));
                        return response;
                    }
                    response.put("grid", definition.path("grid"));
                    if ("wordsearch".equals(type)) {
                        JsonNode words = definition.path("words");
                        response.put("words", archived
                                ? words.values().stream().map(JsonNode::asText).sorted().limit(2).toList()
                                : words);
                        response.put("clueNote", definition.path("clueNote").asText(""));
                        response.put("hasMysteryPhrase", definition.has("mysteryPhrase"));
                        if (definition.has("mysteryPhrase")) {
                            response.put("mysteryLength", definition.path("mysteryPhrase").asText().replace(" ", "").length());
                        }
                        return response;
                    }
                    Object visibleClues = archived
                            ? archivedClues(definition.path("clues"), definition.path("archiveClues"))
                            : definition.path("clues");
                    response.put("clues", visibleClues);
                    if (definition.has("note")) {
                        response.put("note", definition.path("note").asText());
                    }
                    if ("tangle".equals(type)) {
                        response.put("choices", definition.path("choices"));
                    }
                    if ("story".equals(type)) {
                        response.putAll(StoryDefinition.publicFields(definition, archived));
                    }
                    return response;
                }, puzzleId, underTestAllowed, releasedAllowed);
        if (puzzles.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok(puzzles.get(0));
    }

    @PostMapping("/api/weekly/{date}/check")
    ResponseEntity<Map<String, Object>> checkWeekly(
            @PathVariable LocalDate date, @RequestBody CheckRequest request, Authentication authentication,
            HttpServletRequest httpRequest, HttpServletResponse httpResponse) throws IOException {
        if (date.isAfter(today()) || (date.isBefore(today().minusDays(27)) && !access.subscribed(authentication))) {
            return ResponseEntity.notFound().build();
        }
        List<UUID> ids = releasedWeeklyIds(date);
        if (ids.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        return check(ids.get(0), request, authentication, httpRequest, httpResponse, true, false);
    }

    private List<UUID> releasedWeeklyIds(LocalDate date) {
        return jdbc.query("""
                SELECT w.puzzle_id FROM weekly_appearances w
                JOIN crossword_puzzles p ON p.id = w.puzzle_id
                WHERE w.starts_on = ? AND NOT p.under_test
                """, (rs, row) -> rs.getObject(1, UUID.class), date);
    }

    @PostMapping("/api/puzzles/{puzzleId}/check")
    ResponseEntity<Map<String, Object>> checkDirect(@PathVariable UUID puzzleId, @RequestBody CheckRequest request,
            Authentication authentication, HttpServletRequest httpRequest, HttpServletResponse httpResponse) throws IOException {
        var account = access.requireLibraryAccount(authentication);
        return check(puzzleId, request, authentication, httpRequest, httpResponse, account.canPlayReleased(), account.canTest());
    }

    private ResponseEntity<Map<String, Object>> check(UUID puzzleId, CheckRequest request,
            Authentication authentication, HttpServletRequest httpRequest, HttpServletResponse httpResponse,
            boolean releasedAllowed, boolean underTestAllowed) throws IOException {
        List<String> solutions = jdbc.query("""
                SELECT p.definition
                FROM crossword_puzzles p
                WHERE p.id = ? AND CASE WHEN p.under_test THEN ? ELSE ? END
                """, (result, row) -> result.getString("definition"), puzzleId, underTestAllowed, releasedAllowed);
        if (solutions.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        JsonNode definition = mapper.readTree(solutions.get(0));
        if ("riddle".equals(definition.path("type").asText())) {
            return recordCompletion(puzzleId, RiddleDefinition.check(definition, request.answers(), request.linkAnswer()), authentication, httpRequest, httpResponse);
        }
        if ("codeword".equals(definition.path("type").asText())) {
            try {
                return recordCompletion(puzzleId, ResponseEntity.ok(CodewordDefinition.check(definition,
                        request.key(), request.rows())), authentication, httpRequest, httpResponse);
            } catch (IllegalArgumentException exception) {
                return ResponseEntity.badRequest().build();
            }
        }
        if ("wordsearch".equals(definition.path("type").asText())) {
            return recordCompletion(puzzleId, ResponseEntity.ok(WordsearchDefinition.check(definition, request.selections(), request.wordBreaks())), authentication, httpRequest, httpResponse);
        }
        if ("jigsaw".equals(definition.path("type").asText())) {
            try {
                return recordCompletion(puzzleId, ResponseEntity.ok(JigsawDefinition.check(definition, request.placements())), authentication, httpRequest, httpResponse);
            } catch (IllegalArgumentException exception) {
                return ResponseEntity.badRequest().build();
            }
        }
        if ("tangle".equals(definition.path("type").asText())) {
            try {
                return recordCompletion(puzzleId, ResponseEntity.ok(TangleDefinition.check(definition, request.rows())),
                        authentication, httpRequest, httpResponse);
            } catch (IllegalArgumentException exception) {
                return ResponseEntity.badRequest().build();
            }
        }
        JsonNode solution = definition.path("solution");
        if (!solution.isArray()) {
            return ResponseEntity.status(HttpStatus.CONFLICT).build();
        }
        if (request.rows() == null || request.rows().size() != solution.size()) {
            return ResponseEntity.badRequest().build();
        }
        StringBuilder expectedLetters = new StringBuilder();
        StringBuilder enteredLetters = new StringBuilder();
        List<String> positions = new java.util.ArrayList<>();
        for (int row = 0; row < solution.size(); row++) {
            String expected = solution.get(row).asText();
            String entered = request.rows().get(row);
            if (entered == null || entered.length() != expected.length()
                    || !entered.matches("[A-Z.#]+")) {
                return ResponseEntity.badRequest().build();
            }
            for (int column = 0; column < expected.length(); column++) {
                char answer = expected.charAt(column);
                char letter = entered.charAt(column);
                if (answer == '#' && letter != '#') {
                    return ResponseEntity.badRequest().build();
                }
                if (answer != '#') {
                    if (letter == '#') {
                        return ResponseEntity.badRequest().build();
                    }
                    expectedLetters.append(answer);
                    enteredLetters.append(letter);
                    positions.add(row + "-" + column);
                }
            }
        }
        List<CheckFeedback.Item> feedback = new java.util.ArrayList<>();
        feedback.add(CheckFeedback.letters("grid", "Grid", expectedLetters.toString(), enteredLetters.toString(), positions));
        if ("story".equals(definition.path("type").asText())) {
            boolean complete = StoryDefinition.answersComplete(definition, request.answers());
            boolean correct = StoryDefinition.answersCorrect(definition, request.answers());
            int missing = 0;
            for (int i = 0; i < definition.path("characterAnswers").size(); i++) {
                int length = definition.path("characterAnswers").get(i).asText().length();
                String entered = request.answers() != null && i < request.answers().size() && request.answers().get(i) != null
                        ? request.answers().get(i) : "";
                missing += Math.max(0, length - (int) entered.chars().filter(Character::isLetter).count());
            }
            feedback.add(new CheckFeedback.Item("characters", !complete ? "incomplete" : correct ? "correct" : "incorrect",
                    !complete ? (missing > 0 ? "Place the remaining " + missing + (missing == 1 ? " letter." : " letters.")
                            : "Complete the character names in the spaces provided.")
                            : correct ? "The character names are correct." : "The letters are all placed. Try rearranging the names.", List.of()));
        }
        return recordCompletion(puzzleId, ResponseEntity.ok(CheckFeedback.response(feedback)), authentication, httpRequest, httpResponse);
    }

    private ResponseEntity<Map<String, Object>> recordCompletion(UUID puzzleId, ResponseEntity<Map<String, Object>> result,
            Authentication authentication, HttpServletRequest request, HttpServletResponse response) {
        Map<String, Object> body = result.getBody();
        if (result.getStatusCode().is2xxSuccessful() && body != null
                && Boolean.TRUE.equals(body.get("complete")) && Boolean.TRUE.equals(body.get("correct"))) {
            Map<String, Object> counted = new HashMap<>(body);
            counted.put("completionCount", new PuzzleCompletions(jdbc, clock).record(puzzleId, authentication, request, response));
            return ResponseEntity.ok(counted);
        }
        return result;
    }

    private LocalDate today() {
        return LocalDate.ofInstant(clock.instant(), weeklyZone);
    }

    private static Map<String, Object> archivedClues(JsonNode clues, JsonNode selected) {
        Map<String, Object> result = new HashMap<>();
        if (clues.has("note")) {
            result.put("note", clues.path("note").asText());
        }
        for (String direction : List.of("across", "down")) {
            Set<String> available = new HashSet<>();
            JsonNode selectedNumbers = selected.path(direction);
            if (selectedNumbers.isArray()) {
                selectedNumbers.forEach(number -> available.add(number.asText()));
            }
            Map<String, String> visible = new HashMap<>();
            clues.path(direction).properties().forEach(entry ->
                    visible.put(entry.getKey(), available.contains(entry.getKey())
                            ? entry.getValue().asText() : null));
            result.put(direction, visible);
        }
        return result;
    }

    record CheckRequest(List<String> rows, List<String> answers, String linkAnswer, List<String> key,
            List<WordsearchDefinition.Selection> selections, List<Integer> wordBreaks, List<Integer> placements) {
    }

    record WeeklyAppearance(LocalDate appearanceDate, UUID puzzleId, String title,
            String type, String slug, String url) {
    }
}

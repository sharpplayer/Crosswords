package com.crosswords;

import java.io.IOException;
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
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@RestController
public class WeeklyPuzzleController {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final Clock clock;
    private final ZoneId weeklyZone;

    public WeeklyPuzzleController(JdbcTemplate jdbc, ObjectMapper mapper, Clock clock,
            @Value("${app.weekly-zone:Europe/London}") String weeklyZone) {
        this.jdbc = jdbc;
        this.mapper = mapper;
        this.clock = clock;
        this.weeklyZone = ZoneId.of(weeklyZone);
    }

    @GetMapping("/api/featured/weekly")
    ResponseEntity<WeeklyAppearance> currentWeekly() {
        LocalDate today = today();
        List<WeeklyAppearance> appearances = jdbc.query("""
                SELECT w.starts_on, p.id, p.title, p.type, p.slug
                FROM weekly_appearances w
                JOIN crossword_puzzles p ON p.id = w.puzzle_id
                WHERE w.starts_on BETWEEN ? AND ?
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
    ResponseEntity<Map<String, Object>> weeklyPuzzle(@PathVariable LocalDate date) throws IOException {
        if (date.isAfter(today())) {
            return ResponseEntity.notFound().build();
        }
        boolean archived = date.isBefore(today().minusDays(27));
        List<Map<String, Object>> puzzles = jdbc.query("""
                SELECT p.id, p.type, p.slug, p.title, p.definition
                FROM weekly_appearances w
                JOIN crossword_puzzles p ON p.id = w.puzzle_id
                WHERE w.starts_on = ?
                """, (result, row) -> {
                    JsonNode definition = mapper.readTree(result.getString("definition"));
                    Object visibleClues = archived
                            ? archivedClues(definition.path("clues"), definition.path("archiveClues"))
                            : definition.path("clues");
                    return Map.<String, Object>of(
                            "appearanceDate", date,
                            "puzzleId", result.getObject("id"),
                            "type", result.getString("type"),
                            "slug", result.getString("slug"),
                            "title", result.getString("title"),
                            "access", archived ? "PREVIEW" : "FULL",
                            "grid", definition.path("grid"),
                            "clues", visibleClues);
                }, date);
        if (puzzles.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok(puzzles.get(0));
    }

    @PostMapping("/api/weekly/{date}/check")
    ResponseEntity<Map<String, Boolean>> checkWeekly(
            @PathVariable LocalDate date, @RequestBody CheckRequest request) throws IOException {
        if (date.isAfter(today()) || date.isBefore(today().minusDays(27))) {
            return ResponseEntity.notFound().build();
        }
        List<String> solutions = jdbc.query("""
                SELECT p.definition
                FROM weekly_appearances w
                JOIN crossword_puzzles p ON p.id = w.puzzle_id
                WHERE w.starts_on = ?
                """, (result, row) -> result.getString("definition"), date);
        if (solutions.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        JsonNode solution = mapper.readTree(solutions.get(0)).path("solution");
        if (!solution.isArray()) {
            return ResponseEntity.status(HttpStatus.CONFLICT).build();
        }
        if (request.rows() == null || request.rows().size() != solution.size()) {
            return ResponseEntity.badRequest().build();
        }
        boolean complete = true;
        boolean correct = true;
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
                if (answer != '#' && letter == '.') {
                    complete = false;
                    correct = false;
                } else if (answer != letter) {
                    correct = false;
                }
            }
        }
        return ResponseEntity.ok(Map.of("complete", complete, "correct", correct));
    }

    private LocalDate today() {
        return LocalDate.ofInstant(clock.instant(), weeklyZone);
    }

    private static Map<String, Object> archivedClues(JsonNode clues, JsonNode selected) {
        Map<String, Object> result = new HashMap<>();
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

    record CheckRequest(List<String> rows) {
    }

    record WeeklyAppearance(LocalDate appearanceDate, UUID puzzleId, String title,
            String type, String slug, String url) {
    }
}

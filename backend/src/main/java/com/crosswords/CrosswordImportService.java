package com.crosswords;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

@Service
public class CrosswordImportService {
    private static final Logger log = LoggerFactory.getLogger(CrosswordImportService.class);
    private static final Pattern SLUG = Pattern.compile("[a-z0-9]+(?:-[a-z0-9]+)*");
    private final Path directory;
    private final ObjectMapper mapper;
    private final JdbcTemplate jdbc;
    private final Clock clock;

    public CrosswordImportService(@Value("${app.puzzle-import-dir:./puzzles}") String directory,
            ObjectMapper mapper, JdbcTemplate jdbc, Clock clock) {
        this.directory = Path.of(directory).toAbsolutePath().normalize();
        this.mapper = mapper;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Bean
    ApplicationRunner importCrosswordsAtStartup() {
        return args -> refresh();
    }

    @Scheduled(fixedDelayString = "${app.puzzle-import-interval-ms:30000}")
    public synchronized void refresh() throws IOException {
        Files.createDirectories(directory);
        try (DirectoryStream<Path> files = Files.newDirectoryStream(directory, "*.json")) {
            for (Path file : files) {
                try {
                    importFile(file);
                } catch (Exception exception) {
                    log.warn("Skipping invalid crossword file {}", file.getFileName(), exception);
                }
            }
        }
    }

    void importFile(Path file) throws IOException {
        JsonNode root = mapper.readTree(file.toFile());
        if (root == null || !root.isObject()) {
            throw new IllegalArgumentException("Expected a JSON object");
        }
        String id = requiredText(root, "id");
        UUID puzzleId = UUID.fromString(id);
        String type = requiredText(root, "type");
        if (!Set.of("crossword", "riddle", "story", "wordsearch", "tangle", "codeword", "jigsaw").contains(type)) {
            throw new IllegalArgumentException("Unsupported puzzle type");
        }
        String slug = requiredText(root, "slug");
        if (!SLUG.matcher(slug).matches() || slug.length() > 160) {
            throw new IllegalArgumentException("Invalid slug");
        }
        String title = requiredText(root, "title");
        if (title.length() > 240) {
            throw new IllegalArgumentException("Title is too long");
        }
        validateNote(root, "note");
        if ("riddle".equals(type)) {
            RiddleDefinition.validate(root);
        } else if ("codeword".equals(type)) {
            CodewordDefinition.validate(root);
        } else if ("jigsaw".equals(type)) {
            JigsawDefinition.validate(root);
        } else if ("wordsearch".equals(type)) {
            WordsearchDefinition.validate(root);
        } else {
            validateCrossword(root);
            if ("tangle".equals(type)) {
                TangleDefinition.validate(root);
            }
            if ("story".equals(type)) {
                StoryDefinition.validate(root);
            }
        }
        List<LocalDate> weeklyDates = new ArrayList<>();
        JsonNode dates = root.path("weeklyDates");
        if (!dates.isMissingNode()) {
            if (!dates.isArray()) {
                throw new IllegalArgumentException("weeklyDates must be an array");
            }
            for (JsonNode date : dates) {
                if (!date.isTextual()) {
                    throw new IllegalArgumentException("weeklyDates must contain ISO dates");
                }
                try {
                    weeklyDates.add(LocalDate.parse(date.asText()));
                } catch (DateTimeParseException exception) {
                    throw new IllegalArgumentException("Invalid weekly date: " + date.asText(), exception);
                }
            }
            if (new HashSet<>(weeklyDates).size() != weeklyDates.size()) {
                throw new IllegalArgumentException("Duplicate weekly date");
            }
        }
        String json = mapper.writeValueAsString(root);
        String source = file.getFileName().toString();
        Instant now = clock.instant();
        int updated = jdbc.update("""
                UPDATE crossword_puzzles
                SET type = ?, slug = ?, title = ?, definition = ?, source_file = ?, updated_at = ?
                WHERE id = ? AND (definition <> ? OR source_file <> ?)
                """, type, slug, title, json, source, Timestamp.from(now), puzzleId, json, source);
        if (updated == 0) {
            Integer count = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM crossword_puzzles WHERE id = ?", Integer.class, puzzleId);
            if (count == 0) {
                jdbc.update("""
                        INSERT INTO crossword_puzzles (id, type, slug, title, definition, source_file, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                        """, puzzleId, type, slug, title, json, source, Timestamp.from(now));
            }
        }
        for (LocalDate date : weeklyDates) {
            Integer count = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM weekly_appearances WHERE starts_on = ? AND puzzle_id = ?",
                    Integer.class, date, puzzleId);
            if (count == 0) {
                jdbc.update("INSERT INTO weekly_appearances (starts_on, puzzle_id) VALUES (?, ?)",
                        date, puzzleId);
            }
        }
        log.info("Imported crossword puzzle {} from {}", slug, source);
    }

    private static void validateCrossword(JsonNode root) {
        validateNote(root.path("clues"), "note");
        JsonNode grid = root.path("grid");
        if (!grid.isArray() || grid.isEmpty()) {
            throw new IllegalArgumentException("Grid must be a nonempty array of rows");
        }
        int width = grid.get(0).asText("").length();
        if (width == 0 || width > 50 || grid.size() > 50) {
            throw new IllegalArgumentException("Invalid grid dimensions");
        }
        for (JsonNode row : grid) {
            if (!row.isTextual() || row.asText().length() != width
                    || !row.asText().matches("[.#]+")) {
                throw new IllegalArgumentException("Grid rows must have equal width and contain only . or #");
            }
        }
        JsonNode solution = root.path("solution");
        if (!solution.isMissingNode()) {
            if (!solution.isArray() || solution.size() != grid.size()) {
                throw new IllegalArgumentException("Solution must have the same number of rows as the grid");
            }
            for (int row = 0; row < grid.size(); row++) {
                JsonNode answerRow = solution.get(row);
                if (!answerRow.isTextual() || answerRow.asText().length() != width
                        || !answerRow.asText().matches("[A-Z#]+")) {
                    throw new IllegalArgumentException("Solution rows must contain uppercase letters or #");
                }
                for (int column = 0; column < width; column++) {
                    boolean gridBlock = grid.get(row).asText().charAt(column) == '#';
                    boolean solutionBlock = answerRow.asText().charAt(column) == '#';
                    if (gridBlock != solutionBlock) {
                        throw new IllegalArgumentException("Solution blocks must match the grid");
                    }
                }
            }
        }
        JsonNode clues = root.path("clues");
        if (!clues.isObject() || !clues.path("across").isObject()
                || !clues.path("down").isObject()) {
            throw new IllegalArgumentException("Clues must contain across and down objects");
        }
        Set<String> across = new HashSet<>();
        Set<String> down = new HashSet<>();
        int number = 0;
        for (int row = 0; row < grid.size(); row++) {
            for (int column = 0; column < width; column++) {
                if (grid.get(row).asText().charAt(column) == '#') {
                    continue;
                }
                boolean startsAcross = (column == 0 || grid.get(row).asText().charAt(column - 1) == '#')
                        && column + 1 < width && grid.get(row).asText().charAt(column + 1) == '.';
                boolean startsDown = (row == 0 || grid.get(row - 1).asText().charAt(column) == '#')
                        && row + 1 < grid.size() && grid.get(row + 1).asText().charAt(column) == '.';
                if (startsAcross || startsDown) {
                    number++;
                    if (startsAcross) {
                        across.add(Integer.toString(number));
                    }
                    if (startsDown) {
                        down.add(Integer.toString(number));
                    }
                }
            }
        }
        validateClues(clues.path("across"), across, "across");
        validateClues(clues.path("down"), down, "down");
        JsonNode archiveClues = root.path("archiveClues");
        if (!archiveClues.isMissingNode()) {
            if (!archiveClues.isObject()) {
                throw new IllegalArgumentException("archiveClues must be an object");
            }
            validateArchiveClues(archiveClues.path("across"), across, "across");
            validateArchiveClues(archiveClues.path("down"), down, "down");
        }
    }

    private static void validateNote(JsonNode object, String field) {
        JsonNode note = object.path(field);
        if (!note.isMissingNode() && !note.isTextual()) {
            throw new IllegalArgumentException("Note must be a string");
        }
    }

    private static String requiredText(JsonNode root, String field) {
        JsonNode value = root.path(field);
        if (!value.isTextual() || value.asText().isBlank()) {
            throw new IllegalArgumentException("Missing " + field);
        }
        return value.asText();
    }

    private static void validateClues(JsonNode clues, Set<String> expected, String direction) {
        Set<String> actual = new HashSet<>();
        clues.properties().forEach(entry -> {
            if (!entry.getValue().isTextual() || entry.getValue().asText().isBlank()) {
                throw new IllegalArgumentException("Blank " + direction + " clue " + entry.getKey());
            }
            actual.add(entry.getKey());
        });
        if (!actual.equals(expected)) {
            throw new IllegalArgumentException(direction + " clue numbers must match the grid: expected " + expected);
        }
    }

    private static void validateArchiveClues(JsonNode visible, Set<String> expected, String direction) {
        if (!visible.isArray()) {
            throw new IllegalArgumentException("archiveClues." + direction + " must be an array");
        }
        Set<String> selected = new HashSet<>();
        for (JsonNode number : visible) {
            String key = number.asText();
            if (!number.isIntegralNumber() || !expected.contains(key) || !selected.add(key)) {
                throw new IllegalArgumentException("Invalid archive clue " + direction + " " + key);
            }
        }
    }
}

package com.crosswords;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import java.nio.file.Files;
import java.nio.file.Path;

@SpringBootTest
class CrosswordsApplicationTests {
    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    CrosswordImportService importer;

    @Test
    void contextLoads() {
    }

    @Test
    void importsValidCrossword(@TempDir Path directory) throws Exception {
        Path file = directory.resolve("sample.json");
        Files.writeString(file, """
                {"id":"5bd51944-8d02-45ce-b075-0f887416138d", "type":"crossword", "slug":"sample-crossword",
                 "title":"Sample Crossword", "weeklyDates":["2030-01-01"],
                 "grid":["...",".#.","..."],
                 "solution":["CAT","A#O","TEN"],
                 "clues":{"across":{"1":"First","3":"Second"},
                          "down":{"1":"First down","2":"Second down"}}}
                """);
        importer.importFile(file);
        Integer count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM crossword_puzzles WHERE slug = ?", Integer.class, "sample-crossword");
        assertThat(count).isEqualTo(1);
        Integer appearances = jdbc.queryForObject("""
                SELECT COUNT(*) FROM weekly_appearances w
                JOIN crossword_puzzles p ON p.id = w.puzzle_id
                WHERE w.starts_on = ? AND p.slug = ?
                """, Integer.class, java.time.LocalDate.of(2030, 1, 1), "sample-crossword");
        assertThat(appearances).isEqualTo(1);
    }

    @Test
    void rejectsSolutionWithDifferentBlocks(@TempDir Path directory) throws Exception {
        Path file = directory.resolve("invalid.json");
        Files.writeString(file, """
                {"id":"744bb6bc-0328-4e13-a12c-d07bc709f404", "type":"crossword", "slug":"invalid-crossword",
                 "title":"Invalid Crossword", "grid":["...",".#.","..."],
                 "solution":["CAT","ABC","TEN"],
                 "clues":{"across":{"1":"First","3":"Second"},
                          "down":{"1":"First down","2":"Second down"}}}
                """);
        assertThatThrownBy(() -> importer.importFile(file))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Solution blocks must match");
    }
}


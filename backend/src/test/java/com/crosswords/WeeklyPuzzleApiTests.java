package com.crosswords;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.http.MediaType;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
class WeeklyPuzzleApiTests {
    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    CrosswordImportService importer;

    @Autowired
    ObjectMapper mapper;

    @Test
    void jigsawPreviewOnlyReturnsFirstThreePieces(@TempDir Path directory) throws Exception {
        Path file = directory.resolve("preview-jigsaw.json");
        Files.writeString(file, """
                {"id":"8b9873c0-7a04-469e-8423-31c14d210346","type":"jigsaw",
                 "slug":"preview-jigsaw","title":"Preview Jigsaw","weeklyDates":["2037-01-01"],
                 "solution":["ABCDEFGHI","JKLMNOPQR","STUVWXYZA","BCDEFGHIJ","KLMNOPQRS","TUVWXYZAB"],
                 "clues":{"across":{"1":"First","2":"Second","3":"Third","4":"Fourth","5":"Fifth","6":"Sixth"}}}
                """);
        importer.importFile(file);
        jdbc.update("UPDATE crossword_puzzles SET under_test = FALSE WHERE slug = 'preview-jigsaw'");
        mvcAt("2037-01-01T12:00:00Z").perform(get("/api/weekly/2037-01-01"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pieces.length()").value(6));
        mvcAt("2037-02-01T12:00:00Z").perform(get("/api/weekly/2037-01-01"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.access").value("PREVIEW"))
                .andExpect(jsonPath("$.pieces.length()").value(3))
                .andExpect(jsonPath("$.pieces[0].id").value(0))
                .andExpect(jsonPath("$.pieces[2].id").value(2));
    }

    @Test
    void codewordLoadsOnlyThreeHintLettersWithTheGrid(@TempDir Path directory) throws Exception {
        Path file = directory.resolve("codeword-hints-test.json");
        String definition = Files.readString(Path.of("puzzles/codeword.json"))
                .replace("7f8193bd-f21b-4ee8-95bd-171ee360535a", "395013b5-c7d3-4bcb-a18c-25dfe40d0ca9")
                .replace("\"slug\": \"codeword\"", "\"slug\": \"test-codeword-hints\"")
                .replace("\"weeklyDates\": []", "\"weeklyDates\": [\"2039-01-01\"]");
        Files.writeString(file, definition);
        importer.importFile(file);
        jdbc.update("UPDATE crossword_puzzles SET under_test = FALSE WHERE id = ?",
                java.util.UUID.fromString("395013b5-c7d3-4bcb-a18c-25dfe40d0ca9"));
        mvcAt("2039-01-01T12:00:00Z").perform(get("/api/weekly/2039-01-01"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hints[0]").value(17))
                .andExpect(jsonPath("$.hintLetters[0]").value("N"))
                .andExpect(jsonPath("$.hintLetters[1]").value("A"))
                .andExpect(jsonPath("$.hintLetters[2]").value("R"))
                .andExpect(jsonPath("$.alphabet").doesNotExist())
                .andExpect(jsonPath("$.verse").doesNotExist());
        mvcAt("2039-02-01T12:00:00Z").perform(get("/api/weekly/2039-01-01"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.access").value("PREVIEW"))
                .andExpect(jsonPath("$.hintLetters.length()").value(3));
    }

    @Test
    void wordsearchPreviewOnlyReturnsFirstTwoAlphabeticalWords(@TempDir Path directory) throws Exception {
        Path file = directory.resolve("wordsearch.json");
        Files.writeString(file, """
                {"id":"e213a451-9070-4c24-9142-a677fd277633","type":"wordsearch",
                 "slug":"preview-wordsearch","title":"Preview Wordsearch","weeklyDates":["2038-01-01"],
                 "grid":["CAT","ANT","BAT"],"words":["CAT","BAT","ANT"]}
                """);
        importer.importFile(file);
        mvcAt("2038-01-01T12:00:00Z").perform(get("/api/featured/weekly")).andExpect(status().isNotFound());
        mvcAt("2038-01-01T12:00:00Z").perform(get("/api/weekly/2038-01-01")).andExpect(status().isNotFound());
        mvcAt("2038-01-01T12:00:00Z").perform(post("/api/weekly/2038-01-01/check")
                .contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isNotFound());
        jdbc.update("UPDATE crossword_puzzles SET under_test = FALSE WHERE slug = 'preview-wordsearch'");
        mvcAt("2038-01-01T12:00:00Z").perform(get("/api/weekly/2038-01-01"))
                .andExpect(jsonPath("$.words.length()").value(3));
        mvcAt("2038-01-29T12:00:00Z").perform(get("/api/weekly/2038-01-01"))
                .andExpect(jsonPath("$.words.length()").value(2))
                .andExpect(jsonPath("$.words[0]").value("ANT"))
                .andExpect(jsonPath("$.words[1]").value("BAT"));
    }

    @Test
    void returnsCurrentWeeklyAppearanceWithoutSolution(@TempDir Path directory) throws Exception {
        Path file = directory.resolve("weekly-test.json");
        Files.writeString(file, """
                {"id":"c464ad50-0cbc-4db7-a11d-f7c568034f50", "type":"crossword",
                 "slug":"weekly-test", "title":"Weekly Test", "weeklyDates":["2031-05-02"],
                 "note":"Fill in the grid like a regular crossword.",
                 "archiveClues":{"across":[1],"down":[2]},
                 "grid":["...",".#.","..."], "solution":["CAT","A#O","TEN"],
                 "clues":{"note":"All answers are from NIV","across":{"1":"First","3":"Second"},
                          "down":{"1":"First down","2":"Second down"}}}
                """);
        importer.importFile(file);
        jdbc.update("UPDATE crossword_puzzles SET under_test = FALSE WHERE slug = 'weekly-test'");
        MockMvc mvc = mvcAt("2031-05-02T12:00:00Z");
        mvc.perform(get("/api/featured/weekly"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.appearanceDate").value("2031-05-02"))
                .andExpect(jsonPath("$.slug").value("weekly-test"))
                .andExpect(jsonPath("$.url").value("/weekly/2031-05-02"))
                .andExpect(jsonPath("$.solution").doesNotExist());
        mvc.perform(get("/api/weekly/2031-05-02"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.access").value("FULL"))
                .andExpect(jsonPath("$.note").value("Fill in the grid like a regular crossword."))
                .andExpect(jsonPath("$.clues.note").value("All answers are from NIV"))
                .andExpect(jsonPath("$.clues.across['1']").value("First"))
                .andExpect(jsonPath("$.solution").doesNotExist());
        var solved = mvc.perform(post("/api/weekly/2031-05-02/check")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rows\":[\"CAT\",\"A#O\",\"TEN\"]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.complete").value(true))
                .andExpect(jsonPath("$.correct").value(true))
                .andExpect(jsonPath("$.completionCount").value(1))
                .andReturn().getResponse();
        var guest = solved.getCookie("puzzle_solver");
        org.junit.jupiter.api.Assertions.assertNotNull(guest);
        for (int attempt = 0; attempt < 2; attempt++) {
            mvc.perform(post("/api/weekly/2031-05-02/check").cookie(guest)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"rows\":[\"CAT\",\"A#O\",\"TEN\"]}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.completionCount").value(1));
        }
        var account = new EmailAccount(java.util.UUID.randomUUID(), "completion@example.test");
        var auth = org.springframework.security.authentication.UsernamePasswordAuthenticationToken.authenticated(
                account, null, java.util.List.of());
        for (int attempt = 0; attempt < 2; attempt++) {
            mvc.perform(post("/api/weekly/2031-05-02/check").principal(auth)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"rows\":[\"CAT\",\"A#O\",\"TEN\"]}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.completionCount").value(2));
        }
        mvc.perform(post("/api/weekly/2031-05-02/check")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rows\":[\"BAT\",\"A#O\",\"TEN\"]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(false))
                .andExpect(jsonPath("$.completionCount").doesNotExist());
        org.junit.jupiter.api.Assertions.assertEquals(2, jdbc.queryForObject(
                "SELECT COUNT(*) FROM puzzle_completions WHERE puzzle_id = ?", Integer.class,
                java.util.UUID.fromString("c464ad50-0cbc-4db7-a11d-f7c568034f50")));
        MockMvc archived = mvcAt("2031-05-30T12:00:00Z");
        archived.perform(get("/api/weekly/2031-05-02"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.access").value("PREVIEW"))
                .andExpect(jsonPath("$.grid[0]").value("..."))
                .andExpect(jsonPath("$.note").value("Fill in the grid like a regular crossword."))
                .andExpect(jsonPath("$.clues.note").value("All answers are from NIV"))
                .andExpect(jsonPath("$.clues.across['1']").value("First"))
                .andExpect(jsonPath("$.clues.across['3']").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.clues.down['1']").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.clues.down['2']").value("Second down"))
                .andExpect(jsonPath("$.solution").doesNotExist());
        archived.perform(post("/api/weekly/2031-05-02/check")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rows\":[\"CAT\",\"A#O\",\"TEN\"]}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void notesAreOptionalAndMustBeStrings(@TempDir Path directory) throws Exception {
        Path file = directory.resolve("notes-test.json");
        String definition = """
                {"id":"32113afd-885c-4e51-beb3-4a774734cf43", "type":"crossword",
                 "slug":"notes-test", "title":"Notes Test", "weeklyDates":["2033-05-02"],
                 "grid":["..",".."],
                 "clues":{"across":{"1":"First","3":"Second"},
                          "down":{"1":"First down","2":"Second down"}}}
                """;
        Files.writeString(file, definition);
        importer.importFile(file);
        jdbc.update("UPDATE crossword_puzzles SET under_test = FALSE WHERE slug = 'notes-test'");
        for (String instant : java.util.List.of("2033-05-02T12:00:00Z", "2033-06-02T12:00:00Z")) {
            mvcAt(instant).perform(get("/api/weekly/2033-05-02"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.note").doesNotExist())
                    .andExpect(jsonPath("$.clues.note").doesNotExist());
        }
        for (String invalid : java.util.List.of("null", "123", "[]", "{}")) {
            for (String key : java.util.List.of("\"grid\":", "\"across\":")) {
                Files.writeString(file, definition.replace(key, "\"note\":" + invalid + "," + key));
                org.junit.jupiter.api.Assertions.assertThrows(IllegalArgumentException.class,
                        () -> importer.importFile(file));
            }
        }
    }

    @Test
    void returnsNotFoundAfterWeeklyWindow() throws Exception {
        mvcAt("2032-01-01T12:00:00Z").perform(get("/api/featured/weekly"))
                .andExpect(status().isNotFound());
    }

    private MockMvc mvcAt(String instant) {
        Clock clock = Clock.fixed(Instant.parse(instant), ZoneOffset.UTC);
        return MockMvcBuilders.standaloneSetup(new WeeklyPuzzleController(jdbc, mapper, clock, "Europe/London", new AccountAccess(jdbc, clock))).build();
    }
}

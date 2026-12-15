package com.crosswords;

import static org.junit.jupiter.api.Assertions.assertThrows;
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
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
class StoryApiTests {
    @Autowired CrosswordImportService importer;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper mapper;

    private static final String STORY = """
            {"id":"29a38cd2-c211-45e5-bbcd-7064016dc3db","type":"story",
             "slug":"test-story","title":"Story","weeklyDates":["2036-01-01"],
             "grid":[".."],"solution":["AN"],"clues":{"across":{"1":"An (1A)."},"down":{}},
             "story":["An (1A)."],"highlightedCells":["0-0","0-1"],"characterAnswers":["AN"]}
            """;

    @Test
    void storyRequiresGridAndCharactersAndKeepsAnswersPrivate(@TempDir Path directory) throws Exception {
        Path file = directory.resolve("story.json");
        Files.writeString(file, STORY);
        importer.importFile(file);
        jdbc.update("UPDATE crossword_puzzles SET under_test = FALSE WHERE slug = 'test-story'");
        var mvc = MockMvcBuilders.standaloneSetup(new WeeklyPuzzleController(jdbc, mapper,
                Clock.fixed(Instant.parse("2036-01-01T12:00:00Z"), ZoneOffset.UTC), "Europe/London",
                new AccountAccess(jdbc, Clock.fixed(Instant.parse("2036-01-01T12:00:00Z"), ZoneOffset.UTC)))).build();
        mvc.perform(get("/api/featured/weekly")).andExpect(jsonPath("$.type").value("story"));
        mvc.perform(get("/api/weekly/2036-01-01")).andExpect(status().isOk())
                .andExpect(jsonPath("$.story[0]").value("An (1A)."))
                .andExpect(jsonPath("$.characterLengths[0]").value(2))
                .andExpect(jsonPath("$.highlightedCells.length()").value(2))
                .andExpect(jsonPath("$.solution").doesNotExist())
                .andExpect(jsonPath("$.characterAnswers").doesNotExist());
        for (String body : java.util.List.of("{\"rows\":[\"AN\"]}",
                "{\"rows\":[\"A.\"],\"answers\":[\"AN\"]}")) {
            mvc.perform(post("/api/weekly/2036-01-01/check").contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(jsonPath("$.complete").value(false)).andExpect(jsonPath("$.correct").value(false));
        }
        mvc.perform(post("/api/weekly/2036-01-01/check").contentType(MediaType.APPLICATION_JSON)
                .content("{\"rows\":[\"BN\"],\"answers\":[\"..\"]}"))
                .andExpect(jsonPath("$.status").value("incomplete"))
                .andExpect(jsonPath("$.feedback[0].status").value("incorrect"))
                .andExpect(jsonPath("$.feedback[0].targets[0]").value("0-0"))
                .andExpect(jsonPath("$.feedback[1].part").value("characters"))
                .andExpect(jsonPath("$.feedback[1].message").value("Place the remaining 2 letters."))
                .andExpect(jsonPath("$.feedback[1].targets.length()").value(0));
        mvc.perform(post("/api/weekly/2036-01-01/check").contentType(MediaType.APPLICATION_JSON)
                .content("{\"rows\":[\"AN\"],\"answers\":[\"NA\"]}"))
                .andExpect(jsonPath("$.complete").value(true)).andExpect(jsonPath("$.correct").value(false));
        mvc.perform(post("/api/weekly/2036-01-01/check").contentType(MediaType.APPLICATION_JSON)
                .content("{\"rows\":[\"AN\"],\"answers\":[\"an\"]}"))
                .andExpect(jsonPath("$.complete").value(true)).andExpect(jsonPath("$.correct").value(true));
        var archived = MockMvcBuilders.standaloneSetup(new WeeklyPuzzleController(jdbc, mapper,
                Clock.fixed(Instant.parse("2036-01-29T12:00:00Z"), ZoneOffset.UTC), "Europe/London",
                new AccountAccess(jdbc, Clock.fixed(Instant.parse("2036-01-29T12:00:00Z"), ZoneOffset.UTC)))).build();
        archived.perform(get("/api/weekly/2036-01-01")).andExpect(jsonPath("$.story[0]").value("An (1A)."))
                .andExpect(jsonPath("$.clues.across.1").value("An (1A)."));
        archived.perform(post("/api/weekly/2036-01-01/check").contentType(MediaType.APPLICATION_JSON)
                .content("{\"rows\":[\"AN\"],\"answers\":[\"AN\"]}")).andExpect(status().isNotFound());
    }

    @Test
    void previewStopsBeforeThirdDistinctBlank() {
        var definition = mapper.readTree("""
                {"story":["First (7D).","Again (7D), then (2A) and (3D).","Hidden (4A)."],
                 "characterAnswers":["AN"],"highlightedCells":["0-0","0-1"]}
                """);
        var preview = mapper.valueToTree(StoryDefinition.publicFields(definition, true));
        org.junit.jupiter.api.Assertions.assertEquals("Again (7D), then (2A) and…", preview.at("/story/1").asText());
        org.junit.jupiter.api.Assertions.assertEquals(2, preview.path("story").size());
        org.junit.jupiter.api.Assertions.assertTrue(preview.at("/clues/down/7").isTextual());
        org.junit.jupiter.api.Assertions.assertTrue(preview.at("/clues/across/2").isTextual());
        org.junit.jupiter.api.Assertions.assertTrue(preview.at("/clues/down/3").isMissingNode());
    }

    @Test
    void rejectsBrokenReferencesHighlightsAndCharacterLetters() {
        for (String invalid : java.util.List.of(STORY.replace("(1A)", "(2A)"),
                STORY.replace("\"0-1\"", "\"0-0\""), STORY.replace("\"0-1\"", "\"1-0\""),
                STORY.replace("\"characterAnswers\":[\"AN\"]", "\"characterAnswers\":[\"AA\"]"))) {
            assertThrows(IllegalArgumentException.class, () -> StoryDefinition.validate(mapper.readTree(invalid)));
        }
    }
}

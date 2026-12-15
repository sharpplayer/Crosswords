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
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
class RiddleApiTests {
    @Autowired CrosswordImportService importer;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper mapper;

    private static final String DEFINITION = """
            {"id":"c602832f-95fd-4eed-9c4e-14b4558a87a4","type":"riddle",
             "slug":"test-riddle","title":"Test riddle","weeklyDates":["2035-05-01"],
             "riddles":[
               {"id":"first","answer":"MOSES","clues":["One","Two","Three","Four","Five"],"wholeClue":"Who?","archiveClues":[0]},
               {"id":"second","answer":"ELIJAH","clues":["One","Two","Three","Four","Five","Six"],"wholeClue":"Who?"},
               {"id":"third","answer":"JESUS","clues":["One","Two","Three","Four","Five"],"wholeClue":"Who?"}],
             "link":{"prompt":"Where?","answer":"MOUNT OF TRANSFIGURATION"}}
            """;

    @Test
    void importsAndChecksAllAnswersWithoutExposingSolutions(@TempDir Path directory) throws Exception {
        Path file = directory.resolve("riddle.json");
        Files.writeString(file, DEFINITION);
        importer.importFile(file);
        jdbc.update("UPDATE crossword_puzzles SET under_test = FALSE WHERE slug = 'test-riddle'");
        MockMvc mvc = mvcAt("2035-05-01T12:00:00Z");
        mvc.perform(get("/api/featured/weekly"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.type").value("riddle"));
        mvc.perform(get("/api/weekly/2035-05-01"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.riddles.length()").value(3))
                .andExpect(jsonPath("$.riddles[0].answerLength").value(5))
                .andExpect(jsonPath("$.riddles[0].answer").doesNotExist())
                .andExpect(jsonPath("$.riddles[1].answer").doesNotExist())
                .andExpect(jsonPath("$.riddles[2].answer").doesNotExist())
                .andExpect(jsonPath("$.link.answer").doesNotExist())
                .andExpect(jsonPath("$.link.wordLengths[2]").value(15))
                .andExpect(jsonPath("$.grid").doesNotExist());
        check(mvc, "{\"answers\":[\"moses\",\"elijah\",\"jesus\"],\"linkAnswer\":\"Mount of Transfiguration\"}", true, true);
        check(mvc, "{\"answers\":[\"MOSES\",\"ELIJAH\",\"JESUS\"]}", false, false);
        check(mvc, "{\"answers\":[\"MOSE.\",\"ELIJAH\",\"JESUS\"],\"linkAnswer\":\"MOUNTOFTRANSFIGURATION\"}", false, false);
        check(mvc, "{\"answers\":[\"MOSET\",\"ELIJAH\",\"JESUS\"],\"linkAnswer\":\"MOUNTOFTRANSFIGURATION\"}", true, false);
        check(mvc, "{\"answers\":[\"MOSES\",\"ELIJAH\",\"JESUS\"],\"linkAnswer\":\"MOUNTOFTRANSFIGURATIOM\"}", true, false);
        for (String invalid : java.util.List.of("{}", "{\"answers\":[\"MOSES\"]}",
                "{\"answers\":[null,\"ELIJAH\",\"JESUS\"]}",
                "{\"answers\":[\"TOOLONG\",\"ELIJAH\",\"JESUS\"]}")) {
            mvc.perform(post("/api/weekly/2035-05-01/check").contentType(MediaType.APPLICATION_JSON).content(invalid))
                    .andExpect(status().isBadRequest());
        }
        check(mvcAt("2035-05-28T12:00:00Z"), "{\"answers\":[\"MOSES\",\"ELIJAH\",\"JESUS\"],\"linkAnswer\":\"MOUNTOFTRANSFIGURATION\"}", true, true);
        MockMvc archived = mvcAt("2035-05-29T12:00:00Z");
        archived.perform(get("/api/weekly/2035-05-01"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.access").value("PREVIEW"))
                .andExpect(jsonPath("$.riddles[0].clues[0]").value("One"))
                .andExpect(jsonPath("$.riddles[0].clues[1]").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.riddles[1].clues[0]").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.riddles[0].answer").doesNotExist());
        archived.perform(post("/api/weekly/2035-05-01/check").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"answers\":[\"MOSES\",\"ELIJAH\",\"JESUS\"],\"linkAnswer\":\"MOUNTOFTRANSFIGURATION\"}"))
                .andExpect(status().isNotFound());
        mvcAt("2035-04-30T12:00:00Z").perform(get("/api/weekly/2035-05-01"))
                .andExpect(status().isNotFound());
    }

    @Test
    void supportsSingleRiddleWithoutConnectionAndRejectsInvalidDefinitions(@TempDir Path directory) throws Exception {
        String single = """
                {"id":"99ee5ebe-f676-45f4-a8f4-f7795f229403","type":"riddle",
                 "slug":"single-riddle","title":"One riddle","weeklyDates":["2035-06-01"],
                 "riddles":[{"id":"one","answer":"A","clues":["In CAT"],"wholeClue":"A letter"}]}
                """;
        Path file = directory.resolve("single.json");
        Files.writeString(file, single);
        importer.importFile(file);
        jdbc.update("UPDATE crossword_puzzles SET under_test = FALSE WHERE slug = 'single-riddle'");
        MockMvc mvc = mvcAt("2035-06-01T12:00:00Z");
        mvc.perform(get("/api/weekly/2035-06-01"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.link").doesNotExist());
        mvc.perform(post("/api/weekly/2035-06-01/check").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"answers\":[\"A\"]}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.complete").value(true))
                .andExpect(jsonPath("$.correct").value(true));
        for (String invalid : java.util.List.of(single.replace("\"answer\":\"A\"", "\"answer\":\"AB\""),
                single.replace("\"answer\":\"A\"", "\"answer\":\"a\""),
                single.replace("\"clues\":[\"In CAT\"]", "\"clues\":[]"),
                single.replace("\"wholeClue\":", "\"archiveClues\":[1],\"wholeClue\":"))) {
            Files.writeString(file, invalid);
            assertThrows(IllegalArgumentException.class, () -> importer.importFile(file));
        }
        assertThrows(IllegalArgumentException.class, () -> RiddleDefinition.validate(mapper.readTree("{\"riddles\":[]}")));
        assertThrows(IllegalArgumentException.class, () -> RiddleDefinition.validate(mapper.readTree(DEFINITION.replace("\"id\":\"second\"", "\"id\":\"first\""))));
    }

    private void check(MockMvc mvc, String body, boolean complete, boolean correct) throws Exception {
        mvc.perform(post("/api/weekly/2035-05-01/check").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk()).andExpect(jsonPath("$.complete").value(complete))
                .andExpect(jsonPath("$.correct").value(correct));
    }

    private MockMvc mvcAt(String instant) {
        return MockMvcBuilders.standaloneSetup(new WeeklyPuzzleController(jdbc, mapper,
                Clock.fixed(Instant.parse(instant), ZoneOffset.UTC), "Europe/London",
                new AccountAccess(jdbc, Clock.fixed(Instant.parse(instant), ZoneOffset.UTC)))).build();
    }
}

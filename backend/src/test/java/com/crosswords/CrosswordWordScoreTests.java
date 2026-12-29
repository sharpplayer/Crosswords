package com.crosswords;

import static org.mockito.Mockito.mock;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseBuilder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class CrosswordWordScoreTests {
    private MockMvc mvc;
    private JdbcTemplate jdbc;

    @Test
    void countsLettersAtMarkedSquareWithoutCapping() throws Exception {
        for (int i = 0; i < 12; i++) {
            jdbc.update("INSERT INTO crossword_words VALUES (?)", "CA" + (char) ('A' + i));
        }
        mvc.perform(get("/api/designer/words/letter-counts").param("pattern", "*A."))
                .andExpect(status().isOk()).andExpect(content().json("{\"C\":13,\"B\":1}"));
        mvc.perform(get("/api/designer/words/letter-counts").param("pattern", "H*..."))
                .andExpect(status().isOk()).andExpect(content().json("{\"A\":3}"));
        mvc.perform(get("/api/designer/words/letter-counts").param("pattern", "**."))
                .andExpect(status().isBadRequest());
    }

    @Test
    void groupsPairsLeftToRightWithFixedAndWildcardLetters() throws Exception {
        jdbc.update("INSERT INTO crossword_words VALUES ('CAN'), ('CUT')");
        mvc.perform(get("/api/designer/words/pair-counts").param("pattern", "**."))
                .andExpect(status().isOk()).andExpect(content().json("{\"CA\":2,\"BA\":1,\"CU\":1}"));
        mvc.perform(get("/api/designer/words/pair-counts").param("pattern", "*A*"))
                .andExpect(status().isOk()).andExpect(content().json("{\"CT\":1,\"BT\":1,\"CN\":1}"));
        for (String invalid : new String[]{"*.", "***", "*#*"}) {
            mvc.perform(get("/api/designer/words/pair-counts").param("pattern", invalid))
                    .andExpect(status().isBadRequest());
        }
    }

    @BeforeEach
    void setup() {
        var database = new EmbeddedDatabaseBuilder().generateUniqueName(true)
                .setType(org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseType.H2).build();
        jdbc = new JdbcTemplate(database);
        jdbc.execute("CREATE TABLE crossword_words (word VARCHAR(30) PRIMARY KEY)");
        jdbc.execute("INSERT INTO crossword_words VALUES ('HATCH'), ('HAPPY'), ('HAVEN'), ('CAT'), ('BAT')");
        mvc = MockMvcBuilders.standaloneSetup(new CrosswordWordController(jdbc, mock(AccountAccess.class))).build();
    }

    @Test
    void countsEachGridPattern() throws Exception {
        mvc.perform(get("/api/designer/words/counts").param("patterns", "HA...,.AT,X.."))
                .andExpect(status().isOk()).andExpect(content().json("{\"HA...\":3,\".AT\":2,\"X..\":0}"));
    }

    @Test
    void tiesExactlyOneHundredMatchesWithMoreThanOneHundred() throws Exception {
        for (int i = 0; i < 100; i++) {
            jdbc.update("INSERT INTO crossword_words VALUES (?)", "Z" + (char) ('A' + i / 26) + (char) ('A' + i % 26));
        }
        mvc.perform(post("/api/designer/words/score").contentType(MediaType.APPLICATION_JSON).content("""
                [{"position":1,"template":"z__"},{"position":3,"template":"___"}]
                """))
                .andExpect(status().isOk()).andExpect(header().string("X-Word-Score", "100"))
                .andExpect(content().string("[1,3]"));
    }

    @Test
    void returnsPositionWithFewestMatches() throws Exception {
        mvc.perform(post("/api/designer/words/score").contentType(MediaType.APPLICATION_JSON).content("""
                [{"position":1,"template":"_____"},{"position":3,"template":"_a_"},{"position":4,"template":"ha___"}]
                """))
                .andExpect(status().isOk()).andExpect(header().string("X-Word-Score", "2"))
                .andExpect(content().string("[3]"));
    }

    @Test
    void includesAllZeroMatchPositionsInRequestOrder() throws Exception {
        mvc.perform(post("/api/designer/words/score").contentType(MediaType.APPLICATION_JSON).content("""
                [{"position":4,"template":"zz___"},{"position":3,"template":"_a_"},{"position":1,"template":"X.."}]
                """))
                .andExpect(status().isOk()).andExpect(content().string("[4,1]"));
    }

    @Test
    void rejectsVariableLengthWildcards() throws Exception {
        mvc.perform(post("/api/designer/words/score").contentType(MediaType.APPLICATION_JSON)
                .content("[{\"position\":1,\"template\":\"a%\"}]"))
                .andExpect(status().isBadRequest());
    }
}

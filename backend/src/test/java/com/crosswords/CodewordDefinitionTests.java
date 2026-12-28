package com.crosswords;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.ArrayList;
import java.util.List;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

class CodewordDefinitionTests {
    private final ObjectMapper mapper = new ObjectMapper();

    private JsonNode definition() {
        return mapper.readTree("""
                {"type":"codeword","grid":[[1,2,3,4,5,6,7,8,9,10,11,12,13],
                [14,15,16,17,18,19,20,21,22,23,24,25,26]],
                "alphabet":"ABCDEFGHIJKLMNOPQRSTUVWXYZ","hints":[1,14,26],
                "verse":["YOUR#WORD#IS##A","LAMP#TO#MY#PATH"]}
                """);
    }

    @Test
    void validatesAndChecksKeyAndVerseIndependently() {
        JsonNode definition = definition();
        CodewordDefinition.validate(definition);
        List<String> key = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".chars().mapToObj(c -> String.valueOf((char) c)).toList();
        List<String> verse = List.of("YOUR#WORD#IS##A", "LAMP#TO#MY#PATH");
        assertEquals(true, CodewordDefinition.check(definition, key, verse).get("correct"));
        List<String> incomplete = new ArrayList<>(key);
        incomplete.set(0, ".");
        assertEquals(false, CodewordDefinition.check(definition, incomplete, verse).get("complete"));
        assertEquals(false, CodewordDefinition.check(definition, key,
                List.of("XOUR#WORD#IS##A", "LAMP#TO#MY#PATH")).get("correct"));
    }

    @Test
    void checksVerseAgainstItsOwnDimensions() {
        var puzzle = (tools.jackson.databind.node.ObjectNode) definition();
        var rows = List.of("GOD", "IS#", "ONE");
        puzzle.set("verse", mapper.valueToTree(rows));
        CodewordDefinition.validate(puzzle);
        var key = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".chars().mapToObj(c -> String.valueOf((char) c)).toList();
        assertEquals(true, CodewordDefinition.check(puzzle, key, rows).get("correct"));
        assertThrows(IllegalArgumentException.class, () -> CodewordDefinition.check(puzzle, key, rows.subList(0, 2)));
        assertThrows(IllegalArgumentException.class, () -> CodewordDefinition.check(puzzle, key, List.of("GOD", "IS#", "ON")));
    }

    @Test
    void rejectsMismatchedVerseBlocks() {
        JsonNode definition = definition();
        List<String> key = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".chars().mapToObj(c -> String.valueOf((char) c)).toList();
        assertThrows(IllegalArgumentException.class, () -> CodewordDefinition.check(definition, key,
                List.of("YOUR.WORD#IS##A", "LAMP#TO#MY#PATH")));
    }

    @Test
    void photographedPuzzleDefinitionIsValid() throws Exception {
        JsonNode puzzle = mapper.readTree(Path.of("puzzles/codeword.json").toFile());
        CodewordDefinition.validate(puzzle);
    }
}

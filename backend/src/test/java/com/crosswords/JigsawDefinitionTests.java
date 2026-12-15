package com.crosswords;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.Arrays;
import java.util.List;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

class JigsawDefinitionTests {
    private final ObjectMapper mapper = new ObjectMapper();

    private tools.jackson.databind.JsonNode definition() {
        return mapper.readTree("""
                {"solution":["ABCDEF","GHIJKL","MNOPQR"],
                 "clues":{"across":{"1":"First row","2":"Second row","3":"Third row"}}}
                """);
    }

    @Test
    void checksCompletePlacement() {
        assertEquals("incomplete", ((CheckFeedback.Item) ((List<?>) JigsawDefinition.check(definition(), Arrays.asList(0, null)).get("feedback")).get(0)).status());
        int first = JigsawDefinition.pieces(definition().path("solution")).get(0).get("cells").equals(List.of("ABC", "GHI", "MNO")) ? 0 : 1;
        assertEquals(false, JigsawDefinition.check(definition(), List.of(1 - first, first)).get("correct"));
        assertEquals(true, JigsawDefinition.check(definition(), List.of(first, 1 - first)).get("correct"));
        assertThrows(IllegalArgumentException.class, () -> JigsawDefinition.check(definition(), List.of(0, 0)));
    }

    @Test
    void photographedPuzzleHasValidGridAndClueRows() throws Exception {
        var puzzle = mapper.readTree(Files.readString(Path.of("puzzles", "pieceword-raymond-francis.json")));
        JigsawDefinition.validate(puzzle);
        assertEquals(35, JigsawDefinition.pieces(puzzle.path("solution")).size());
    }
}

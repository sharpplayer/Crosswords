package com.crosswords;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

class TangleDefinitionTests {
    @Test
    void photographedPuzzleAcceptsOnlyPrintedLetters() throws Exception {
        var definition = new ObjectMapper().readTree(Path.of("puzzles/puzzle-tangleword.json").toFile());
        TangleDefinition.validate(definition);
        List<String> answers = new ArrayList<>();
        definition.path("solution").forEach(row -> answers.add(row.asText()));
        assertEquals("correct", TangleDefinition.check(definition, answers).get("status"));
        List<String> blank = answers.stream().map(row -> row.replaceAll("[A-Z]", ".")).toList();
        assertEquals("incomplete", TangleDefinition.check(definition, blank).get("status"));
        List<String> invalid = new ArrayList<>(answers);
        invalid.set(0, "Z" + answers.get(0).substring(1));
        assertThrows(IllegalArgumentException.class, () -> TangleDefinition.check(definition, invalid));
    }
}

package com.crosswords;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

class WordsearchDefinitionTests {
    @Test
    void checksGridBeforeMysteryAndAcceptsReverseSelections() {
        var definition = new ObjectMapper().readTree("""
                {"grid":["CAT","DOG","XXX"],"words":["CAT","DOG"],"mysteryPhrase":"X XX"}
                """);
        var cat = new WordsearchDefinition.Selection("CAT", List.of(
                new WordsearchDefinition.Cell(0, 2), new WordsearchDefinition.Cell(0, 1),
                new WordsearchDefinition.Cell(0, 0)));
        var dog = new WordsearchDefinition.Selection("DOG", List.of(
                new WordsearchDefinition.Cell(1, 0), new WordsearchDefinition.Cell(1, 1),
                new WordsearchDefinition.Cell(1, 2)));
        var incomplete = WordsearchDefinition.check(definition, List.of(cat), List.of(1));
        assertEquals("incomplete", incomplete.get("status"));
        assertEquals(1, ((List<?>) incomplete.get("feedback")).size());
        assertEquals("incorrect", WordsearchDefinition.check(definition, List.of(cat, dog), List.of()).get("status"));
        var correct = WordsearchDefinition.check(definition, List.of(cat, dog), List.of(1));
        assertEquals("correct", correct.get("status"));
        assertTrue((Boolean) correct.get("complete"));
    }
}

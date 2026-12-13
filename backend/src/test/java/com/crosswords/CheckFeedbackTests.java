package com.crosswords;

import static org.junit.jupiter.api.Assertions.*;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

class CheckFeedbackTests {
    @Test
    void incompletePartsDoNotExposeMistakesAndFullPartsIdentifyPositionsOnly() {
        var incomplete = CheckFeedback.letters("grid", "Grid", "CAT", "B.T", List.of("0-0", "0-1", "0-2"));
        assertEquals("incomplete", incomplete.status());
        assertEquals(List.of(), incomplete.targets());
        assertTrue(incomplete.message().contains("1 empty square"));
        var full = CheckFeedback.letters("grid", "Grid", "CAT", "BAT", List.of("0-0", "0-1", "0-2"));
        assertEquals("incorrect", full.status());
        assertEquals(List.of("0-0"), full.targets());
        assertFalse(full.message().contains("CAT"));
        assertEquals("incomplete", CheckFeedback.response(List.of(full, incomplete)).get("status"));
    }

    @Test
    void riddlesCheckIndependentlyAndConnectionNeverReturnsLetterTargets() {
        var root = new ObjectMapper().readTree("""
                {"riddles":[{"id":"first","answer":"CAT"},{"id":"second","answer":"DOG"}],
                 "link":{"answer":"PETS"}}
                """);
        var result = RiddleDefinition.check(root, List.of("BAT", "D.."), "BATS").getBody();
        assertEquals("incomplete", result.get("status"));
        @SuppressWarnings("unchecked")
        var items = (List<CheckFeedback.Item>) result.get("feedback");
        assertEquals("riddle:first", items.get(0).part());
        assertEquals(List.of("0"), items.get(0).targets());
        assertEquals("incomplete", items.get(1).status());
        assertEquals(List.of(), items.get(1).targets());
        assertEquals("connection", items.get(2).part());
        assertEquals("incorrect", items.get(2).status());
        assertEquals(List.of(), items.get(2).targets());
        assertEquals("correct", RiddleDefinition.check(root, List.of("cat", "dog"), "pets").getBody().get("status"));
    }
}

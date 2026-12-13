package com.crosswords;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

final class CheckFeedback {
    record Item(String part, String status, String message, List<String> targets) {}

    static Item letters(String part, String label, String expected, String entered, List<String> positions) {
        int missing = 0;
        List<String> wrong = new ArrayList<>();
        for (int i = 0; i < expected.length(); i++) {
            if (i >= entered.length() || entered.charAt(i) == '.') {
                missing++;
            } else if (entered.charAt(i) != expected.charAt(i)) {
                wrong.add(positions.get(i));
            }
        }
        if (missing > 0) {
            return new Item(part, "incomplete", label + ": " + missing
                    + (missing == 1 ? " empty square remains." : " empty squares remain."), List.of());
        }
        if (!wrong.isEmpty()) {
            String hint = part.startsWith("riddle:") ? " Revisit the marked clues." : "";
            return new Item(part, "incorrect", label + ": " + wrong.size()
                    + (wrong.size() == 1 ? " square needs another look." : " squares need another look.") + hint, wrong);
        }
        return new Item(part, "correct", label + " is correct.", List.of());
    }

    static Map<String, Object> response(List<Item> feedback) {
        boolean complete = feedback.stream().noneMatch(item -> item.status().equals("incomplete"));
        boolean correct = feedback.stream().allMatch(item -> item.status().equals("correct"));
        return Map.of("complete", complete, "correct", correct,
                "status", !complete ? "incomplete" : correct ? "correct" : "incorrect", "feedback", feedback);
    }
}

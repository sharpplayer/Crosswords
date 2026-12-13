package com.crosswords;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.http.ResponseEntity;
import tools.jackson.databind.JsonNode;

/** Validates private definitions and explicitly selects fields safe to send to players. */
final class RiddleDefinition {
    private RiddleDefinition() {
    }

    static void validate(JsonNode root) {
        JsonNode riddles = root.path("riddles");
        if (!riddles.isArray() || riddles.isEmpty() || riddles.size() > 50) {
            throw new IllegalArgumentException("riddles must contain 1 to 50 riddles");
        }
        Set<String> ids = new HashSet<>();
        for (JsonNode riddle : riddles) {
            String id = text(riddle, "id");
            if (!id.matches("[a-z0-9-]+") || !ids.add(id)) {
                throw new IllegalArgumentException("Riddle IDs must be unique lowercase identifiers");
            }
            String answer = text(riddle, "answer");
            if (!answer.matches("[A-Z]{1,50}")) {
                throw new IllegalArgumentException("Riddle answers must contain 1 to 50 uppercase letters");
            }
            text(riddle, "wholeClue");
            JsonNode clues = riddle.path("clues");
            if (!clues.isArray() || clues.size() != answer.length()) {
                throw new IllegalArgumentException("Each answer letter needs one clue");
            }
            for (JsonNode clue : clues) {
                if (!clue.isTextual() || clue.asText().isBlank() || clue.asText().length() > 2000) {
                    throw new IllegalArgumentException("Clues must be nonempty text, at most 2000 characters");
                }
            }
            JsonNode archive = riddle.path("archiveClues");
            if (!archive.isMissingNode()) {
                if (!archive.isArray()) {
                    throw new IllegalArgumentException("Riddle archiveClues must be an array of zero-based clue indexes");
                }
                Set<Integer> selected = new HashSet<>();
                for (JsonNode index : archive) {
                    if (!index.isIntegralNumber() || index.asInt() < 0 || index.asInt() >= clues.size()
                            || !selected.add(index.asInt())) {
                        throw new IllegalArgumentException("Invalid riddle archive clue index");
                    }
                }
            }
        }
        if (root.has("link")) {
            text(root.path("link"), "prompt");
            String answer = text(root.path("link"), "answer");
            if (!answer.matches("[A-Z]+(?: [A-Z]+)*") || answer.length() > 100) {
                throw new IllegalArgumentException("Link answer must contain uppercase words separated by single spaces");
            }
        }
    }

    static Map<String, Object> publicFields(JsonNode root, boolean archived) {
        List<Map<String, Object>> riddles = new ArrayList<>();
        for (JsonNode riddle : root.path("riddles")) {
            Set<Integer> visible = new HashSet<>();
            for (JsonNode index : riddle.path("archiveClues")) {
                visible.add(index.asInt());
            }
            List<String> clues = new ArrayList<>();
            for (int i = 0; i < riddle.path("clues").size(); i++) {
                clues.add(!archived || visible.contains(i) ? riddle.path("clues").get(i).asText() : null);
            }
            riddles.add(Map.of("id", riddle.path("id").asText(), "clues", clues,
                    "wholeClue", riddle.path("wholeClue").asText(),
                    "answerLength", riddle.path("answer").asText().length()));
        }
        Map<String, Object> result = new HashMap<>();
        result.put("riddles", riddles);
        if (root.has("note")) {
            result.put("note", root.path("note").asText());
        }
        if (root.has("link")) {
            JsonNode link = root.path("link");
            List<Integer> lengths = java.util.Arrays.stream(link.path("answer").asText().split(" "))
                    .map(String::length).toList();
            result.put("link", Map.of("prompt", link.path("prompt").asText(), "wordLengths", lengths));
        }
        return result;
    }

    static ResponseEntity<Map<String, Object>> check(JsonNode root, List<String> answers, String linkAnswer) {
        JsonNode riddles = root.path("riddles");
        if (answers == null || answers.size() != riddles.size()) {
            return ResponseEntity.badRequest().build();
        }
        List<CheckFeedback.Item> feedback = new ArrayList<>();
        for (int i = 0; i < riddles.size(); i++) {
            String expected = riddles.get(i).path("answer").asText();
            String entered = normalize(answers.get(i));
            if (entered == null || !entered.matches("[A-Z.]*") || entered.length() > expected.length()) {
                return ResponseEntity.badRequest().build();
            }
            feedback.add(CheckFeedback.letters("riddle:" + riddles.get(i).path("id").asText(),
                    "Riddle " + (i + 1), expected, entered,
                    java.util.stream.IntStream.range(0, expected.length()).mapToObj(Integer::toString).toList()));
        }
        if (root.has("link")) {
            String expected = normalize(root.path("link").path("answer").asText());
            String entered = normalize(linkAnswer == null ? "" : linkAnswer);
            if (!entered.matches("[A-Z.]*") || entered.length() > expected.length()) {
                return ResponseEntity.badRequest().build();
            }
            boolean complete = entered.length() == expected.length() && !entered.contains(".");
            boolean correct = expected.equals(entered);
            feedback.add(new CheckFeedback.Item("connection", !complete ? "incomplete" : correct ? "correct" : "incorrect",
                    !complete ? "Complete the connection answer." : correct ? "The connection is correct."
                            : "Reconsider what the answers have in common.", List.of()));
        }
        return ResponseEntity.ok(CheckFeedback.response(feedback));
    }

    private static String normalize(String value) {
        return value == null ? null : value.toUpperCase(Locale.ROOT).replaceAll("\\s+", "");
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.path(field);
        if (!value.isTextual() || value.asText().isBlank() || value.asText().length() > 2000) {
            throw new IllegalArgumentException("Missing or invalid " + field);
        }
        return value.asText();
    }
}

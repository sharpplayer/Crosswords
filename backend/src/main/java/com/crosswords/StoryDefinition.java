package com.crosswords;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import tools.jackson.databind.JsonNode;

final class StoryDefinition {
    private static final Pattern REFERENCE = Pattern.compile("\\((\\d+)([AD])\\)");

    static void validate(JsonNode root) {
        JsonNode story = root.path("story");
        if (!story.isArray() || story.isEmpty()) {
            throw new IllegalArgumentException("Story must contain sentences");
        }
        var references = new HashSet<String>();
        for (JsonNode sentence : story) {
            if (!sentence.isTextual() || sentence.asText().isBlank()) {
                throw new IllegalArgumentException("Story sentences must be nonempty text");
            }
            var matcher = REFERENCE.matcher(sentence.asText());
            while (matcher.find()) {
                String direction = matcher.group(2).equals("A") ? "across" : "down";
                if (!root.path("clues").path(direction).has(matcher.group(1))) {
                    throw new IllegalArgumentException("Story reference does not match a grid entry");
                }
                references.add(direction + matcher.group(1));
            }
        }
        for (String direction : List.of("across", "down")) {
            for (var clue : root.path("clues").path(direction).properties()) {
                if (!references.contains(direction + clue.getKey())) {
                    throw new IllegalArgumentException("Every entry needs a story blank");
                }
            }
        }
        JsonNode cells = root.path("highlightedCells");
        if (!cells.isArray() || cells.isEmpty()) {
            throw new IllegalArgumentException("Story needs highlighted cells");
        }
        var seen = new HashSet<String>();
        StringBuilder extracted = new StringBuilder();
        for (JsonNode cell : cells) {
            if (!cell.isTextual() || !cell.asText().matches("\\d+-\\d+") || !seen.add(cell.asText())) {
                throw new IllegalArgumentException("Invalid or duplicate highlighted cell");
            }
            String[] parts = cell.asText().split("-");
            int row = Integer.parseInt(parts[0]);
            int column = Integer.parseInt(parts[1]);
            String line = root.path("solution").path(row).asText("");
            if (column >= line.length() || line.charAt(column) == '#') {
                throw new IllegalArgumentException("Highlighted cells must have solution letters");
            }
            extracted.append(line.charAt(column));
        }
        JsonNode answers = root.path("characterAnswers");
        if (!answers.isArray() || answers.isEmpty()) {
            throw new IllegalArgumentException("Story needs character answers");
        }
        StringBuilder names = new StringBuilder();
        for (JsonNode answer : answers) {
            if (!answer.isTextual() || !answer.asText().matches("[A-Z]+")) {
                throw new IllegalArgumentException("Character answers must be uppercase words");
            }
            names.append(answer.asText());
        }
        if (!sorted(extracted.toString()).equals(sorted(names.toString()))) {
            throw new IllegalArgumentException("Highlighted letters must form the character answers");
        }
    }

    static Map<String, Object> publicFields(JsonNode root, boolean archived) {
        var lengths = new ArrayList<Integer>();
        root.path("characterAnswers").forEach(answer -> lengths.add(answer.asText().length()));
        Map<String, Object> fields = new HashMap<>();
        fields.put("characterLengths", lengths);
        fields.put("highlightedCells", root.path("highlightedCells"));
        if (!archived) {
            fields.put("story", root.path("story"));
            return fields;
        }

        var story = new ArrayList<String>();
        var clues = Map.of("across", new HashMap<String, String>(), "down", new HashMap<String, String>());
        var seen = new HashSet<String>();
        for (JsonNode sentence : root.path("story")) {
            String text = sentence.asText();
            var matcher = REFERENCE.matcher(text);
            while (matcher.find()) {
                if (seen.add(matcher.group()) && seen.size() > 2) {
                    text = text.substring(0, matcher.start()).stripTrailing() + "…";
                    break;
                }
            }
            story.add(text);
            matcher.reset(text);
            while (matcher.find()) {
                String direction = matcher.group(2).equals("A") ? "across" : "down";
                clues.get(direction).put(matcher.group(1), text);
            }
            if (seen.size() >= 2) {
                break;
            }
        }
        fields.put("story", story);
        fields.put("clues", clues);
        return fields;
    }

    static boolean answersComplete(JsonNode root, List<String> answers) {
        if (answers == null || answers.size() != root.path("characterAnswers").size()) {
            return false;
        }
        for (int i = 0; i < answers.size(); i++) {
            if (answers.get(i) == null || !answers.get(i).matches("[A-Za-z]+")
                    || answers.get(i).length() != root.path("characterAnswers").get(i).asText().length()) {
                return false;
            }
        }
        return true;
    }

    static boolean answersCorrect(JsonNode root, List<String> answers) {
        if (!answersComplete(root, answers)) {
            return false;
        }
        var expected = new ArrayList<String>();
        root.path("characterAnswers").forEach(answer -> expected.add(answer.asText()));
        for (String answer : answers) {
            if (!expected.remove(answer.toUpperCase(java.util.Locale.ROOT))) {
                return false;
            }
        }
        return expected.isEmpty();
    }

    private static String sorted(String value) {
        return value.chars().sorted().collect(StringBuilder::new, StringBuilder::appendCodePoint,
                StringBuilder::append).toString();
    }
}

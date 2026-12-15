package com.crosswords;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Collections;
import java.util.Random;
import java.util.Set;
import java.util.HashSet;
import tools.jackson.databind.JsonNode;

final class JigsawDefinition {
    private JigsawDefinition() {
    }

    static void validate(JsonNode root) {
        JsonNode solution = root.path("solution");
        if (!solution.isArray() || solution.isEmpty() || solution.size() > 48 || solution.size() % 3 != 0) {
            throw new IllegalArgumentException("Jigsaw solution height must be a multiple of three");
        }
        int width = solution.get(0).asText("").length();
        if (width < 3 || width > 48 || width % 3 != 0) {
            throw new IllegalArgumentException("Jigsaw solution width must be a multiple of three");
        }
        for (JsonNode row : solution) {
            if (!row.isTextual() || row.asText().length() != width || !row.asText().matches("[A-Z#]+")) {
                throw new IllegalArgumentException("Jigsaw rows must contain uppercase letters and #");
            }
        }
        JsonNode clues = root.path("clues");
        JsonNode across = clues.path("across");
        if (!across.isObject()) {
            throw new IllegalArgumentException("Jigsaw requires across clue groups");
        }
        Set<String> expected = new HashSet<>();
        for (int row = 1; row <= solution.size(); row++) {
            if (java.util.Arrays.stream(solution.get(row - 1).asText().split("#")).anyMatch(word -> word.length() >= 2)) {
                expected.add(Integer.toString(row));
            }
        }
        Set<String> actual = new HashSet<>();
        across.properties().forEach(entry -> {
            if (!entry.getValue().isTextual() || entry.getValue().asText().isBlank()) {
                throw new IllegalArgumentException("Blank jigsaw clue for row " + entry.getKey());
            }
            actual.add(entry.getKey());
        });
        if (!actual.containsAll(expected)) {
            throw new IllegalArgumentException("Jigsaw clues must include rows with across words: expected " + expected);
        }
    }

    static List<Map<String, Object>> pieces(JsonNode solution) {
        List<Map<String, Object>> pieces = new ArrayList<>();
        int width = solution.get(0).asText().length();
        for (int row = 0; row < solution.size(); row += 3) {
            for (int column = 0; column < width; column += 3) {
                List<String> cells = new ArrayList<>();
                for (int offset = 0; offset < 3; offset++) {
                    cells.add(solution.get(row + offset).asText().substring(column, column + 3));
                }
                pieces.add(Map.of("id", pieces.size(), "cells", cells));
            }
        }
        Collections.shuffle(pieces, new Random(solution.toString().hashCode()));
        List<Map<String, Object>> numbered = new ArrayList<>();
        for (int index = 0; index < pieces.size(); index++) {
            numbered.add(Map.of("id", index, "cells", pieces.get(index).get("cells")));
        }
        return numbered;
    }

    static Map<String, Object> check(JsonNode definition, List<Integer> placements) {
        JsonNode solution = definition.path("solution");
        int width = solution.get(0).asText().length();
        int columns = width / 3;
        int count = solution.size() / 3 * columns;
        List<Map<String, Object>> pieces = pieces(solution);
        if (placements == null || placements.size() != count) {
            throw new IllegalArgumentException("Invalid placements");
        }
        boolean[] seen = new boolean[count];
        int missing = 0;
        boolean correct = true;
        for (int slot = 0; slot < count; slot++) {
            Integer piece = placements.get(slot);
            if (piece == null) {
                missing++;
                continue;
            }
            if (piece < 0 || piece >= count || seen[piece]) {
                throw new IllegalArgumentException("Invalid piece");
            }
            seen[piece] = true;
            int row = slot / columns * 3;
            int column = slot % columns * 3;
            List<String> expected = new ArrayList<>();
            for (int offset = 0; offset < 3; offset++) {
                expected.add(solution.get(row + offset).asText().substring(column, column + 3));
            }
            if (!pieces.get(piece).get("cells").equals(expected)) {
                correct = false;
            }
        }
        String state = missing > 0 ? "incomplete" : correct ? "correct" : "incorrect";
        String message = missing > 0 ? "You have " + missing + (missing == 1 ? " piece" : " pieces") + " left to place."
                : correct ? "All pieces are in the right places." : "All pieces are placed. Try rearranging them.";
        Map<String, Object> response = new HashMap<>();
        response.put("complete", missing == 0);
        response.put("correct", missing == 0 && correct);
        response.put("feedback", List.of(new CheckFeedback.Item("pieces", state, message, List.of())));
        return response;
    }
}

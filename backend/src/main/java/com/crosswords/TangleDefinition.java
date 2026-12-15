package com.crosswords;

import java.util.List;
import java.util.Map;
import tools.jackson.databind.JsonNode;

final class TangleDefinition {
    private TangleDefinition() {
    }

    static void validate(JsonNode root) {
        JsonNode grid = root.path("grid");
        JsonNode choices = root.path("choices");
        JsonNode solution = root.path("solution");
        if (!choices.isArray() || choices.size() != grid.size() || !solution.isArray()) {
            throw new IllegalArgumentException("Tangle choices and solution must match the grid");
        }
        for (int row = 0; row < grid.size(); row++) {
            JsonNode choiceRow = choices.get(row);
            String gridRow = grid.get(row).asText();
            String solutionRow = solution.get(row).asText();
            if (!choiceRow.isArray() || choiceRow.size() != gridRow.length()) {
                throw new IllegalArgumentException("Tangle choice row must match grid width");
            }
            for (int column = 0; column < gridRow.length(); column++) {
                String pair = choiceRow.get(column).asText("");
                if (gridRow.charAt(column) == '#') {
                    if (!pair.equals("#")) {
                        throw new IllegalArgumentException("Blocked tangle cells need # choices");
                    }
                } else if (!pair.matches("[A-Z]{2}") || pair.charAt(0) == pair.charAt(1)
                        || pair.indexOf(solutionRow.charAt(column)) < 0) {
                    throw new IllegalArgumentException("Tangle answer must be one of the two choices");
                }
            }
        }
    }

    static Map<String, Object> check(JsonNode definition, List<String> rows) {
        JsonNode solution = definition.path("solution");
        JsonNode choices = definition.path("choices");
        if (rows == null || rows.size() != solution.size()) {
            throw new IllegalArgumentException("Invalid tangle rows");
        }
        StringBuilder expected = new StringBuilder();
        StringBuilder entered = new StringBuilder();
        List<String> positions = new java.util.ArrayList<>();
        for (int row = 0; row < solution.size(); row++) {
            String answerRow = solution.get(row).asText();
            String inputRow = rows.get(row);
            if (inputRow == null || inputRow.length() != answerRow.length()) {
                throw new IllegalArgumentException("Invalid tangle row width");
            }
            for (int column = 0; column < answerRow.length(); column++) {
                char input = inputRow.charAt(column);
                String pair = choices.get(row).get(column).asText();
                if (pair.equals("#")) {
                    if (input != '#') {
                        throw new IllegalArgumentException("Invalid tangle block");
                    }
                    continue;
                }
                if (input != '.' && pair.indexOf(input) < 0) {
                    throw new IllegalArgumentException("Invalid tangle choice");
                }
                expected.append(answerRow.charAt(column));
                entered.append(input);
                positions.add(row + "-" + column);
            }
        }
        return CheckFeedback.response(List.of(CheckFeedback.letters("grid", "Grid",
                expected.toString(), entered.toString(), positions)));
    }
}

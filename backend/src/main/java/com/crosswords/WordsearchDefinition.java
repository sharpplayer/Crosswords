package com.crosswords;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import tools.jackson.databind.JsonNode;

final class WordsearchDefinition {
    record Cell(int row, int column) {
    }

    record Selection(String word, List<Cell> cells) {
    }

    private WordsearchDefinition() {
    }

    static void validate(JsonNode root) {
        JsonNode grid = root.path("grid");
        JsonNode words = root.path("words");
        if (!grid.isArray() || grid.isEmpty() || grid.size() > 50 || !words.isArray() || words.isEmpty()) {
            throw new IllegalArgumentException("Wordsearch needs grid rows and words");
        }
        int width = grid.get(0).asText("").length();
        if (width < 1 || width > 50) {
            throw new IllegalArgumentException("Invalid wordsearch width");
        }
        for (JsonNode row : grid) {
            if (!row.isTextual() || row.asText().length() != width || !row.asText().matches("[A-Z]+")) {
                throw new IllegalArgumentException("Wordsearch rows must be equal-width uppercase letters");
            }
        }
        Set<String> seen = new HashSet<>();
        for (JsonNode wordNode : words) {
            String word = wordNode.asText("");
            if (!wordNode.isTextual() || !word.matches("[A-Z]+") || !seen.add(word) || !contains(grid, word)) {
                throw new IllegalArgumentException("Invalid or absent wordsearch word: " + word);
            }
        }
        if (root.has("mysteryPhrase") && (!root.path("mysteryPhrase").isTextual()
                || !root.path("mysteryPhrase").asText().matches("[A-Z ]+"))) {
            throw new IllegalArgumentException("Invalid mystery phrase");
        }
    }

    private static boolean contains(JsonNode grid, String word) {
        for (int row = 0; row < grid.size(); row++) {
            for (int column = 0; column < grid.get(row).asText().length(); column++) {
                for (int dr = -1; dr <= 1; dr++) {
                    for (int dc = -1; dc <= 1; dc++) {
                        if (dr == 0 && dc == 0) {
                            continue;
                        }
                        boolean match = true;
                        for (int i = 0; i < word.length(); i++) {
                            int r = row + dr * i;
                            int c = column + dc * i;
                            if (r < 0 || r >= grid.size() || c < 0 || c >= grid.get(r).asText().length()
                                    || grid.get(r).asText().charAt(c) != word.charAt(i)) {
                                match = false;
                                break;
                            }
                        }
                        if (match) {
                            return true;
                        }
                    }
                }
            }
        }
        return false;
    }

    static Map<String, Object> check(JsonNode definition, List<Selection> selections, List<Integer> wordBreaks) {
        JsonNode grid = definition.path("grid");
        Set<String> expected = new HashSet<>();
        definition.path("words").forEach(word -> expected.add(word.asText()));
        Set<String> found = new HashSet<>();
        Set<Cell> used = new HashSet<>();
        List<String> invalid = new ArrayList<>();
        if (selections != null) {
            for (Selection selection : selections) {
                if (selection == null || !expected.contains(selection.word()) || !found.add(selection.word())
                        || !validPath(grid, selection)) {
                    invalid.add(selection == null ? "unknown" : selection.word());
                    continue;
                }
                used.addAll(selection.cells());
            }
        }
        List<CheckFeedback.Item> feedback = new ArrayList<>();
        int remaining = expected.size() - found.size();
        if (!invalid.isEmpty()) {
            feedback.add(new CheckFeedback.Item("grid", "incorrect", "Some selected words need another look.", invalid));
        } else if (remaining > 0) {
            feedback.add(new CheckFeedback.Item("grid", "incomplete", remaining
                    + (remaining == 1 ? " word remains." : " words remain."), List.of()));
        } else {
            feedback.add(new CheckFeedback.Item("grid", "correct", "All words are selected.", List.of()));
        }
        if (definition.has("mysteryPhrase") && remaining == 0 && invalid.isEmpty()) {
            String expectedPhrase = definition.path("mysteryPhrase").asText();
            StringBuilder spare = new StringBuilder();
            for (int row = 0; row < grid.size(); row++) {
                for (int column = 0; column < grid.get(row).asText().length(); column++) {
                    if (!used.contains(new Cell(row, column))) {
                        spare.append(grid.get(row).asText().charAt(column));
                    }
                }
            }
            List<Integer> expectedBreaks = new ArrayList<>();
            int position = 0;
            for (String part : expectedPhrase.split(" +")) {
                position += part.length();
                expectedBreaks.add(position);
            }
            expectedBreaks.remove(expectedBreaks.size() - 1);
            String status;
            String message;
            if (!spare.toString().equals(expectedPhrase.replace(" ", ""))) {
                status = "incorrect";
                message = "The unused letters need another look.";
            } else if (wordBreaks == null || !new HashSet<>(wordBreaks).equals(new HashSet<>(expectedBreaks))
                    || wordBreaks.size() != expectedBreaks.size()) {
                status = "incorrect";
                message = "Check the mystery phrase word breaks.";
            } else {
                status = "correct";
                message = "Mystery phrase is correct.";
            }
            feedback.add(new CheckFeedback.Item("mystery", status, message, List.of()));
        }
        return CheckFeedback.response(feedback);
    }

    private static boolean validPath(JsonNode grid, Selection selection) {
        List<Cell> cells = selection.cells();
        String word = selection.word();
        if (cells == null || cells.size() != word.length() || cells.isEmpty()) {
            return false;
        }
        if (cells.get(0) == null || (cells.size() > 1 && cells.get(1) == null)) {
            return false;
        }
        int dr = cells.size() == 1 ? 0 : Integer.compare(cells.get(1).row(), cells.get(0).row());
        int dc = cells.size() == 1 ? 0 : Integer.compare(cells.get(1).column(), cells.get(0).column());
        if (cells.size() > 1 && dr == 0 && dc == 0) {
            return false;
        }
        StringBuilder letters = new StringBuilder();
        for (int i = 0; i < cells.size(); i++) {
            Cell cell = cells.get(i);
            if (cell == null || cell.row() < 0 || cell.row() >= grid.size()
                    || cell.column() < 0 || cell.column() >= grid.get(cell.row()).asText().length()
                    || cell.row() != cells.get(0).row() + dr * i
                    || cell.column() != cells.get(0).column() + dc * i) {
                return false;
            }
            letters.append(grid.get(cell.row()).asText().charAt(cell.column()));
        }
        return letters.toString().equals(word) || letters.reverse().toString().equals(word);
    }
}

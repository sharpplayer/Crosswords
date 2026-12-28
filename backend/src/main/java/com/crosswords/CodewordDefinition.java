package com.crosswords;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import tools.jackson.databind.JsonNode;

final class CodewordDefinition {
    private CodewordDefinition() {
    }

    static void validate(JsonNode root) {
        JsonNode grid = root.path("grid");
        JsonNode alphabet = root.path("alphabet");
        JsonNode hints = root.path("hints");
        JsonNode verse = root.path("verse");
        if (!grid.isArray() || grid.isEmpty() || grid.size() > 50 || !grid.get(0).isArray()
                || grid.get(0).size() < 1 || grid.get(0).size() > 50) {
            throw new IllegalArgumentException("Invalid codeword grid");
        }
        Set<Integer> used = new HashSet<>();
        int width = grid.get(0).size();
        for (JsonNode row : grid) {
            if (!row.isArray() || row.size() != width) {
                throw new IllegalArgumentException("Codeword rows must have equal width");
            }
            for (JsonNode cell : row) {
                if (!cell.isIntegralNumber() || cell.asInt() < 0 || cell.asInt() > 26) {
                    throw new IllegalArgumentException("Codeword cells must be numbers from 0 to 26");
                }
                if (cell.asInt() > 0) {
                    used.add(cell.asInt());
                }
            }
        }
        if (used.size() != 26 || !alphabet.isTextual() || !alphabet.asText().matches("[A-Z]{26}")
                || alphabet.asText().chars().distinct().count() != 26) {
            throw new IllegalArgumentException("Codeword must use all 26 letters exactly once in its key");
        }
        if (!hints.isArray() || hints.size() != 3) {
            throw new IllegalArgumentException("Codeword needs three hints");
        }
        Set<Integer> hintNumbers = new HashSet<>();
        for (JsonNode hint : hints) {
            if (!hint.isIntegralNumber() || hint.asInt() < 1 || hint.asInt() > 26 || !hintNumbers.add(hint.asInt())) {
                throw new IllegalArgumentException("Codeword hints must be three distinct key numbers");
            }
        }
        if (!verse.isArray() || verse.isEmpty()) {
            throw new IllegalArgumentException("Codeword verse must have at least one row");
        }
        int verseWidth = verse.get(0).asText("").length();
        for (JsonNode row : verse) {
            if (!row.isTextual() || row.asText().length() != verseWidth || !row.asText().matches("[A-Z#]+")) {
                throw new IllegalArgumentException("Codeword verse rows must have equal width and contain letters or blocks");
            }
        }
        JsonNode citation = root.path("verseCitation");
        if (!citation.isMissingNode() && !citation.isTextual()) {
            throw new IllegalArgumentException("Verse citation must be text");
        }
    }

    static Map<String, Object> check(JsonNode definition, List<String> key, List<String> verse) {
        if (key == null || key.size() != 26 || verse == null || verse.size() != definition.path("verse").size()) {
            throw new IllegalArgumentException("Invalid codeword answer dimensions");
        }
        StringBuilder enteredKey = new StringBuilder();
        StringBuilder expectedKey = new StringBuilder();
        List<String> keyPositions = new ArrayList<>();
        for (int i = 0; i < 26; i++) {
            String letter = key.get(i);
            if (letter == null || !letter.matches("[A-Z.]")) {
                throw new IllegalArgumentException("Invalid codeword key letter");
            }
            enteredKey.append(letter);
            expectedKey.append(definition.path("alphabet").asText().charAt(i));
            keyPositions.add(Integer.toString(i + 1));
        }
        StringBuilder expectedVerse = new StringBuilder();
        StringBuilder enteredVerse = new StringBuilder();
        List<String> versePositions = new ArrayList<>();
        for (int row = 0; row < verse.size(); row++) {
            String expected = definition.path("verse").get(row).asText();
            String entered = verse.get(row);
            if (entered == null || entered.length() != expected.length() || !entered.matches("[A-Z.#]+")) {
                throw new IllegalArgumentException("Invalid codeword verse row");
            }
            for (int column = 0; column < expected.length(); column++) {
                if (expected.charAt(column) == '#') {
                    if (entered.charAt(column) != '#') {
                        throw new IllegalArgumentException("Verse blocks must match");
                    }
                } else {
                    if (entered.charAt(column) == '#') {
                        throw new IllegalArgumentException("Verse blocks must match");
                    }
                    expectedVerse.append(expected.charAt(column));
                    enteredVerse.append(entered.charAt(column));
                    versePositions.add(row + "-" + column);
                }
            }
        }
        return CheckFeedback.response(List.of(
                CheckFeedback.letters("key", "Letter key", expectedKey.toString(), enteredKey.toString(), keyPositions),
                CheckFeedback.letters("verse", "Mystery verse", expectedVerse.toString(), enteredVerse.toString(), versePositions)));
    }
}

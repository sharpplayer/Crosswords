INSERT INTO crossword_words (word) VALUES
    ('GENESIS'),
    ('LEVITICUS'),
    ('DEUTERONOMY'),
    ('ECCLESIASTES'),
    ('LAMENTATIONS'),
    ('COLOSSIANS')
ON CONFLICT (word) DO NOTHING;

INSERT INTO crossword_word_versions (word, version)
SELECT word, 'NONE' FROM crossword_words
WHERE word IN ('GENESIS', 'LEVITICUS', 'DEUTERONOMY', 'ECCLESIASTES', 'LAMENTATIONS', 'COLOSSIANS')
ON CONFLICT (word, version) DO NOTHING;

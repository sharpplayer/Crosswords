CREATE TABLE crossword_word_versions (
    word VARCHAR(30) NOT NULL REFERENCES crossword_words(word),
    version VARCHAR(20) NOT NULL,
    PRIMARY KEY (word, version)
);

INSERT INTO crossword_word_versions (word, version)
SELECT word, 'NIV' FROM crossword_words;

INSERT INTO crossword_words (word) VALUES
    ('EGO'),
    ('TIREDNESS'),
    ('TRAY'),
    ('VIA'),
    ('XRAY');

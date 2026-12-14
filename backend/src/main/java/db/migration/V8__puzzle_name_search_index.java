package db.migration;

import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

public class V8__puzzle_name_search_index extends BaseJavaMigration {
    @Override
    public void migrate(Context context) throws Exception {
        if ("PostgreSQL".equals(context.getConnection().getMetaData().getDatabaseProductName())) {
            try (var statement = context.getConnection().createStatement()) {
                statement.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm");
                statement.execute("CREATE INDEX crossword_puzzles_title_trgm_idx ON crossword_puzzles USING gin (LOWER(title) gin_trgm_ops)");
            }
        }
    }
}

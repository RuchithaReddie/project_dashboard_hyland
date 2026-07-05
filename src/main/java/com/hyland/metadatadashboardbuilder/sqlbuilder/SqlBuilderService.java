package com.hyland.metadatadashboardbuilder.sqlbuilder;

import com.hyland.metadatadashboardbuilder.querybuilder.LogicalQuery;

/**
 * Contract for converting a logical query into a database-specific SQL statement.
 */
public interface SqlBuilderService {

    /**
     * Builds a parameterized SQL statement from a logical query.
     *
     * @param logicalQuery the logical query model to translate
     * @return the generated SQL and its parameter bindings
     */
    SqlGenerationResult buildSql(LogicalQuery logicalQuery);
}

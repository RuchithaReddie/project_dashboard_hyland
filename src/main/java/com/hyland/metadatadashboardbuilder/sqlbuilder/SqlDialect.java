package com.hyland.metadatadashboardbuilder.sqlbuilder;

/**
 * Strategy interface for SQL generation differences between database dialects.
 */
public interface SqlDialect {

    /**
     * Returns the parameter placeholder used by the dialect, such as ? or $1.
     */
    String parameterPlaceholder(int index);

    /**
     * Returns the dialect-specific identifier quoting style.
     */
    default String quoteIdentifier(String identifier) {
        return identifier;
    }

    /**
     * Returns the dialect-specific limit clause.
     */
    default String limitClause(int limit) {
        return "LIMIT " + limit;
    }

    /**
     * Returns the dialect-specific offset clause.
     */
    default String offsetClause(int offset) {
        return "OFFSET " + offset;
    }
}

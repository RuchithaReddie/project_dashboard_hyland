package com.hyland.metadatadashboardbuilder.sqlbuilder;

import org.springframework.stereotype.Component;

/**
 * PostgreSQL-specific SQL dialect implementation.
 */
@Component
public class PostgreSqlDialect implements SqlDialect {

    @Override
    public String parameterPlaceholder(int index) {
        return "$" + index;
    }

    @Override
    public String quoteIdentifier(String identifier) {
        return identifier == null ? null : "\"" + identifier + "\"";
    }
}

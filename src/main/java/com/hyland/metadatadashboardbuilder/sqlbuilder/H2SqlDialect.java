package com.hyland.metadatadashboardbuilder.sqlbuilder;

import org.springframework.stereotype.Component;

/**
 * H2-specific SQL dialect implementation.
 */
@Component
public class H2SqlDialect implements SqlDialect {

    @Override
    public String parameterPlaceholder(int index) {
        return "?";
    }

    @Override
    public String quoteIdentifier(String identifier) {
        return identifier == null ? null : "\"" + identifier + "\"";
    }
}

package com.hyland.metadatadashboardbuilder.sqlbuilder;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;
import java.util.Map;

/**
 * Result of translating a logical query into a parameterized SQL statement.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SqlGenerationResult {

    private String generatedSql;
    private List<SqlParameter> parameters;
    private Map<String, Object> executionMetadata;
    private List<String> warnings;
}

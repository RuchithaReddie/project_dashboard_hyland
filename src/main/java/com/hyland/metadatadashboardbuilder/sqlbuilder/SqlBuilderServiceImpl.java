package com.hyland.metadatadashboardbuilder.sqlbuilder;

import com.hyland.metadatadashboardbuilder.querybuilder.LogicalAggregation;
import com.hyland.metadatadashboardbuilder.querybuilder.LogicalField;
import com.hyland.metadatadashboardbuilder.querybuilder.LogicalFilter;
import com.hyland.metadatadashboardbuilder.querybuilder.LogicalGroupBy;
import com.hyland.metadatadashboardbuilder.querybuilder.LogicalQuery;
import com.hyland.metadatadashboardbuilder.querybuilder.LogicalSort;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Converts a validated logical query into parameterized SQL.
 *
 * <p>The transformation is dialect-aware so changing from H2 to PostgreSQL only requires
 * swapping the SQL dialect implementation. The builder never concatenates user input directly;
 * it binds values as prepared-statement parameters instead.</p>
 */
@Service
@RequiredArgsConstructor
public class SqlBuilderServiceImpl implements SqlBuilderService {

    private final H2SqlDialect h2SqlDialect;

    @Override
    public SqlGenerationResult buildSql(LogicalQuery logicalQuery) {
        if (logicalQuery == null) {
            throw new IllegalArgumentException("Logical query must not be null.");
        }

        SqlDialect dialect = h2SqlDialect;
        List<SqlParameter> parameters = new ArrayList<>();
        List<String> warnings = new ArrayList<>();
        Map<String, Object> executionMetadata = new LinkedHashMap<>();

        List<String> selectColumns = new ArrayList<>();
        if (logicalQuery.getAggregations() != null && !logicalQuery.getAggregations().isEmpty()) {
            if (logicalQuery.getGroupByFields() != null) {
                for (LogicalGroupBy groupByField : logicalQuery.getGroupByFields()) {
                    selectColumns.add(dialect.quoteIdentifier(groupByField.getField()) + " AS " + dialect.quoteIdentifier(groupByField.getField()));
                }
            }
            for (LogicalAggregation aggregation : logicalQuery.getAggregations()) {
                selectColumns.add(buildAggregationExpression(aggregation, dialect));
            }
        } else if (logicalQuery.getSelectedFields() != null) {
            for (LogicalField field : logicalQuery.getSelectedFields()) {
                selectColumns.add(dialect.quoteIdentifier(field.getFieldPath()) + " AS " + dialect.quoteIdentifier(field.getRoleName()));
            }
        }

        if (selectColumns.isEmpty()) {
            selectColumns.add("*" );
        }

        StringBuilder sql = new StringBuilder();
        sql.append("SELECT ").append(String.join(", ", selectColumns)).append("\n");
        sql.append("FROM dataset_rows\n");

        if (logicalQuery.getFilters() != null && !logicalQuery.getFilters().isEmpty()) {
            List<String> whereClauses = new ArrayList<>();
            for (LogicalFilter filter : logicalQuery.getFilters()) {
                String placeholder = dialect.parameterPlaceholder(parameters.size() + 1);
                String clause = buildFilterClause(filter, placeholder, dialect);
                whereClauses.add(clause);
                parameters.add(SqlParameter.builder()
                        .index(parameters.size() + 1)
                        .name(filter.getField())
                        .value(filter.getValue())
                        .build());
            }
            sql.append("WHERE ").append(String.join(" AND ", whereClauses)).append("\n");
        }

        if (logicalQuery.getGroupByFields() != null && !logicalQuery.getGroupByFields().isEmpty()) {
            List<String> groupByColumns = logicalQuery.getGroupByFields().stream()
                    .map(groupByField -> dialect.quoteIdentifier(groupByField.getField()))
                    .collect(Collectors.toList());
            sql.append("GROUP BY ").append(String.join(", ", groupByColumns)).append("\n");
        }

        if (logicalQuery.getAggregations() != null && !logicalQuery.getAggregations().isEmpty()) {
            for (LogicalAggregation aggregation : logicalQuery.getAggregations()) {
                executionMetadata.put("aggregation", aggregation.getFunction());
                executionMetadata.put("measure", aggregation.getField());
            }
        }

        if (logicalQuery.getSorting() != null && !logicalQuery.getSorting().isEmpty()) {
            List<String> orderClauses = new ArrayList<>();
            for (LogicalSort sort : logicalQuery.getSorting()) {
                orderClauses.add(dialect.quoteIdentifier(sort.getField()) + " " + sort.getDirection().toUpperCase());
            }
            sql.append("ORDER BY ").append(String.join(", ", orderClauses)).append("\n");
        }

        executionMetadata.put("dialect", "H2");
        executionMetadata.put("parameterCount", parameters.size());

        return SqlGenerationResult.builder()
                .generatedSql(sql.toString().trim())
                .parameters(parameters)
                .executionMetadata(executionMetadata)
                .warnings(warnings)
                .build();
    }

    private String buildFilterClause(LogicalFilter filter, String placeholder, SqlDialect dialect) {
        String field = dialect.quoteIdentifier(filter.getField());
        switch (filter.getOperator().toUpperCase()) {
            case "=":
                return field + " = " + placeholder;
            case "!=":
                return field + " != " + placeholder;
            case ">":
                return field + " > " + placeholder;
            case "<":
                return field + " < " + placeholder;
            case ">=":
                return field + " >= " + placeholder;
            case "<=":
                return field + " <= " + placeholder;
            case "LIKE":
                return field + " LIKE " + placeholder;
            case "IN":
                return field + " IN (" + placeholder + ")";
            case "NOT_IN":
                return field + " NOT IN (" + placeholder + ")";
            case "BETWEEN":
                return field + " BETWEEN " + placeholder + " AND " + placeholder;
            case "IS_NULL":
                return field + " IS NULL";
            case "IS_NOT_NULL":
                return field + " IS NOT NULL";
            default:
                throw new IllegalArgumentException("Unsupported filter operator: " + filter.getOperator());
        }
    }

    private String buildAggregationExpression(LogicalAggregation aggregation, SqlDialect dialect) {
        String function = aggregation.getFunction().toUpperCase();
        String field = dialect.quoteIdentifier(aggregation.getField());
        String alias = function.toLowerCase() + "_" + aggregation.getField().replaceAll("[^A-Za-z0-9_]", "_");
        return function + "(" + field + ") AS " + dialect.quoteIdentifier(alias);
    }
}

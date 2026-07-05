package com.hyland.metadatadashboardbuilder.querybuilder;

import com.hyland.metadatadashboardbuilder.dto.request.QueryRequest;
import com.hyland.metadatadashboardbuilder.entity.Dataset;
import com.hyland.metadatadashboardbuilder.entity.DatasetField;
import com.hyland.metadatadashboardbuilder.repository.DatasetFieldRepository;
import com.hyland.metadatadashboardbuilder.repository.DatasetRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Converts a validated query request into a logical query representation.
 *
 * <p>This service performs the transformation from frontend-facing request objects into
 * the internal logical model used by downstream query planning components.</p>
 */
@Service
@RequiredArgsConstructor
public class QueryBuilderServiceImpl implements QueryBuilderService {

    private final DatasetRepository datasetRepository;
    private final DatasetFieldRepository datasetFieldRepository;
    private final QueryValidationService queryValidationService;

    @Override
    public LogicalQuery buildLogicalQuery(QueryRequest queryRequest) {
        QueryValidationResult validation = queryValidationService.validate(queryRequest);
        if (!validation.isValid()) {
            throw new IllegalArgumentException(String.join("; ", validation.getValidationMessages()));
        }

        Dataset dataset = datasetRepository.findById(queryRequest.getDatasetId())
                .orElseThrow(() -> new IllegalArgumentException("Dataset not found for id: " + queryRequest.getDatasetId()));
        List<DatasetField> datasetFields = datasetFieldRepository.findByDatasetId(dataset.getId());

        List<LogicalField> selectedFields = new ArrayList<>();
        if (queryRequest.getRoles() != null) {
            for (Map.Entry<String, String> entry : queryRequest.getRoles().entrySet()) {
            DatasetField datasetField = findSelectedField(datasetFields, entry.getValue());

                if (datasetField != null) {
                    selectedFields.add(LogicalField.builder()
                            .roleName(entry.getKey())
                            .fieldPath(datasetField.getFieldPath())
                            .fieldName(datasetField.getFieldName())
                            .dataType(datasetField.getDataType())
                            .build());
                }
            }
        }

        List<LogicalGroupBy> groupByFields = new ArrayList<>();
        if (queryRequest.getRoles() != null) {
            for (Map.Entry<String, String> entry : queryRequest.getRoles().entrySet()) {
                DatasetField datasetField = findSelectedField(datasetFields, entry.getValue());
                if (datasetField != null && isGroupByRole(entry.getKey()) && isDimension(datasetField)) {
                    groupByFields.add(LogicalGroupBy.builder().field(datasetField.getFieldPath()).build());
                }
            }
        }

        List<LogicalAggregation> aggregations = new ArrayList<>();
        String aggregation = resolveAggregation(queryRequest);
        String aggregationField = resolveAggregationField(queryRequest, datasetFields);
        if (aggregation != null && aggregationField != null) {
            aggregations.add(LogicalAggregation.builder()
                    .function(aggregation)
                    .field(aggregationField)
                    .build());
        }

        List<LogicalFilter> filters = new ArrayList<>();
        if (queryRequest.getFilters() != null) {
            for (Map<String, Object> filter : queryRequest.getFilters()) {
                filters.add(LogicalFilter.builder()
                        .field(String.valueOf(filter.get("field")))
                        .operator(String.valueOf(filter.get("operator")))
                        .value(filter.get("value"))
                        .build());
            }
        }

        List<LogicalSort> sorting = new ArrayList<>();
        if (queryRequest.getSorting() != null) {
            sorting.add(LogicalSort.builder()
                    .field(String.valueOf(queryRequest.getSorting().get("field")))
                    .direction(String.valueOf(queryRequest.getSorting().get("direction")))
                    .build());
        }

        return LogicalQuery.builder()
                .dataset(dataset)
                .selectedFields(selectedFields)
                .groupByFields(groupByFields)
                .aggregations(aggregations)
                .filters(filters)
                .sorting(sorting)
                .chartType(queryRequest.getChartType())
                .build();
    }

    private DatasetField findSelectedField(List<DatasetField> datasetFields, String selectedField) {
        if (selectedField == null || selectedField.isBlank()) {
            return null;
        }
        for (DatasetField field : datasetFields) {
            if (selectedField.equals(field.getFieldPath()) || selectedField.equals(field.getFieldName())) {
                return field;
            }
        }
        return null;
    }

    private boolean isGroupByRole(String roleName) {
        return "X_AXIS".equalsIgnoreCase(roleName)
                || "CATEGORY".equalsIgnoreCase(roleName)
                || "ROW".equalsIgnoreCase(roleName)
                || "COLUMN".equalsIgnoreCase(roleName)
                || "SOURCE".equalsIgnoreCase(roleName)
                || "TARGET".equalsIgnoreCase(roleName)
                || "HIERARCHY".equalsIgnoreCase(roleName);
    }

    private boolean isDimension(DatasetField field) {
        return !isMeasure(field);
    }

    private boolean isMeasure(DatasetField field) {
        if (field == null || field.getDataType() == null) {
            return false;
        }
        return switch (field.getDataType().trim().toUpperCase(Locale.ROOT)) {
            case "NUMBER", "INT", "INTEGER", "FLOAT", "DOUBLE", "LONG", "DECIMAL", "BIGDECIMAL", "SHORT" -> true;
            default -> false;
        };
    }

    private String resolveAggregation(QueryRequest queryRequest) {
        if ("SCATTER".equalsIgnoreCase(queryRequest.getChartType())) {
            return null;
        }
        if (queryRequest.getAggregation() != null && !queryRequest.getAggregation().isBlank()) {
            return queryRequest.getAggregation().trim().toUpperCase(Locale.ROOT);
        }
        return "SUM";
    }

    private String resolveAggregationField(QueryRequest queryRequest, List<DatasetField> datasetFields) {
        if (queryRequest.getRoles() == null) {
            return null;
        }
        for (Map.Entry<String, String> entry : queryRequest.getRoles().entrySet()) {
            DatasetField datasetField = findSelectedField(datasetFields, entry.getValue());
            if (datasetField != null && isMeasure(datasetField) && ("VALUE".equalsIgnoreCase(entry.getKey()) || "Y_AXIS".equalsIgnoreCase(entry.getKey()))) {
                return datasetField.getFieldPath();
            }
        }
        return null;
    }
}

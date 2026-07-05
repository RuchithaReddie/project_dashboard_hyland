package com.hyland.metadatadashboardbuilder.querybuilder;

import com.hyland.metadatadashboardbuilder.chartdefinition.ChartDefinitionDTO;
import com.hyland.metadatadashboardbuilder.chartdefinition.ChartDefinitionService;
import com.hyland.metadatadashboardbuilder.chartdefinition.ChartRoleDTO;
import com.hyland.metadatadashboardbuilder.chartdefinition.ChartRoleType;
import com.hyland.metadatadashboardbuilder.chartdefinition.FieldDataType;
import com.hyland.metadatadashboardbuilder.dto.request.QueryRequest;
import com.hyland.metadatadashboardbuilder.entity.Dataset;
import com.hyland.metadatadashboardbuilder.entity.DatasetField;
import com.hyland.metadatadashboardbuilder.repository.DatasetFieldRepository;
import com.hyland.metadatadashboardbuilder.repository.DatasetRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Validates query requests before they are transformed into a logical query model.
 */
@Service
@RequiredArgsConstructor
public class QueryValidationServiceImpl implements QueryValidationService {

    private final DatasetRepository datasetRepository;
    private final DatasetFieldRepository datasetFieldRepository;
    private final ChartDefinitionService chartDefinitionService;

    @Override
    public QueryValidationResult validate(QueryRequest queryRequest) {
        List<String> messages = new ArrayList<>();
        List<String> warnings = new ArrayList<>();

        if (queryRequest == null) {
            messages.add("Query request must not be null.");
            return QueryValidationResult.builder().valid(false).validationMessages(messages).warnings(warnings).build();
        }

        if (queryRequest.getDatasetId() == null) {
            messages.add("datasetId is required.");
        }

        if (queryRequest.getChartType() == null || queryRequest.getChartType().isBlank()) {
            messages.add("chartType is required.");
        }

        if (queryRequest.getDatasetId() != null) {
            Dataset dataset = datasetRepository.findById(queryRequest.getDatasetId()).orElse(null);
            if (dataset == null) {
                messages.add("Dataset was not found for id " + queryRequest.getDatasetId());
            }
        }

        ChartDefinitionDTO chartDefinition = chartDefinitionService.getChartDefinition(queryRequest.getChartType());
        if (chartDefinition == null) {
            messages.add("Unsupported chart type: " + queryRequest.getChartType());
        }

        if (queryRequest.getRoles() != null && chartDefinition != null) {
            validateRoles(queryRequest.getRoles(), chartDefinition, messages);
        }

        if (queryRequest.getFilters() != null) {
            validateFilters(queryRequest.getFilters(), messages);
        }

        if (queryRequest.getSorting() != null) {
            validateSorting(queryRequest.getSorting(), messages);
        }

        if (chartDefinition != null) {
            validateAggregation(queryRequest, chartDefinition, messages);
        }

        if (queryRequest.getDatasetId() != null && chartDefinition != null) {
            validateDatasetFields(queryRequest, chartDefinition, messages);
        }

        return QueryValidationResult.builder()
                .valid(messages.isEmpty())
                .validationMessages(messages)
                .warnings(warnings)
                .build();
    }

    private void validateRoles(Map<String, String> roles, ChartDefinitionDTO chartDefinition, List<String> messages) {
        Set<String> roleNames = new HashSet<>();
        for (Map.Entry<String, String> entry : roles.entrySet()) {
            String roleName = entry.getKey();
            String fieldPath = entry.getValue();
            if (roleName == null || roleName.isBlank()) {
                messages.add("Role name must not be blank.");
                continue;
            }

            if (roleNames.contains(roleName)) {
                messages.add("Duplicate role selection detected for " + roleName);
                continue;
            }
            roleNames.add(roleName);

            ChartRoleDTO roleDefinition = findRoleDefinition(chartDefinition, roleName);
            if (roleDefinition == null) {
                messages.add("Role " + roleName + " is not supported by chart type " + chartDefinition.getChartType());
                continue;
            }

            if (fieldPath == null || fieldPath.isBlank()) {
                messages.add("Role " + roleName + " must reference a field path.");
            }
        }
    }

    private void validateFilters(List<Map<String, Object>> filters, List<String> messages) {
        if (filters == null) {
            return;
        }
        for (Map<String, Object> filter : filters) {
            if (filter == null) {
                continue;
            }
            Object field = filter.get("field");
            Object operator = filter.get("operator");
            if (field == null || field.toString().isBlank()) {
                messages.add("Each filter must include a field.");
            }
            if (operator == null || operator.toString().isBlank()) {
                messages.add("Each filter must include an operator.");
            }
        }
    }

    private void validateSorting(Map<String, Object> sorting, List<String> messages) {
        if (sorting == null) {
            return;
        }
        Object field = sorting.get("field");
        Object direction = sorting.get("direction");
        if (field == null || field.toString().isBlank()) {
            messages.add("Sorting requires a field.");
        }
        if (direction == null || direction.toString().isBlank()) {
            messages.add("Sorting requires a direction.");
        }
    }

    private void validateAggregation(QueryRequest queryRequest, ChartDefinitionDTO chartDefinition, List<String> messages) {
        String aggregation = queryRequest.getAggregation();
        if (aggregation == null || aggregation.isBlank()) {
            return;
        }

        String normalizedAggregation = aggregation.trim().toUpperCase(Locale.ROOT);
        boolean supported = chartDefinition.getSupportedAggregations() != null
                && chartDefinition.getSupportedAggregations().stream()
                .anyMatch(supportedAggregation -> supportedAggregation.name().equals(normalizedAggregation));
        if (!supported) {
            messages.add("Aggregation " + aggregation + " is not supported for chart type " + chartDefinition.getChartType());
        }
    }

    private void validateDatasetFields(QueryRequest queryRequest, ChartDefinitionDTO chartDefinition, List<String> messages) {
        List<DatasetField> datasetFields = datasetFieldRepository.findByDatasetId(queryRequest.getDatasetId());
        Map<String, DatasetField> availableFields = new LinkedHashMap<>();
        for (DatasetField field : datasetFields) {
            if (field.getFieldPath() != null) {
                availableFields.put(field.getFieldPath(), field);
            }
            if (field.getFieldName() != null) {
                availableFields.putIfAbsent(field.getFieldName(), field);
            }
        }

        if (queryRequest.getRoles() != null) {
            for (Map.Entry<String, String> entry : queryRequest.getRoles().entrySet()) {
                String roleName = entry.getKey();
                String fieldPath = entry.getValue();
                DatasetField field = availableFields.get(fieldPath);
                if (fieldPath != null && !fieldPath.isBlank() && field == null) {
                    messages.add("Selected field does not exist in dataset metadata: " + fieldPath);
                    continue;
                }

                ChartRoleDTO roleDefinition = findRoleDefinition(chartDefinition, roleName);
                if (field != null && roleDefinition != null && !isRoleCompatible(roleDefinition, field)) {
                    messages.add("Field " + field.getFieldPath() + " (" + resolveFieldRole(field.getDataType()) + ") is not compatible with role " + roleName + ".");
                }
            }
        }
    }

    private boolean isRoleCompatible(ChartRoleDTO roleDefinition, DatasetField field) {
        if (roleDefinition.getAcceptedDataTypes() == null || roleDefinition.getAcceptedDataTypes().isEmpty()) {
            return true;
        }
        return roleDefinition.getAcceptedDataTypes().contains(resolveDataType(field.getDataType()));
    }

    private String resolveFieldRole(String dataType) {
        return resolveDataType(dataType) == FieldDataType.NUMBER ? "measure" : "dimension";
    }

    private FieldDataType resolveDataType(String dataType) {
        if (dataType == null || dataType.isBlank()) {
            return FieldDataType.UNKNOWN;
        }
        return switch (dataType.trim().toUpperCase(Locale.ROOT)) {
            case "NUMBER", "INT", "INTEGER", "FLOAT", "DOUBLE", "LONG", "DECIMAL", "BIGDECIMAL", "SHORT" -> FieldDataType.NUMBER;
            case "STRING", "TEXT", "CHAR", "VARCHAR" -> FieldDataType.STRING;
            case "BOOL", "BOOLEAN" -> FieldDataType.BOOLEAN;
            case "DATE", "DATETIME", "TIMESTAMP", "TIME" -> FieldDataType.DATE;
            case "OBJECT" -> FieldDataType.OBJECT;
            case "ARRAY" -> FieldDataType.ARRAY;
            case "NULL" -> FieldDataType.NULL;
            default -> FieldDataType.UNKNOWN;
        };
    }

    private ChartRoleDTO findRoleDefinition(ChartDefinitionDTO chartDefinition, String roleName) {
        if (chartDefinition == null || roleName == null || roleName.isBlank()) {
            return null;
        }
        String normalizedRole = roleName.trim().toUpperCase(Locale.ROOT);
        if (chartDefinition.getRequiredRoles() != null) {
            for (ChartRoleDTO role : chartDefinition.getRequiredRoles()) {
                if (role != null && normalizedRole.equals(role.getRoleName().trim().toUpperCase(Locale.ROOT))) {
                    return role;
                }
            }
        }
        if (chartDefinition.getOptionalRoles() != null) {
            for (ChartRoleDTO role : chartDefinition.getOptionalRoles()) {
                if (role != null && normalizedRole.equals(role.getRoleName().trim().toUpperCase(Locale.ROOT))) {
                    return role;
                }
            }
        }
        return null;
    }
}

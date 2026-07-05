package com.hyland.metadatadashboardbuilder.compatibility;

import com.hyland.metadatadashboardbuilder.chartdefinition.ChartDefinitionDTO;
import com.hyland.metadatadashboardbuilder.chartdefinition.ChartRoleDTO;
import com.hyland.metadatadashboardbuilder.chartdefinition.ChartRoleType;
import com.hyland.metadatadashboardbuilder.chartdefinition.FieldDataType;
import com.hyland.metadatadashboardbuilder.entity.DatasetField;
import com.hyland.metadatadashboardbuilder.schema.FieldMetadata;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Shared validation helpers for chart-role compatibility decisions.
 */
@Component
public class CompatibilityValidator {

    public List<String> validateChartRequirements(ChartDefinitionDTO chartDefinition) {
        List<String> messages = new ArrayList<>();
        if (chartDefinition == null) {
            messages.add("Chart definition is not available.");
            return messages;
        }
        if (chartDefinition.getRequiredRoles() == null || chartDefinition.getRequiredRoles().isEmpty()) {
            messages.add("Chart definition does not declare any required roles.");
        }
        return messages;
    }

    public List<String> validateRole(ChartRoleDTO role, String selectedFieldPath) {
        List<String> messages = new ArrayList<>();
        if (role == null) {
            messages.add("Role definition is missing.");
            return messages;
        }
        if (selectedFieldPath == null || selectedFieldPath.isBlank()) {
            messages.add("Selected field is empty for role " + role.getRoleName());
        }
        return messages;
    }

    public List<String> validateDatatype(String dataType, ChartRoleDTO role) {
        List<String> messages = new ArrayList<>();
        if (role == null || role.getAcceptedDataTypes() == null || role.getAcceptedDataTypes().isEmpty()) {
            return messages;
        }
        FieldDataType expected = resolveDataType(dataType);
        boolean matches = role.getAcceptedDataTypes().contains(expected);
        if (!matches) {
            messages.add("Field datatype " + dataType + " is not compatible with role " + role.getRoleName());
        }
        return messages;
    }

    public List<String> validateSelection(ChartRoleDTO role, int selectedCount) {
        List<String> messages = new ArrayList<>();
        if (role == null) {
            return messages;
        }
        if (selectedCount < role.getMinimumSelections()) {
            messages.add(role.getRoleName() + " requires at least " + role.getMinimumSelections() + " selection(s).");
        }
        if (selectedCount > role.getMaximumSelections()) {
            messages.add(role.getRoleName() + " allows at most " + role.getMaximumSelections() + " selection(s).");
        }
        return messages;
    }

    public boolean isRoleSupported(ChartRoleDTO role, String dataType) {
        if (role == null) {
            return false;
        }
        FieldDataType resolved = resolveDataType(dataType);
        return role.getAcceptedDataTypes().contains(resolved);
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

    public List<CompatibleFieldDTO> filterCompatibleFields(
            List<FieldMetadata> metadataFields,
            ChartRoleDTO role,
            Set<String> alreadySelectedPaths) {

        if (metadataFields == null || metadataFields.isEmpty() || role == null) {
            return Collections.emptyList();
        }

        return metadataFields.stream()
                .filter(field -> !alreadySelectedPaths.contains(field.getFieldPath()))
                .filter(field -> isRoleSupported(role, field.getDataType()))
                .map(field -> CompatibleFieldDTO.builder()
                        .fieldName(field.getFieldName())
                        .fieldPath(field.getFieldPath())
                        .dataType(field.getDataType())
                        .role(resolveFieldRole(field.getDataType()))
                        .aggregation(isMeasure(field.getDataType()) ? "sum" : null)
                        .isArray(field.isArray())
                        .isObject(field.isObject())
                        .parentPath(field.getParentPath())
                        .build())
                .collect(Collectors.toList());
    }

    public List<CompatibleFieldDTO> filterCompatibleFieldsFromEntities(
            List<DatasetField> datasetFields,
            ChartRoleDTO role,
            Set<String> alreadySelectedPaths) {

        if (datasetFields == null || datasetFields.isEmpty() || role == null) {
            return Collections.emptyList();
        }

        return datasetFields.stream()
                .filter(field -> !alreadySelectedPaths.contains(field.getFieldPath()))
                .filter(field -> isRoleSupported(role, field.getDataType()))
                .map(field -> CompatibleFieldDTO.builder()
                        .fieldName(field.getFieldName())
                        .fieldPath(field.getFieldPath())
                        .dataType(field.getDataType())
                        .role(resolveFieldRole(field.getDataType()))
                        .aggregation(isMeasure(field.getDataType()) ? "sum" : null)
                        .isArray(Boolean.TRUE.equals(field.getIsArray()))
                        .isObject(Boolean.TRUE.equals(field.getIsObject()))
                        .parentPath(field.getParentPath())
                        .build())
                .collect(Collectors.toList());
    }

    private String resolveFieldRole(String dataType) {
        return isMeasure(dataType) ? "measure" : "dimension";
    }

    private boolean isMeasure(String dataType) {
        return resolveDataType(dataType) == FieldDataType.NUMBER;
    }
}

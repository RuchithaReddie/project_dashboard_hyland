package com.hyland.metadatadashboardbuilder.schema;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Objects;

/**
 * Recursive schema discovery engine for arbitrary JSON documents.
 *
 * <p>The algorithm walks the JSON tree from the root, inspecting each node and
 * building field metadata for every encountered property. Arrays are treated as
 * collection containers and their element shape is explored recursively so nested
 * structures are discovered without hardcoding any schema assumptions.</p>
 */
@Service
@RequiredArgsConstructor
public class SchemaDiscoveryServiceImpl implements SchemaDiscoveryService {

    private final ObjectMapper objectMapper;

    @Override
    public SchemaDiscoveryResult discover(String jsonContent) {
        if (jsonContent == null || jsonContent.isBlank()) {
            throw new IllegalArgumentException("JSON content must not be empty.");
        }

        JsonNode rootNode;
        try {
            rootNode = objectMapper.readTree(jsonContent);
        } catch (JsonProcessingException ex) {
            throw new IllegalArgumentException("Invalid JSON content provided for schema discovery.", ex);
        }

        String datasetName = inferDatasetName(rootNode);
        String rootCollection = inferRootCollection(rootNode);
        List<FieldMetadata> fields = new ArrayList<>();

        traverseNode(rootNode, null, null, 0, fields);

        return SchemaDiscoveryResult.builder()
                .datasetName(datasetName)
                .rootCollection(rootCollection)
                .fieldMetadata(fields)
                .build();
    }

    /**
     * Recursively traverses the JSON structure and records metadata for each field.
     *
     * @param node the current JSON node being analyzed
     * @param parentPath the parent field path in dot notation
     * @param currentPath the current field path in dot notation
     * @param depthLevel the depth of the current node in the tree
     * @param fields a mutable list where discovered metadata is accumulated
     */
    private void traverseNode(JsonNode node, String parentPath, String currentPath, int depthLevel, List<FieldMetadata> fields) {
        if (node == null || node.isMissingNode()) {
            return;
        }

        if (node.isObject()) {
            Iterator<String> fieldNames = node.fieldNames();
            while (fieldNames.hasNext()) {
                String fieldName = fieldNames.next();
                JsonNode childNode = node.get(fieldName);
                String childPath = buildPath(currentPath, fieldName);
                String childParentPath = currentPath;

                fields.add(FieldMetadata.builder()
                        .fieldName(fieldName)
                        .fieldPath(childPath)
                        .dataType(inferDataType(childNode))
                        .isArray(childNode.isArray())
                        .isObject(childNode.isObject())
                        .parentPath(childParentPath)
                        .nullable(true)
                        .depthLevel(depthLevel + 1)
                        .build());

                traverseNode(childNode, childPath, childPath, depthLevel + 1, fields);
            }
            return;
        }

        if (node.isArray()) {
            for (JsonNode element : node) {
                String elementPath = currentPath != null ? currentPath + "[]" : "[]";
                fields.add(FieldMetadata.builder()
                        .fieldName(Objects.requireNonNullElse(currentPath, "root"))
                        .fieldPath(elementPath)
                        .dataType(inferDataType(element))
                        .isArray(true)
                        .isObject(element.isObject())
                        .parentPath(parentPath)
                        .nullable(true)
                        .depthLevel(depthLevel + 1)
                        .build());
                traverseNode(element, currentPath, elementPath, depthLevel + 1, fields);
            }
            return;
        }

        if (node.isValueNode()) {
            fields.add(FieldMetadata.builder()
                    .fieldName(Objects.requireNonNullElse(currentPath, "root"))
                    .fieldPath(Objects.requireNonNullElse(currentPath, "root"))
                    .dataType(inferDataType(node))
                    .isArray(false)
                    .isObject(false)
                    .parentPath(parentPath)
                    .nullable(true)
                    .depthLevel(depthLevel)
                    .build());
        }
    }

    private String buildPath(String parentPath, String fieldName) {
        if (parentPath == null || parentPath.isBlank()) {
            return fieldName;
        }
        return parentPath + "." + fieldName;
    }

    private String inferDataType(JsonNode node) {
        if (node == null || node.isNull() || node.isMissingNode()) {
            return "NULL";
        }
        if (node.isObject()) {
            return "OBJECT";
        }
        if (node.isArray()) {
            return "ARRAY";
        }
        if (node.isBoolean()) {
            return "BOOLEAN";
        }
        if (node.isIntegralNumber() || node.isFloatingPointNumber()) {
            return "NUMBER";
        }
        if (node.isTextual()) {
            String text = node.asText();
            if (looksLikeDate(text)) {
                return "DATE";
            }
            return "STRING";
        }
        return "UNKNOWN";
    }

    private boolean looksLikeDate(String value) {
        if (value == null || value.isBlank()) {
            return false;
        }
        String trimmed = value.trim();
        return trimmed.matches("\\d{4}-\\d{2}-\\d{2}.*")
                || trimmed.matches("\\d{4}/\\d{2}/\\d{2}.*")
                || trimmed.matches("\\d{2}-\\d{2}-\\d{4}.*");
    }

    private String inferRootCollection(JsonNode rootNode) {
        if (rootNode == null || rootNode.isMissingNode()) {
            return "UNKNOWN";
        }
        if (rootNode.isArray()) {
            return "ARRAY";
        }
        if (rootNode.isObject()) {
            return "OBJECT";
        }
        return "VALUE";
    }

    private String inferDatasetName(JsonNode rootNode) {
        if (rootNode == null || rootNode.isMissingNode() || !rootNode.isObject()) {
            return null;
        }

        JsonNode nameNode = rootNode.get("name");
        if (nameNode != null && nameNode.isTextual()) {
            return nameNode.asText();
        }

        JsonNode datasetNameNode = rootNode.get("datasetName");
        if (datasetNameNode != null && datasetNameNode.isTextual()) {
            return datasetNameNode.asText();
        }

        return null;
    }
}

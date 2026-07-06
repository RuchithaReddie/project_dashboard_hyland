package com.hyland.metadatadashboardbuilder.controller;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hyland.metadatadashboardbuilder.dataset.DatasetDetailsDTO;
import com.hyland.metadatadashboardbuilder.dataset.DatasetService;
import com.hyland.metadatadashboardbuilder.dataset.DatasetStatisticsDTO;
import com.hyland.metadatadashboardbuilder.dataset.DatasetSummaryDTO;
import com.hyland.metadatadashboardbuilder.dto.common.ApiResponse;
import com.hyland.metadatadashboardbuilder.dto.response.DatasetComparisonResponse;
import com.hyland.metadatadashboardbuilder.dto.response.DatasetFieldResponse;
import com.hyland.metadatadashboardbuilder.entity.Dataset;
import com.hyland.metadatadashboardbuilder.entity.DatasetField;
import com.hyland.metadatadashboardbuilder.repository.DatasetFieldRepository;
import com.hyland.metadatadashboardbuilder.repository.DatasetRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@RestController
@RequestMapping("/api/datasets")
@RequiredArgsConstructor
public class DatasetController {

    private final DatasetService datasetService;
        private final DatasetRepository datasetRepository;
    private final DatasetFieldRepository datasetFieldRepository;
        private final ObjectMapper objectMapper;

    @GetMapping
    public ResponseEntity<ApiResponse<Page<DatasetSummaryDTO>>> listDatasets(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {

        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "uploadedAt"));
        Page<DatasetSummaryDTO> datasets = datasetService.listDatasets(pageable);

        return ResponseEntity.ok(ApiResponse.<Page<DatasetSummaryDTO>>builder()
                .success(true)
                .message("Datasets retrieved successfully")
                .data(datasets)
                .timestamp(LocalDateTime.now())
                .build());
    }

    @GetMapping("/{datasetId}")
    public ResponseEntity<ApiResponse<DatasetDetailsDTO>> getDatasetDetails(@PathVariable Long datasetId) {
        DatasetDetailsDTO details = datasetService.getDatasetDetails(datasetId);

        return ResponseEntity.ok(ApiResponse.<DatasetDetailsDTO>builder()
                .success(true)
                .message("Dataset details retrieved successfully")
                .data(details)
                .timestamp(LocalDateTime.now())
                .build());
    }

    @GetMapping("/{datasetId}/fields")
    public ResponseEntity<ApiResponse<List<DatasetFieldResponse>>> getDatasetFields(@PathVariable Long datasetId) {
        List<DatasetFieldResponse> fields = datasetFieldRepository.findByDatasetIdOrderByFieldName(datasetId)
                .stream()
                .map(this::toFieldResponse)
                .toList();

        return ResponseEntity.ok(ApiResponse.<List<DatasetFieldResponse>>builder()
                .success(true)
                .message("Dataset fields retrieved successfully")
                .data(fields)
                .timestamp(LocalDateTime.now())
                .build());
    }

    @GetMapping("/{datasetId}/statistics")
    public ResponseEntity<ApiResponse<DatasetStatisticsDTO>> getDatasetStatistics(@PathVariable Long datasetId) {
        DatasetStatisticsDTO statistics = datasetService.calculateStatistics(datasetId);

        return ResponseEntity.ok(ApiResponse.<DatasetStatisticsDTO>builder()
                .success(true)
                .message("Dataset statistics retrieved successfully")
                .data(statistics)
                .timestamp(LocalDateTime.now())
                .build());
    }

    @GetMapping("/{datasetId}/comparison")
    public ResponseEntity<ApiResponse<DatasetComparisonResponse>> compareWithPreviousUpload(@PathVariable Long datasetId) {
        Dataset current = datasetRepository.findById(datasetId)
                .orElseThrow(() -> new IllegalArgumentException("Dataset not found for id " + datasetId));

        Dataset previous = datasetRepository
                .findByOriginalFileNameAndUploadedByOrderByUploadedAtDesc(current.getOriginalFileName(), current.getUploadedBy())
                .stream()
                .filter(dataset -> !dataset.getId().equals(current.getId()))
                .filter(dataset -> !dataset.getUploadedAt().isAfter(current.getUploadedAt()))
                .findFirst()
                .orElse(null);

        DatasetComparisonResponse response = previous == null
                ? comparisonWithoutPrevious(current)
                : comparisonWithPrevious(current, previous);

        return ResponseEntity.ok(ApiResponse.<DatasetComparisonResponse>builder()
                .success(true)
                .message("Dataset comparison retrieved successfully")
                .data(response)
                .timestamp(LocalDateTime.now())
                .build());
    }

    @GetMapping("/{datasetId}/rows")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getDatasetRows(@PathVariable Long datasetId) {
        Dataset dataset = datasetRepository.findById(datasetId)
                .orElseThrow(() -> new IllegalArgumentException("Dataset not found for id " + datasetId));
        List<Map<String, Object>> rows = parseRows(dataset.getRawJsonContent());

        return ResponseEntity.ok(ApiResponse.<List<Map<String, Object>>>builder()
                .success(true)
                .message("Dataset rows retrieved successfully")
                .data(rows)
                .timestamp(LocalDateTime.now())
                .build());
    }

        private DatasetComparisonResponse comparisonWithoutPrevious(Dataset current) {
                long currentFields = datasetFieldRepository.findByDatasetId(current.getId()).size();
                return DatasetComparisonResponse.builder()
                                .currentDatasetId(current.getId())
                                .originalFileName(current.getOriginalFileName())
                                .uploadedBy(current.getUploadedBy())
                                .currentUploadedAt(current.getUploadedAt())
                                .currentRecords(valueOrZero(current.getRecordCount()))
                                .currentFields(currentFields)
                                .currentSize(valueOrZero(current.getDatasetSize()))
                                .comparisonAvailable(false)
                                .build();
        }

        private DatasetComparisonResponse comparisonWithPrevious(Dataset current, Dataset previous) {
                long currentRecords = valueOrZero(current.getRecordCount());
                long previousRecords = valueOrZero(previous.getRecordCount());
                long currentFields = datasetFieldRepository.findByDatasetId(current.getId()).size();
                long previousFields = datasetFieldRepository.findByDatasetId(previous.getId()).size();
                long currentSize = valueOrZero(current.getDatasetSize());
                long previousSize = valueOrZero(previous.getDatasetSize());

                return DatasetComparisonResponse.builder()
                                .currentDatasetId(current.getId())
                                .previousDatasetId(previous.getId())
                                .originalFileName(current.getOriginalFileName())
                                .uploadedBy(current.getUploadedBy())
                                .currentUploadedAt(current.getUploadedAt())
                                .previousUploadedAt(previous.getUploadedAt())
                                .currentRecords(currentRecords)
                                .previousRecords(previousRecords)
                                .recordDelta(currentRecords - previousRecords)
                                .currentFields(currentFields)
                                .previousFields(previousFields)
                                .fieldDelta(currentFields - previousFields)
                                .currentSize(currentSize)
                                .previousSize(previousSize)
                                .sizeDelta(currentSize - previousSize)
                                .comparisonAvailable(true)
                                .build();
        }

        private long valueOrZero(Long value) {
                return value == null ? 0L : value;
        }

    private DatasetFieldResponse toFieldResponse(DatasetField field) {
        return DatasetFieldResponse.builder()
                .id(field.getId())
                .fieldName(field.getFieldName())
                .fieldPath(field.getFieldPath())
                .dataType(field.getDataType())
                                .role(resolveFieldRole(field.getDataType()))
                                .aggregation(isMeasure(field.getDataType()) ? "sum" : null)
                .isArray(field.getIsArray())
                .isObject(field.getIsObject())
                .isNullable(field.getIsNullable())
                .build();
    }

        private String resolveFieldRole(String dataType) {
                return isMeasure(dataType) ? "measure" : "dimension";
        }

        private boolean isMeasure(String dataType) {
                if (dataType == null) {
                        return false;
                }
                return switch (dataType.trim().toUpperCase(Locale.ROOT)) {
                        case "NUMBER", "INT", "INTEGER", "FLOAT", "DOUBLE", "LONG", "DECIMAL", "BIGDECIMAL", "SHORT" -> true;
                        default -> false;
                };
        }

        private List<Map<String, Object>> parseRows(String rawJsonContent) {
                if (rawJsonContent == null || rawJsonContent.isBlank()) {
                        return Collections.emptyList();
                }

                try {
                        JsonNode rootNode = objectMapper.readTree(rawJsonContent);
                        if (rootNode.isArray()) {
                                return rowsFromArray(rootNode, "");
                        }
                        if (rootNode.isObject()) {
                                List<Map<String, Object>> rows = new ArrayList<>();
                                collectArrayRows(rootNode, "", rows);
                                if (!rows.isEmpty()) {
                                        return rows;
                                }
                                rows.add(objectMapper.convertValue(rootNode, new TypeReference<>() {}));
                                return rows;
                        }
                        return Collections.emptyList();
                } catch (JsonProcessingException ex) {
                        return Collections.emptyList();
                }
        }

        private void collectArrayRows(JsonNode node, String path, List<Map<String, Object>> rows) {
                if (node == null || node.isMissingNode() || node.isNull()) {
                        return;
                }

                if (node.isArray()) {
                        rows.addAll(rowsFromArray(node, path));
                        for (JsonNode item : node) {
                                collectArrayRows(item, path, rows);
                        }
                        return;
                }

                if (node.isObject()) {
                        var fields = node.fields();
                        while (fields.hasNext()) {
                                var entry = fields.next();
                                String childPath = path.isBlank() ? entry.getKey() : path + "." + entry.getKey();
                                collectArrayRows(entry.getValue(), childPath, rows);
                        }
                }
        }

        private List<Map<String, Object>> rowsFromArray(JsonNode arrayNode, String path) {
                List<Map<String, Object>> rows = new ArrayList<>();
                for (JsonNode item : arrayNode) {
                        if (item.isObject()) {
                                rows.add(objectMapper.convertValue(item, new TypeReference<>() {}));
                        } else if (!item.isArray()) {
                                Map<String, Object> row = new LinkedHashMap<>();
                                row.put(lastPathSegment(path), objectMapper.convertValue(item, Object.class));
                                rows.add(row);
                        }
                }
                return rows;
        }

        private String lastPathSegment(String path) {
                if (path == null || path.isBlank()) {
                        return "value";
                }
                int dotIndex = path.lastIndexOf('.');
                return dotIndex >= 0 ? path.substring(dotIndex + 1) : path;
        }
}
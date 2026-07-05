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
import com.hyland.metadatadashboardbuilder.dto.response.AuditSectionItemResponse;
import com.hyland.metadatadashboardbuilder.dto.response.AuditSectionsResponse;
import com.hyland.metadatadashboardbuilder.dto.response.DatasetComparisonResponse;
import com.hyland.metadatadashboardbuilder.dto.response.DatasetFieldResponse;
import com.hyland.metadatadashboardbuilder.dto.response.FindingResponse;
import com.hyland.metadatadashboardbuilder.entity.AuditSectionItem;
import com.hyland.metadatadashboardbuilder.entity.Dataset;
import com.hyland.metadatadashboardbuilder.entity.DatasetField;
import com.hyland.metadatadashboardbuilder.entity.Finding;
import com.hyland.metadatadashboardbuilder.repository.AuditSectionItemRepository;
import com.hyland.metadatadashboardbuilder.repository.DatasetFieldRepository;
import com.hyland.metadatadashboardbuilder.repository.DatasetRepository;
import com.hyland.metadatadashboardbuilder.repository.FindingRepository;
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
        private final FindingRepository findingRepository;
        private final AuditSectionItemRepository auditSectionItemRepository;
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
        if (rows.isEmpty()) {
                rows = fallbackRows(datasetId);
        }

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

    @GetMapping("/{datasetId}/findings")
    public ResponseEntity<ApiResponse<List<FindingResponse>>> getDatasetFindings(@PathVariable Long datasetId) {
        List<FindingResponse> findings = findingRepository.findByDatasetIdOrderById(datasetId)
                .stream()
                .map(this::toFindingResponse)
                .toList();

        return ResponseEntity.ok(ApiResponse.<List<FindingResponse>>builder()
                .success(true)
                .message("Dataset findings retrieved successfully")
                .data(findings)
                .timestamp(LocalDateTime.now())
                .build());
    }

    @GetMapping("/{datasetId}/audit-sections")
    public ResponseEntity<ApiResponse<AuditSectionsResponse>> getAuditSections(@PathVariable Long datasetId) {
        List<AuditSectionItemResponse> items = auditSectionItemRepository.findByDatasetIdOrderById(datasetId)
                .stream()
                .map(this::toAuditSectionItemResponse)
                .toList();

        AuditSectionsResponse response = AuditSectionsResponse.builder()
                .costMetrics(filterSection(items, "COST"))
                .evidenceDetails(filterSection(items, "EVIDENCE"))
                .passedChecks(filterSection(items, "PASS"))
                .inapplicableChecks(filterSection(items, "INAPPLICABLE"))
                .build();

        return ResponseEntity.ok(ApiResponse.<AuditSectionsResponse>builder()
                .success(true)
                .message("Dataset audit sections retrieved successfully")
                .data(response)
                .timestamp(LocalDateTime.now())
                .build());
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

        private FindingResponse toFindingResponse(Finding finding) {
                return FindingResponse.builder()
                                .id(finding.getId())
                                .severity(finding.getSeverity())
                                .wcagSuccessCriterion(finding.getWcagSuccessCriterion())
                                .ruleId(finding.getRuleId())
                                .pageUrl(finding.getPageUrl())
                                .selector(finding.getSelector())
                                .description(finding.getDescription())
                                .impact(finding.getImpact())
                                .requiresHumanReview(finding.getRequiresHumanReview())
                                .tags(finding.getTags())
                                .build();
        }

        private AuditSectionItemResponse toAuditSectionItemResponse(AuditSectionItem item) {
                return AuditSectionItemResponse.builder()
                                .id(item.getId())
                                .sectionType(item.getSectionType())
                                .itemId(item.getItemId())
                                .metricName(item.getMetricName())
                                .metricValue(item.getMetricValue())
                                .metricUnit(item.getMetricUnit())
                                .ruleId(item.getRuleId())
                                .status(item.getStatus())
                                .pageUrl(item.getPageUrl())
                                .selector(item.getSelector())
                                .description(item.getDescription())
                                .evidence(item.getEvidence())
                                .impact(item.getImpact())
                                .tags(item.getTags())
                                .build();
        }

        private List<AuditSectionItemResponse> filterSection(List<AuditSectionItemResponse> items, String sectionType) {
                return items.stream()
                                .filter(item -> sectionType.equals(normalizeSectionType(item.getSectionType())))
                                .toList();
        }

        private String normalizeSectionType(String sectionType) {
                return sectionType == null ? "" : sectionType.toUpperCase(Locale.ROOT);
        }

        private List<Map<String, Object>> parseRows(String rawJsonContent) {
                if (rawJsonContent == null || rawJsonContent.isBlank()) {
                        return Collections.emptyList();
                }

                try {
                        JsonNode rootNode = objectMapper.readTree(rawJsonContent);
                        if (rootNode.isArray()) {
                                return objectMapper.convertValue(rootNode, new TypeReference<>() {});
                        }
                        if (rootNode.isObject()) {
                                for (String key : List.of("rows", "data", "items", "records")) {
                                        JsonNode child = rootNode.get(key);
                                        if (child != null && child.isArray()) {
                                                return objectMapper.convertValue(child, new TypeReference<>() {});
                                        }
                                }
                                List<Map<String, Object>> rows = new ArrayList<>();
                                rows.add(objectMapper.convertValue(rootNode, new TypeReference<>() {}));
                                return rows;
                        }
                        return Collections.emptyList();
                } catch (JsonProcessingException ex) {
                        return Collections.emptyList();
                }
        }

        private List<Map<String, Object>> fallbackRows(Long datasetId) {
                List<Map<String, Object>> rows = new ArrayList<>();

                for (Finding finding : findingRepository.findByDatasetIdOrderById(datasetId)) {
                        rows.add(rowWithArray("findings", findingRow(finding)));
                }

                for (AuditSectionItem item : auditSectionItemRepository.findByDatasetIdOrderById(datasetId)) {
                        String sectionType = normalizeSectionType(item.getSectionType());
                        if ("COST".equals(sectionType)) {
                                rows.add(costRow(item));
                        } else if ("EVIDENCE".equals(sectionType)) {
                                rows.add(rowWithArray("evidence", auditRow(item)));
                        } else if ("PASS".equals(sectionType)) {
                                rows.add(rowWithArray("passes", auditRow(item)));
                        } else if ("INAPPLICABLE".equals(sectionType)) {
                                rows.add(rowWithArray("inapplicable", auditRow(item)));
                        }
                }

                return rows;
        }

        private Map<String, Object> rowWithArray(String fieldName, Map<String, Object> value) {
                Map<String, Object> row = new LinkedHashMap<>();
                row.put(fieldName, List.of(value));
                return row;
        }

        private Map<String, Object> costRow(AuditSectionItem item) {
                Map<String, Object> entry = auditRow(item);
                if (item.getMetricName() != null && !item.getMetricName().isBlank()) {
                        entry.put(item.getMetricName(), parseMetricValue(item.getMetricValue()));
                }

                Map<String, Object> cost = new LinkedHashMap<>();
                cost.put("entries", List.of(entry));

                Map<String, Object> row = new LinkedHashMap<>();
                row.put("cost", cost);
                return row;
        }

        private Map<String, Object> findingRow(Finding finding) {
                Map<String, Object> row = new LinkedHashMap<>();
                row.put("id", finding.getId());
                row.put("severity", finding.getSeverity());
                row.put("impact", finding.getImpact());
                row.put("wcagSuccessCriterion", finding.getWcagSuccessCriterion());
                row.put("ruleId", finding.getRuleId());
                row.put("pageUrl", finding.getPageUrl());
                row.put("selector", finding.getSelector());
                row.put("description", finding.getDescription());
                row.put("requiresHumanReview", finding.getRequiresHumanReview());
                row.put("tags", finding.getTags());
                return row;
        }

        private Map<String, Object> auditRow(AuditSectionItem item) {
                Map<String, Object> row = new LinkedHashMap<>();
                row.put("id", item.getId());
                row.put("sectionType", item.getSectionType());
                row.put("itemId", item.getItemId());
                row.put("metricName", item.getMetricName());
                row.put("metricValue", parseMetricValue(item.getMetricValue()));
                row.put("metricUnit", item.getMetricUnit());
                row.put("ruleId", item.getRuleId());
                row.put("status", item.getStatus());
                row.put("pageUrl", item.getPageUrl());
                row.put("selector", item.getSelector());
                row.put("description", item.getDescription());
                row.put("evidence", item.getEvidence());
                row.put("impact", item.getImpact());
                row.put("tags", item.getTags());
                return row;
        }

        private Object parseMetricValue(String metricValue) {
                if (metricValue == null || metricValue.isBlank()) {
                        return metricValue;
                }
                try {
                        return Double.parseDouble(metricValue);
                } catch (NumberFormatException ex) {
                        return metricValue;
                }
        }
}
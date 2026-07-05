package com.hyland.metadatadashboardbuilder.service.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hyland.metadatadashboardbuilder.dto.response.UploadDatasetResponse;
import com.hyland.metadatadashboardbuilder.entity.AuditSectionItem;
import com.hyland.metadatadashboardbuilder.entity.Dataset;
import com.hyland.metadatadashboardbuilder.entity.Finding;
import com.hyland.metadatadashboardbuilder.exception.InvalidFileException;
import com.hyland.metadatadashboardbuilder.exception.InvalidJsonException;
import com.hyland.metadatadashboardbuilder.metadataengine.MetadataService;
import com.hyland.metadatadashboardbuilder.repository.AuditSectionItemRepository;
import com.hyland.metadatadashboardbuilder.repository.DatasetRepository;
import com.hyland.metadatadashboardbuilder.repository.FindingRepository;
import com.hyland.metadatadashboardbuilder.schema.SchemaDiscoveryResult;
import com.hyland.metadatadashboardbuilder.schema.SchemaDiscoveryService;
import com.hyland.metadatadashboardbuilder.service.UploadService;
import com.hyland.metadatadashboardbuilder.util.UploadStatus;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.StringJoiner;

/**
 * Implementation of the upload service responsible for storing uploaded JSON datasets.
 */
@Service
@RequiredArgsConstructor
public class UploadServiceImpl implements UploadService {

    private static final int MAX_METRIC_VALUE_LENGTH = 10000;

    private final DatasetRepository datasetRepository;
    private final ObjectMapper objectMapper;
    private final SchemaDiscoveryService schemaDiscoveryService;
    private final MetadataService metadataService;
    private final FindingRepository findingRepository;
    private final AuditSectionItemRepository auditSectionItemRepository;

    @Override
    @Transactional
    public UploadDatasetResponse uploadDataset(MultipartFile file, String uploadedBy) {
        validateFile(file);
        validateUploadedBy(uploadedBy);

        byte[] fileBytes;
        String jsonContent;
        try {
            fileBytes = file.getBytes();
            jsonContent = stripUtf8Bom(new String(fileBytes, StandardCharsets.UTF_8));
        } catch (IOException ex) {
            throw new InvalidFileException("Unable to read uploaded file content.", ex);
        }

        if (jsonContent.isBlank()) {
            throw new InvalidFileException("Uploaded file is empty.");
        }

        JsonNode rootNode = parseJson(jsonContent);

        Dataset dataset = new Dataset();
        dataset.setName(extractDatasetName(file.getOriginalFilename()));
        dataset.setOriginalFileName(file.getOriginalFilename());
        dataset.setSchemaHash(generateSha256(jsonContent));
        dataset.setUploadedAt(LocalDateTime.now());
        dataset.setUploadedBy(uploadedBy);
        dataset.setStatus(UploadStatus.UPLOADED.name());
        dataset.setRecordCount(countRecords(rootNode));
        dataset.setDatasetSize((long) fileBytes.length);
        dataset.setRawJsonContent(jsonContent);

        try {
            datasetRepository.save(dataset);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to persist uploaded dataset.", ex);
        }

        SchemaDiscoveryResult schemaDiscoveryResult = schemaDiscoveryService.discover(jsonContent);
        metadataService.persistMetadata(dataset.getId(), schemaDiscoveryResult);
        persistFindings(dataset, rootNode);
        persistAuditSectionItems(dataset, rootNode);

        return UploadDatasetResponse.builder()
                .datasetId(dataset.getId())
                .datasetName(dataset.getName())
                .uploadedAt(dataset.getUploadedAt())
                .schemaHash(dataset.getSchemaHash())
                .status(dataset.getStatus())
                .build();
    }

    private void validateFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new InvalidFileException("No file was uploaded.");
        }

        String originalFilename = file.getOriginalFilename();
        if (originalFilename == null || !originalFilename.toLowerCase().endsWith(".json")) {
            throw new InvalidFileException("Only .json files are supported.");
        }
    }

    private void validateUploadedBy(String uploadedBy) {
        if (uploadedBy == null || uploadedBy.isBlank()) {
            throw new InvalidFileException("uploadedBy is required.");
        }
    }

    private JsonNode parseJson(String jsonContent) {
        try {
            return objectMapper.readTree(jsonContent);
        } catch (JsonProcessingException ex) {
            throw new InvalidJsonException("Uploaded content is not valid JSON.", ex);
        }
    }

    private String stripUtf8Bom(String content) {
        if (content != null && !content.isEmpty() && content.charAt(0) == '\uFEFF') {
            return content.substring(1);
        }
        return content;
    }

    private String generateSha256(String content) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(content.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm is not available.", ex);
        }
    }

    private String extractDatasetName(String originalFilename) {
        if (originalFilename == null || originalFilename.isBlank()) {
            return "uploaded-dataset";
        }

        int dotIndex = originalFilename.lastIndexOf('.');
        if (dotIndex <= 0) {
            return originalFilename;
        }
        return originalFilename.substring(0, dotIndex);
    }

    private long countRecords(JsonNode rootNode) {
        if (rootNode == null || rootNode.isMissingNode() || rootNode.isNull()) {
            return 0L;
        }

        if (rootNode.isArray()) {
            return rootNode.size();
        }

        if (rootNode.isObject()) {
            long largestArraySize = 0L;
            var fields = rootNode.fields();
            while (fields.hasNext()) {
                JsonNode child = fields.next().getValue();
                if (child != null && child.isArray()) {
                    largestArraySize = Math.max(largestArraySize, child.size());
                }
            }
            return largestArraySize > 0L ? largestArraySize : 1L;
        }

        return 1L;
    }

    private void persistFindings(Dataset dataset, JsonNode rootNode) {
        List<Finding> findings = extractFindings(dataset, rootNode);
        if (!findings.isEmpty()) {
            findingRepository.saveAll(findings);
        }
    }

    private void persistAuditSectionItems(Dataset dataset, JsonNode rootNode) {
        List<AuditSectionItem> items = new ArrayList<>();

        addCostMetrics(items, dataset, rootNode);
        addEvidenceDetails(items, dataset, rootNode);
        addCheckItems(items, dataset, namedArrayItems(rootNode, "passes", "passedChecks", "passed", "successes"), "PASS");
        addCheckItems(items, dataset, namedArrayItems(rootNode, "inapplicable", "inapplicableChecks", "notApplicable"), "INAPPLICABLE");

        if (!items.isEmpty()) {
            auditSectionItemRepository.saveAll(items);
        }
    }

    private List<Finding> extractFindings(Dataset dataset, JsonNode rootNode) {
        List<Finding> findings = new ArrayList<>();
        List<JsonNode> findingNodes = namedArrayItems(rootNode, "findings", "violations", "issues", "results");
        if (findingNodes.isEmpty() && rootNode != null && rootNode.isArray()) {
            rootNode.forEach(findingNodes::add);
        }
        if (findingNodes.isEmpty()) {
            return findings;
        }

        for (JsonNode findingNode : findingNodes) {
            JsonNode nodes = findingNode.get("nodes");
            if (nodes != null && nodes.isArray() && !nodes.isEmpty()) {
                for (JsonNode node : nodes) {
                    findings.add(toFinding(dataset, findingNode, node));
                }
            } else {
                findings.add(toFinding(dataset, findingNode, findingNode));
            }
        }

        return findings;
    }

    private Finding toFinding(Dataset dataset, JsonNode findingNode, JsonNode locationNode) {
        Finding finding = new Finding();
        finding.setDataset(dataset);
        finding.setSeverity(firstText(findingNode, "severity", "impact", "priority"));
        finding.setWcagSuccessCriterion(firstText(findingNode, "wcagSuccessCriterion", "wcagCriterion", "successCriterion", "wcag"));
        finding.setRuleId(firstText(findingNode, "ruleId", "rule", "id"));
        finding.setPageUrl(firstText(locationNode, "pageUrl", "url", "documentUrl"));
        finding.setSelector(firstText(locationNode, "selector", "target"));
        finding.setDescription(firstText(findingNode, "description", "help", "message"));
        finding.setImpact(firstText(locationNode, "impact", "failureSummary", "html"));
        finding.setRequiresHumanReview(firstBoolean(findingNode, "requiresHumanReview", "needsReview", "manualReview"));
        finding.setTags(joinArray(firstNode(findingNode, "tags", "wcagTags")));
        return finding;
    }

    private void addCostMetrics(List<AuditSectionItem> items, Dataset dataset, JsonNode rootNode) {
        JsonNode costNode = firstNode(rootNode, "costMetrics", "cost", "costs");
        if (costNode != null) {
            if (costNode.isArray()) {
                for (JsonNode metricNode : costNode) {
                    items.add(toCostMetric(dataset,
                            firstText(metricNode, "name", "metricName", "label"),
                            firstText(metricNode, "value", "metricValue", "amount"),
                            firstText(metricNode, "unit", "metricUnit"),
                            firstText(metricNode, "description", "details")));
                }
            } else if (costNode.isObject()) {
                var fields = costNode.fields();
                while (fields.hasNext()) {
                    var entry = fields.next();
                    items.add(toCostMetric(dataset, entry.getKey(), firstTextValue(entry.getValue()), null, null));
                }
            }
        }

        items.add(toCostMetric(dataset, "Findings", String.valueOf(extractFindings(dataset, rootNode).size()), "count", "Findings stored for review."));
        items.add(toCostMetric(dataset, "Passed Checks", String.valueOf(namedArrayItems(rootNode, "passes", "passedChecks", "passed", "successes").size()), "count", "Checks reported as passed."));
        items.add(toCostMetric(dataset, "Inapplicable Checks", String.valueOf(namedArrayItems(rootNode, "inapplicable", "inapplicableChecks", "notApplicable").size()), "count", "Checks reported as inapplicable."));
        items.add(toCostMetric(dataset, "Dataset Size", String.valueOf(dataset.getDatasetSize()), "bytes", "Uploaded JSON file size."));
    }

    private AuditSectionItem toCostMetric(Dataset dataset, String name, String value, String unit, String description) {
        AuditSectionItem item = baseAuditItem(dataset, "COST");
        item.setMetricName(name);
        item.setMetricValue(limitLength(value, MAX_METRIC_VALUE_LENGTH));
        item.setMetricUnit(unit);
        item.setDescription(description);
        return item;
    }

    private void addEvidenceDetails(List<AuditSectionItem> items, Dataset dataset, JsonNode rootNode) {
        JsonNode evidenceNode = firstNamedArray(rootNode, "evidence", "evidenceDetails");
        if (evidenceNode != null) {
            for (JsonNode itemNode : evidenceNode) {
                items.add(toEvidenceItem(dataset, itemNode, itemNode));
            }
            return;
        }

        List<JsonNode> findingNodes = namedArrayItems(rootNode, "findings", "violations", "issues", "results");
        if (findingNodes.isEmpty()) {
            return;
        }

        for (JsonNode findingNode : findingNodes) {
            JsonNode nodes = findingNode.get("nodes");
            if (nodes != null && nodes.isArray() && !nodes.isEmpty()) {
                for (JsonNode node : nodes) {
                    items.add(toEvidenceItem(dataset, findingNode, node));
                }
            } else {
                items.add(toEvidenceItem(dataset, findingNode, findingNode));
            }
        }
    }

    private AuditSectionItem toEvidenceItem(Dataset dataset, JsonNode sourceNode, JsonNode locationNode) {
        AuditSectionItem item = baseAuditItem(dataset, "EVIDENCE");
        item.setItemId(firstText(sourceNode, "id", "ruleId", "itemId"));
        item.setRuleId(firstText(sourceNode, "ruleId", "rule", "id"));
        item.setPageUrl(firstText(locationNode, "pageUrl", "url", "documentUrl"));
        item.setSelector(firstText(locationNode, "selector", "target"));
        item.setDescription(firstText(sourceNode, "description", "help", "message"));
        item.setEvidence(firstText(locationNode, "evidence", "html", "snippet", "failureSummary"));
        item.setImpact(firstText(locationNode, "impact", "failureSummary"));
        item.setTags(joinArray(firstNode(sourceNode, "tags", "wcagTags")));
        return item;
    }

    private void addCheckItems(List<AuditSectionItem> items, Dataset dataset, List<JsonNode> checkNodes, String sectionType) {
        if (checkNodes.isEmpty()) {
            return;
        }

        for (JsonNode checkNode : checkNodes) {
            JsonNode nodes = checkNode.get("nodes");
            if (nodes != null && nodes.isArray() && !nodes.isEmpty()) {
                for (JsonNode node : nodes) {
                    items.add(toCheckItem(dataset, checkNode, node, sectionType));
                }
            } else {
                items.add(toCheckItem(dataset, checkNode, checkNode, sectionType));
            }
        }
    }

    private AuditSectionItem toCheckItem(Dataset dataset, JsonNode checkNode, JsonNode locationNode, String sectionType) {
        AuditSectionItem item = baseAuditItem(dataset, sectionType);
        item.setItemId(firstText(checkNode, "id", "ruleId", "itemId"));
        item.setRuleId(firstText(checkNode, "ruleId", "rule", "id"));
        item.setStatus(sectionType);
        item.setPageUrl(firstText(locationNode, "pageUrl", "url", "documentUrl"));
        item.setSelector(firstText(locationNode, "selector", "target"));
        item.setDescription(firstText(checkNode, "description", "help", "message"));
        item.setEvidence(firstText(locationNode, "evidence", "html", "snippet"));
        item.setImpact(firstText(locationNode, "impact", "failureSummary"));
        item.setTags(joinArray(firstNode(checkNode, "tags", "wcagTags")));
        return item;
    }

    private AuditSectionItem baseAuditItem(Dataset dataset, String sectionType) {
        AuditSectionItem item = new AuditSectionItem();
        item.setDataset(dataset);
        item.setSectionType(sectionType);
        return item;
    }

    private JsonNode firstNamedArray(JsonNode node, String... names) {
        JsonNode direct = firstNode(node, names);
        return direct != null && direct.isArray() ? direct : null;
    }

    private List<JsonNode> namedArrayItems(JsonNode node, String... names) {
        List<JsonNode> items = new ArrayList<>();
        collectNamedArrayItems(node, items, names);
        return items;
    }

    private void collectNamedArrayItems(JsonNode node, List<JsonNode> items, String... names) {
        if (node == null || node.isMissingNode() || node.isNull()) {
            return;
        }

        if (node.isObject()) {
            var fields = node.fields();
            while (fields.hasNext()) {
                var entry = fields.next();
                JsonNode value = entry.getValue();
                if (isNamed(entry.getKey(), names) && value != null && value.isArray()) {
                    value.forEach(items::add);
                    continue;
                }
                collectNamedArrayItems(value, items, names);
            }
            return;
        }

        if (node.isArray()) {
            node.forEach(child -> collectNamedArrayItems(child, items, names));
        }
    }

    private boolean isNamed(String fieldName, String... names) {
        for (String name : names) {
            if (name.equals(fieldName)) {
                return true;
            }
        }
        return false;
    }

    private JsonNode firstNode(JsonNode node, String... names) {
        if (node == null || node.isMissingNode() || node.isNull()) {
            return null;
        }

        for (String name : names) {
            JsonNode value = node.get(name);
            if (value != null && !value.isMissingNode() && !value.isNull()) {
                return value;
            }
        }

        return null;
    }

    private String firstText(JsonNode node, String... names) {
        JsonNode value = firstNode(node, names);
        if (value == null) {
            return null;
        }

        if (value.isArray()) {
            return joinArray(value);
        }

        return value.isTextual() ? value.asText() : value.toString();
    }

    private String firstTextValue(JsonNode node) {
        if (node == null || node.isMissingNode() || node.isNull()) {
            return null;
        }

        return node.isTextual() ? node.asText() : node.toString();
    }

    private String limitLength(String value, int maxLength) {
        if (value == null || value.length() <= maxLength) {
            return value;
        }

        return value.substring(0, maxLength - 3) + "...";
    }

    private int countArrayItems(JsonNode node) {
        return node != null && node.isArray() ? node.size() : 0;
    }

    private Boolean firstBoolean(JsonNode node, String... names) {
        JsonNode value = firstNode(node, names);
        if (value == null) {
            return Boolean.FALSE;
        }

        if (value.isBoolean()) {
            return value.asBoolean();
        }

        if (value.isTextual()) {
            return Boolean.parseBoolean(value.asText());
        }

        return Boolean.FALSE;
    }

    private String joinArray(JsonNode node) {
        if (node == null) {
            return null;
        }

        if (!node.isArray()) {
            return node.isTextual() ? node.asText() : node.toString();
        }

        StringJoiner joiner = new StringJoiner(", ");
        for (JsonNode item : node) {
            joiner.add(item.isTextual() ? item.asText() : item.toString());
        }
        return joiner.toString();
    }
}

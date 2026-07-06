package com.hyland.metadatadashboardbuilder.service.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hyland.metadatadashboardbuilder.dto.response.UploadDatasetResponse;
import com.hyland.metadatadashboardbuilder.entity.Dataset;
import com.hyland.metadatadashboardbuilder.exception.InvalidFileException;
import com.hyland.metadatadashboardbuilder.exception.InvalidJsonException;
import com.hyland.metadatadashboardbuilder.metadataengine.MetadataService;
import com.hyland.metadatadashboardbuilder.repository.DatasetRepository;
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
import java.util.HexFormat;

/**
 * Implementation of the upload service responsible for storing uploaded JSON datasets.
 */
@Service
@RequiredArgsConstructor
public class UploadServiceImpl implements UploadService {

    private final DatasetRepository datasetRepository;
    private final ObjectMapper objectMapper;
    private final SchemaDiscoveryService schemaDiscoveryService;
    private final MetadataService metadataService;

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
}

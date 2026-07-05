package com.hyland.metadatadashboardbuilder.metadataengine;

import com.hyland.metadatadashboardbuilder.entity.Dataset;
import com.hyland.metadatadashboardbuilder.entity.DatasetField;
import com.hyland.metadatadashboardbuilder.repository.DatasetFieldRepository;
import com.hyland.metadatadashboardbuilder.repository.DatasetRepository;
import com.hyland.metadatadashboardbuilder.schema.FieldMetadata;
import com.hyland.metadatadashboardbuilder.schema.SchemaDiscoveryResult;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Service responsible for persisting discovered schema metadata into the dataset field table.
 *
 * <p>The implementation validates the dataset, prevents duplicate entries for the same dataset
 * and field path, and records the discovered metadata in a transactional operation so failures
 * will roll back cleanly.</p>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class MetadataServiceImpl implements MetadataService {

    private final DatasetRepository datasetRepository;
    private final DatasetFieldRepository datasetFieldRepository;

    @Override
    @Transactional(rollbackFor = Exception.class)
    public MetadataSummary persistMetadata(Long datasetId, SchemaDiscoveryResult schemaDiscoveryResult) {
        log.info("Persisting schema metadata for datasetId={}", datasetId);

        Dataset dataset = datasetRepository.findById(datasetId)
                .orElseThrow(() -> new IllegalArgumentException("Dataset not found for id: " + datasetId));

        if (schemaDiscoveryResult == null || schemaDiscoveryResult.getFieldMetadata() == null) {
            throw new IllegalArgumentException("Schema discovery result must contain field metadata.");
        }

        List<DatasetField> existingFields = datasetFieldRepository.findByDatasetId(datasetId);
        Set<String> existingPaths = new HashSet<>();
        for (DatasetField existingField : existingFields) {
            if (existingField.getFieldPath() != null) {
                existingPaths.add(existingField.getFieldPath());
            }
        }

        List<DatasetField> newFields = new ArrayList<>();
        for (FieldMetadata fieldMetadata : schemaDiscoveryResult.getFieldMetadata()) {
            String fieldPath = fieldMetadata.getFieldPath();
            if (fieldPath == null || fieldPath.isBlank()) {
                continue;
            }

            if (existingPaths.contains(fieldPath)) {
                log.debug("Skipping duplicate metadata for fieldPath={}", fieldPath);
                continue;
            }

            DatasetField datasetField = new DatasetField();
            datasetField.setDataset(dataset);
            datasetField.setFieldName(fieldMetadata.getFieldName());
            datasetField.setFieldPath(fieldPath);
            datasetField.setParentPath(fieldMetadata.getParentPath());
            datasetField.setDataType(fieldMetadata.getDataType());
            datasetField.setIsArray(fieldMetadata.isArray());
            datasetField.setIsObject(fieldMetadata.isObject());
            datasetField.setIsNullable(fieldMetadata.isNullable());
            newFields.add(datasetField);
            existingPaths.add(fieldPath);
        }

        if (!newFields.isEmpty()) {
            datasetFieldRepository.saveAll(newFields);
            log.info("Saved {} new metadata fields for datasetId={}", newFields.size(), datasetId);
        } else {
            log.info("No new metadata fields were required for datasetId={}", datasetId);
        }

        return buildSummary(newFields, schemaDiscoveryResult);
    }

    private MetadataSummary buildSummary(List<DatasetField> persistedFields, SchemaDiscoveryResult schemaDiscoveryResult) {
        int totalFields = persistedFields.size();
        int primitiveFields = 0;
        int objects = 0;
        int arrays = 0;
        int maxDepth = 0;

        for (DatasetField field : persistedFields) {
            String type = field.getDataType();
            if ("OBJECT".equalsIgnoreCase(type)) {
                objects++;
            } else if ("ARRAY".equalsIgnoreCase(type)) {
                arrays++;
            } else {
                primitiveFields++;
            }
        }

        if (schemaDiscoveryResult != null && schemaDiscoveryResult.getFieldMetadata() != null) {
            for (FieldMetadata fieldMetadata : schemaDiscoveryResult.getFieldMetadata()) {
                maxDepth = Math.max(maxDepth, fieldMetadata.getDepthLevel());
            }
        }

        return MetadataSummary.builder()
                .totalFields(totalFields)
                .primitiveFields(primitiveFields)
                .objects(objects)
                .arrays(arrays)
                .maxDepth(maxDepth)
                .build();
    }
}

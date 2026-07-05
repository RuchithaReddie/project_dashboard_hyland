package com.hyland.metadatadashboardbuilder.dataset;

import com.hyland.metadatadashboardbuilder.entity.Dataset;
import com.hyland.metadatadashboardbuilder.entity.DatasetField;
import com.hyland.metadatadashboardbuilder.repository.DatasetFieldRepository;
import com.hyland.metadatadashboardbuilder.repository.DatasetRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

/**
 * Service for managing datasets throughout their lifecycle.
 *
 * <p>This implementation stays within the existing entity and repository model and focuses on
 * state transitions, discovery, and reporting rather than introducing endpoints or business logic.</p>
 */
@Service
@RequiredArgsConstructor
public class DatasetServiceImpl implements DatasetService {

    private final DatasetRepository datasetRepository;
    private final DatasetFieldRepository datasetFieldRepository;

    @Override
    @Transactional
    public DatasetSummaryDTO createDataset(String name, String originalFileName, String uploadedBy, String schemaHash, String status) {
        Dataset dataset = new Dataset();
        dataset.setName(name);
        dataset.setOriginalFileName(originalFileName);
        dataset.setUploadedBy(uploadedBy);
        dataset.setSchemaHash(schemaHash);
        dataset.setStatus(status);
        dataset.setUploadedAt(LocalDateTime.now());

        Dataset saved = datasetRepository.save(dataset);
        return toSummary(saved);
    }

    @Override
    @Transactional
    public DatasetSummaryDTO updateDataset(Long datasetId, String name, String status) {
        Dataset dataset = datasetRepository.findById(datasetId)
                .orElseThrow(() -> new IllegalArgumentException("Dataset not found: " + datasetId));

        if (name != null && !name.isBlank()) {
            dataset.setName(name);
        }
        if (status != null && !status.isBlank()) {
            dataset.setStatus(status);
        }

        Dataset saved = datasetRepository.save(dataset);
        return toSummary(saved);
    }

    @Override
    @Transactional
    public void deleteDataset(Long datasetId) {
        Dataset dataset = datasetRepository.findById(datasetId)
                .orElseThrow(() -> new IllegalArgumentException("Dataset not found: " + datasetId));
        dataset.setStatus(DatasetStatus.DELETED.name());
        datasetRepository.save(dataset);
    }

    @Override
    @Transactional
    public void archiveDataset(Long datasetId) {
        Dataset dataset = datasetRepository.findById(datasetId)
                .orElseThrow(() -> new IllegalArgumentException("Dataset not found: " + datasetId));
        dataset.setStatus(DatasetStatus.ARCHIVED.name());
        datasetRepository.save(dataset);
    }

    @Override
    @Transactional
    public void restoreDataset(Long datasetId) {
        Dataset dataset = datasetRepository.findById(datasetId)
                .orElseThrow(() -> new IllegalArgumentException("Dataset not found: " + datasetId));
        dataset.setStatus(DatasetStatus.UPLOADED.name());
        datasetRepository.save(dataset);
    }

    @Override
    @Transactional(readOnly = true)
    public DatasetDetailsDTO getDatasetDetails(Long datasetId) {
        Dataset dataset = datasetRepository.findById(datasetId)
                .orElseThrow(() -> new IllegalArgumentException("Dataset not found: " + datasetId));
        return toDetails(dataset);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<DatasetSummaryDTO> listDatasets(Pageable pageable) {
        Page<Dataset> datasetPage = datasetRepository.findAll(pageable);
        List<DatasetSummaryDTO> summaries = datasetPage.getContent().stream()
                .map(this::toSummary)
                .collect(Collectors.toList());
        return new PageImpl<>(summaries, pageable, datasetPage.getTotalElements());
    }

    @Override
    @Transactional(readOnly = true)
    public Page<DatasetSummaryDTO> searchDatasets(String keyword, Pageable pageable) {
        if (keyword == null || keyword.isBlank()) {
            return listDatasets(pageable);
        }
        List<Dataset> results = datasetRepository.findByNameContainingIgnoreCase(keyword);
        List<DatasetSummaryDTO> summaries = results.stream()
                .map(this::toSummary)
                .collect(Collectors.toList());
        return new PageImpl<>(summaries, pageable, summaries.size());
    }

    @Override
    @Transactional(readOnly = true)
    public DatasetStatisticsDTO calculateStatistics(Long datasetId) {
        Dataset dataset = datasetRepository.findById(datasetId)
                .orElseThrow(() -> new IllegalArgumentException("Dataset not found: " + datasetId));
        List<DatasetField> fields = datasetFieldRepository.findByDatasetId(datasetId);

        long totalFields = fields.size();
        long totalObjects = fields.stream().filter(field -> Boolean.TRUE.equals(field.getIsObject())).count();
        long totalArrays = fields.stream().filter(field -> Boolean.TRUE.equals(field.getIsArray())).count();
        long totalPrimitiveFields = totalFields - totalObjects - totalArrays;

        return DatasetStatisticsDTO.builder()
            .totalRecords(defaultLong(dataset.getRecordCount()))
                .totalFields(totalFields)
                .totalObjects(totalObjects)
                .totalArrays(totalArrays)
                .totalPrimitiveFields(totalPrimitiveFields)
                .uploadTime(dataset.getUploadedAt())
                .lastAccessTime(dataset.getUploadedAt())
            .datasetSize(defaultLong(dataset.getDatasetSize()))
                .build();
    }

    private DatasetSummaryDTO toSummary(Dataset dataset) {
        return DatasetSummaryDTO.builder()
                .id(dataset.getId())
                .name(dataset.getName())
                .originalFileName(dataset.getOriginalFileName())
                .status(dataset.getStatus())
                .uploadedBy(dataset.getUploadedBy())
                .uploadedAt(dataset.getUploadedAt())
                .lastAccessedAt(dataset.getUploadedAt())
                .build();
    }

    private DatasetDetailsDTO toDetails(Dataset dataset) {
        return DatasetDetailsDTO.builder()
                .id(dataset.getId())
                .name(dataset.getName())
                .originalFileName(dataset.getOriginalFileName())
                .schemaHash(dataset.getSchemaHash())
                .status(dataset.getStatus())
                .uploadedBy(dataset.getUploadedBy())
                .uploadedAt(dataset.getUploadedAt())
                .lastAccessedAt(dataset.getUploadedAt())
                .datasetSize(defaultLong(dataset.getDatasetSize()))
                .build();
    }

    private long defaultLong(Long value) {
        return value != null ? value : 0L;
    }
}

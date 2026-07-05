package com.hyland.metadatadashboardbuilder.repository;

import com.hyland.metadatadashboardbuilder.entity.DatasetField;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface DatasetFieldRepository extends JpaRepository<DatasetField, Long> {

    List<DatasetField> findByDatasetId(Long datasetId);

    List<DatasetField> findByDatasetIdOrderByFieldName(Long datasetId);

    List<DatasetField> findByDatasetIdAndFieldName(Long datasetId, String fieldName);
}

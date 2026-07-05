package com.hyland.metadatadashboardbuilder.repository;

import com.hyland.metadatadashboardbuilder.entity.AuditSectionItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface AuditSectionItemRepository extends JpaRepository<AuditSectionItem, Long> {

    List<AuditSectionItem> findByDatasetIdOrderById(Long datasetId);
}
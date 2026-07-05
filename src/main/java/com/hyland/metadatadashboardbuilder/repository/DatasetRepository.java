package com.hyland.metadatadashboardbuilder.repository;

import com.hyland.metadatadashboardbuilder.entity.Dataset;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface DatasetRepository extends JpaRepository<Dataset, Long> {

    Optional<Dataset> findBySchemaHash(String schemaHash);

    boolean existsBySchemaHash(String schemaHash);

    List<Dataset> findByNameContainingIgnoreCase(String name);

    List<Dataset> findByOriginalFileNameAndUploadedByOrderByUploadedAtDesc(String originalFileName, String uploadedBy);
}

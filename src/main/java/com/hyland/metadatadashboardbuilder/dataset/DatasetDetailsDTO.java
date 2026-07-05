package com.hyland.metadatadashboardbuilder.dataset;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/**
 * Detailed representation of a dataset for read operations.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DatasetDetailsDTO {

    private Long id;
    private String name;
    private String originalFileName;
    private String schemaHash;
    private String status;
    private String uploadedBy;
    private LocalDateTime uploadedAt;
    private LocalDateTime lastAccessedAt;
    private Long datasetSize;
}

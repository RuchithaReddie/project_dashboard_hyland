package com.hyland.metadatadashboardbuilder.dataset;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/**
 * Lightweight summary used for listing and searching datasets.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DatasetSummaryDTO {

    private Long id;
    private String name;
    private String originalFileName;
    private String status;
    private String uploadedBy;
    private LocalDateTime uploadedAt;
    private LocalDateTime lastAccessedAt;
}

package com.hyland.metadatadashboardbuilder.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/**
 * Response payload returned after a dataset upload request is accepted.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UploadDatasetResponse {

    private Long datasetId;
    private String datasetName;
    private LocalDateTime uploadedAt;
    private String schemaHash;
    private String status;
}

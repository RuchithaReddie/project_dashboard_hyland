package com.hyland.metadatadashboardbuilder.dto.request;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Request payload used when uploading a dataset for metadata discovery.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UploadDatasetRequest {

    private String uploadedBy;
}

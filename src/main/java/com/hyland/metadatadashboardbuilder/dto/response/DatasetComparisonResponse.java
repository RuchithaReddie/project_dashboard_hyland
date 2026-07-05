package com.hyland.metadatadashboardbuilder.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DatasetComparisonResponse {

    private Long currentDatasetId;
    private Long previousDatasetId;
    private String originalFileName;
    private String uploadedBy;
    private LocalDateTime currentUploadedAt;
    private LocalDateTime previousUploadedAt;
    private long currentRecords;
    private long previousRecords;
    private long recordDelta;
    private long currentFields;
    private long previousFields;
    private long fieldDelta;
    private long currentSize;
    private long previousSize;
    private long sizeDelta;
    private boolean comparisonAvailable;
}

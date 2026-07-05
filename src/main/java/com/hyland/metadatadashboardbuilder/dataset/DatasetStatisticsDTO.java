package com.hyland.metadatadashboardbuilder.dataset;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/**
 * Statistical information about a dataset.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DatasetStatisticsDTO {

    private long totalRecords;
    private long totalFields;
    private long totalObjects;
    private long totalArrays;
    private long totalPrimitiveFields;
    private LocalDateTime uploadTime;
    private LocalDateTime lastAccessTime;
    private long datasetSize;
}

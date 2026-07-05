package com.hyland.metadatadashboardbuilder.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/**
 * Response payload representing a persisted dataset summary.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DatasetResponse {

    private Long id;
    private String name;
    private LocalDateTime uploadedAt;
    private String uploadedBy;
    private String status;
}

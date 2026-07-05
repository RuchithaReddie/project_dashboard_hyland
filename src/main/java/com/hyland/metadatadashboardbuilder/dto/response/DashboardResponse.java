package com.hyland.metadatadashboardbuilder.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Response payload representing a saved dashboard.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DashboardResponse {

    private Long dashboardId;
    private String dashboardName;
    private Long datasetId;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private List<WidgetResponse> widgets;
}

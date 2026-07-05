package com.hyland.metadatadashboardbuilder.dto.request;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;

/**
 * Request payload used to create a dashboard for a dataset.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CreateDashboardRequest {

    private Long datasetId;
    private String dashboardName;
    private String createdBy;
    private List<CreateWidgetRequest> widgets;
}

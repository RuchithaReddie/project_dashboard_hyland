package com.hyland.metadatadashboardbuilder.dto.request;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Request payload used to create a widget inside a dashboard.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CreateWidgetRequest {

    private Long dashboardId;
    private String title;
    private String chartType;
    private Integer positionX;
    private Integer positionY;
    private Integer width;
    private Integer height;
    private String queryDefinition;
    private String appearance;
    private String filters;
    private String sortDefinition;
}

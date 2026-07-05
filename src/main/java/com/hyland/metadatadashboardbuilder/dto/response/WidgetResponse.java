package com.hyland.metadatadashboardbuilder.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Response payload representing a dashboard widget.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class WidgetResponse {

    private Long widgetId;
    private Long dashboardId;
    private String chartType;
    private String title;
    private Integer positionX;
    private Integer positionY;
    private Integer width;
    private Integer height;
    private String queryDefinition;
    private String appearance;
    private String filters;
    private String sortDefinition;
}

package com.hyland.metadatadashboardbuilder.chartdefinition;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;

/**
 * Declarative metadata describing a chart type and the roles it supports.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ChartDefinitionDTO {

    private String chartName;
    private String chartType;
    private String description;
    private List<ChartRoleDTO> requiredRoles;
    private List<ChartRoleDTO> optionalRoles;
    private List<AggregationType> supportedAggregations;
    private List<String> supportedFilters;
    private boolean supportsSorting;
    private boolean supportsLegend;
    private boolean supportsTooltip;
    private boolean supportsMultipleDimensions;
    private boolean supportsMultipleMeasures;
}

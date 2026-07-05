package com.hyland.metadatadashboardbuilder.chartdefinition;

import java.util.List;

/**
 * Contract for exposing chart definitions to the frontend.
 */
public interface ChartDefinitionService {

    /**
     * Returns all chart definitions available in the system.
     *
     * @return all supported chart definitions
     */
    List<ChartDefinitionDTO> getAllChartDefinitions();

    /**
     * Returns the definition for a specific chart type.
     *
     * @param chartType the requested chart type
     * @return the matching chart definition, or null if not supported
     */
    ChartDefinitionDTO getChartDefinition(String chartType);
}

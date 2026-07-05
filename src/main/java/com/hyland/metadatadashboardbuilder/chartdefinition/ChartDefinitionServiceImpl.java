package com.hyland.metadatadashboardbuilder.chartdefinition;

import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Production-ready chart definition registry.
 *
 * <p>This service exposes chart metadata in a declarative form so the frontend can
 * generate forms and validation rules without hardcoded chart logic.</p>
 */
@Service
public class ChartDefinitionServiceImpl implements ChartDefinitionService {

    private final Map<String, ChartDefinitionDTO> chartDefinitions = new LinkedHashMap<>();

    public ChartDefinitionServiceImpl() {
        initializeDefinitions();
    }

    @Override
    public List<ChartDefinitionDTO> getAllChartDefinitions() {
        return new ArrayList<>(chartDefinitions.values());
    }

    @Override
    public ChartDefinitionDTO getChartDefinition(String chartType) {
        if (chartType == null || chartType.isBlank()) {
            return null;
        }
        return chartDefinitions.get(chartType.toUpperCase());
    }

    private void initializeDefinitions() {
        registerBarChart();
        registerStackedBarChart();
        registerLineChart();
        registerAreaChart();
        registerPieChart();
        registerDonutChart();
        registerScatterChart();
        registerBubbleChart();
        registerHeatmapChart();
        registerTreemapChart();
        registerSankeyChart();
        registerRadarChart();
        registerTableChart();
    }

    private void registerBarChart() {
        chartDefinitions.put("BAR", ChartDefinitionDTO.builder()
                .chartName("Bar Chart")
                .chartType("BAR")
                .description("Compares discrete categories with rectangular bars.")
                .requiredRoles(List.of(role("X_AXIS", ChartRoleType.X_AXIS, List.of(FieldDataType.STRING, FieldDataType.DATE, FieldDataType.BOOLEAN), 1, 1, true),
                        role("Y_AXIS", ChartRoleType.Y_AXIS, List.of(FieldDataType.NUMBER), 1, 1, true)))
                .optionalRoles(List.of(role("CATEGORY", ChartRoleType.CATEGORY, List.of(FieldDataType.STRING, FieldDataType.DATE, FieldDataType.BOOLEAN), 0, 1, false),
                        role("SERIES", ChartRoleType.SERIES, List.of(FieldDataType.STRING, FieldDataType.BOOLEAN), 0, 3, false)))
                .supportedAggregations(List.of(AggregationType.SUM, AggregationType.AVG, AggregationType.COUNT, AggregationType.MIN, AggregationType.MAX))
                .supportedFilters(List.of("equals", "in", "range", "contains"))
                .supportsSorting(true)
                .supportsLegend(true)
                .supportsTooltip(true)
                .supportsMultipleDimensions(false)
                .supportsMultipleMeasures(false)
                .build());
    }

    private void registerStackedBarChart() {
        chartDefinitions.put("STACKED_BAR", ChartDefinitionDTO.builder()
                .chartName("Stacked Bar Chart")
                .chartType("STACKED_BAR")
                .description("Shows composition of values across categories using stacked bars.")
                .requiredRoles(List.of(role("CATEGORY", ChartRoleType.CATEGORY, List.of(FieldDataType.STRING, FieldDataType.DATE), 1, 1, true),
                        role("VALUE", ChartRoleType.VALUE, List.of(FieldDataType.NUMBER), 1, 5, true),
                        role("SERIES", ChartRoleType.SERIES, List.of(FieldDataType.STRING), 1, 1, true)))
                .optionalRoles(List.of(role("COLOR", ChartRoleType.COLOR, List.of(FieldDataType.STRING), 0, 1, false)))
                .supportedAggregations(List.of(AggregationType.SUM, AggregationType.AVG, AggregationType.COUNT))
                .supportedFilters(List.of("equals", "in", "range"))
                .supportsSorting(true)
                .supportsLegend(true)
                .supportsTooltip(true)
                .supportsMultipleDimensions(false)
                .supportsMultipleMeasures(true)
                .build());
    }

    private void registerLineChart() {
        chartDefinitions.put("LINE", ChartDefinitionDTO.builder()
                .chartName("Line Chart")
                .chartType("LINE")
                .description("Displays trends over a sequential dimension.")
                .requiredRoles(List.of(role("X_AXIS", ChartRoleType.X_AXIS, List.of(FieldDataType.DATE), 1, 1, true),
                        role("Y_AXIS", ChartRoleType.Y_AXIS, List.of(FieldDataType.NUMBER), 1, 1, true)))
                .optionalRoles(List.of(role("SERIES", ChartRoleType.SERIES, List.of(FieldDataType.STRING, FieldDataType.BOOLEAN), 0, 3, false),
                        role("TOOLTIP", ChartRoleType.TOOLTIP, List.of(FieldDataType.STRING, FieldDataType.NUMBER, FieldDataType.DATE, FieldDataType.BOOLEAN), 0, 3, false)))
                .supportedAggregations(List.of(AggregationType.SUM, AggregationType.AVG, AggregationType.COUNT, AggregationType.MIN, AggregationType.MAX))
                .supportedFilters(List.of("equals", "in", "range"))
                .supportsSorting(true)
                .supportsLegend(true)
                .supportsTooltip(true)
                .supportsMultipleDimensions(false)
                .supportsMultipleMeasures(false)
                .build());
    }

    private void registerAreaChart() {
        chartDefinitions.put("AREA", ChartDefinitionDTO.builder()
                .chartName("Area Chart")
                .chartType("AREA")
                .description("Highlights cumulative values over time or categories.")
                .requiredRoles(List.of(role("X_AXIS", ChartRoleType.X_AXIS, List.of(FieldDataType.STRING, FieldDataType.DATE, FieldDataType.NUMBER), 1, 1, true),
                        role("Y_AXIS", ChartRoleType.Y_AXIS, List.of(FieldDataType.NUMBER), 1, 1, true)))
                .optionalRoles(List.of(role("SERIES", ChartRoleType.SERIES, List.of(FieldDataType.STRING), 0, 3, false)))
                .supportedAggregations(List.of(AggregationType.SUM, AggregationType.AVG, AggregationType.COUNT))
                .supportedFilters(List.of("equals", "in", "range"))
                .supportsSorting(true)
                .supportsLegend(true)
                .supportsTooltip(true)
                .supportsMultipleDimensions(false)
                .supportsMultipleMeasures(false)
                .build());
    }

    private void registerPieChart() {
        chartDefinitions.put("PIE", ChartDefinitionDTO.builder()
                .chartName("Pie Chart")
                .chartType("PIE")
                .description("Shows part-to-whole relationships for a small number of categories.")
                .requiredRoles(List.of(role("CATEGORY", ChartRoleType.CATEGORY, List.of(FieldDataType.STRING, FieldDataType.DATE, FieldDataType.BOOLEAN), 1, 1, true),
                        role("VALUE", ChartRoleType.VALUE, List.of(FieldDataType.NUMBER), 1, 1, true)))
                .optionalRoles(List.of(role("COLOR", ChartRoleType.COLOR, List.of(FieldDataType.STRING, FieldDataType.BOOLEAN), 0, 1, false)))
                .supportedAggregations(List.of(AggregationType.SUM))
                .supportedFilters(List.of("equals", "in"))
                .supportsSorting(true)
                .supportsLegend(true)
                .supportsTooltip(true)
                .supportsMultipleDimensions(false)
                .supportsMultipleMeasures(false)
                .build());
    }

    private void registerDonutChart() {
        chartDefinitions.put("DONUT", ChartDefinitionDTO.builder()
                .chartName("Donut Chart")
                .chartType("DONUT")
                .description("A pie-style chart with a central hole for emphasis.")
                .requiredRoles(List.of(role("CATEGORY", ChartRoleType.CATEGORY, List.of(FieldDataType.STRING, FieldDataType.DATE), 1, 1, true),
                        role("VALUE", ChartRoleType.VALUE, List.of(FieldDataType.NUMBER), 1, 1, true)))
                .optionalRoles(List.of(role("COLOR", ChartRoleType.COLOR, List.of(FieldDataType.STRING), 0, 1, false)))
                .supportedAggregations(List.of(AggregationType.SUM, AggregationType.COUNT))
                .supportedFilters(List.of("equals", "in"))
                .supportsSorting(true)
                .supportsLegend(true)
                .supportsTooltip(true)
                .supportsMultipleDimensions(false)
                .supportsMultipleMeasures(false)
                .build());
    }

    private void registerScatterChart() {
        chartDefinitions.put("SCATTER", ChartDefinitionDTO.builder()
                .chartName("Scatter Plot")
                .chartType("SCATTER")
                .description("Shows relationship between two numeric measures.")
                .requiredRoles(List.of(role("X_AXIS", ChartRoleType.X_AXIS, List.of(FieldDataType.NUMBER), 1, 1, true),
                        role("Y_AXIS", ChartRoleType.Y_AXIS, List.of(FieldDataType.NUMBER), 1, 1, true)))
                .optionalRoles(List.of(role("SIZE", ChartRoleType.SIZE, List.of(FieldDataType.NUMBER), 0, 1, false),
                        role("COLOR", ChartRoleType.COLOR, List.of(FieldDataType.STRING), 0, 1, false)))
                .supportedAggregations(List.of(AggregationType.SUM, AggregationType.AVG, AggregationType.COUNT, AggregationType.MIN, AggregationType.MAX))
                .supportedFilters(List.of("equals", "range", "in"))
                .supportsSorting(false)
                .supportsLegend(true)
                .supportsTooltip(true)
                .supportsMultipleDimensions(false)
                .supportsMultipleMeasures(true)
                .build());
    }

    private void registerBubbleChart() {
        chartDefinitions.put("BUBBLE", ChartDefinitionDTO.builder()
                .chartName("Bubble Chart")
                .chartType("BUBBLE")
                .description("Uses bubble size to encode an additional numeric measure.")
                .requiredRoles(List.of(role("X_AXIS", ChartRoleType.X_AXIS, List.of(FieldDataType.NUMBER, FieldDataType.DATE), 1, 1, true),
                        role("Y_AXIS", ChartRoleType.Y_AXIS, List.of(FieldDataType.NUMBER), 1, 1, true),
                        role("SIZE", ChartRoleType.SIZE, List.of(FieldDataType.NUMBER), 1, 1, true)))
                .optionalRoles(List.of(role("COLOR", ChartRoleType.COLOR, List.of(FieldDataType.STRING), 0, 1, false)))
                .supportedAggregations(List.of(AggregationType.SUM, AggregationType.AVG, AggregationType.COUNT))
                .supportedFilters(List.of("equals", "range", "in"))
                .supportsSorting(false)
                .supportsLegend(true)
                .supportsTooltip(true)
                .supportsMultipleDimensions(false)
                .supportsMultipleMeasures(true)
                .build());
    }

    private void registerHeatmapChart() {
        chartDefinitions.put("HEATMAP", ChartDefinitionDTO.builder()
                .chartName("Heatmap")
                .chartType("HEATMAP")
                .description("Shows intensity across a matrix of dimensions.")
                .requiredRoles(List.of(role("ROW", ChartRoleType.ROW, List.of(FieldDataType.STRING, FieldDataType.DATE), 1, 1, true),
                        role("COLUMN", ChartRoleType.COLUMN, List.of(FieldDataType.STRING, FieldDataType.DATE), 1, 1, true),
                        role("VALUE", ChartRoleType.VALUE, List.of(FieldDataType.NUMBER), 1, 1, true)))
                .optionalRoles(List.of(role("COLOR", ChartRoleType.COLOR, List.of(FieldDataType.STRING), 0, 1, false)))
                .supportedAggregations(List.of(AggregationType.SUM, AggregationType.AVG, AggregationType.COUNT))
                .supportedFilters(List.of("equals", "in", "range"))
                .supportsSorting(true)
                .supportsLegend(false)
                .supportsTooltip(true)
                .supportsMultipleDimensions(true)
                .supportsMultipleMeasures(false)
                .build());
    }

    private void registerTreemapChart() {
        chartDefinitions.put("TREEMAP", ChartDefinitionDTO.builder()
                .chartName("Treemap")
                .chartType("TREEMAP")
                .description("Displays hierarchical data as nested rectangles.")
                .requiredRoles(List.of(role("HIERARCHY", ChartRoleType.HIERARCHY, List.of(FieldDataType.STRING), 1, 3, true),
                        role("VALUE", ChartRoleType.VALUE, List.of(FieldDataType.NUMBER), 1, 1, true)))
                .optionalRoles(List.of(role("COLOR", ChartRoleType.COLOR, List.of(FieldDataType.STRING), 0, 1, false)))
                .supportedAggregations(List.of(AggregationType.SUM, AggregationType.COUNT))
                .supportedFilters(List.of("equals", "in"))
                .supportsSorting(true)
                .supportsLegend(true)
                .supportsTooltip(true)
                .supportsMultipleDimensions(true)
                .supportsMultipleMeasures(false)
                .build());
    }

    private void registerSankeyChart() {
        chartDefinitions.put("SANKEY", ChartDefinitionDTO.builder()
                .chartName("Sankey Diagram")
                .chartType("SANKEY")
                .description("Shows flow and movement between categories or stages.")
                .requiredRoles(List.of(role("SOURCE", ChartRoleType.SOURCE, List.of(FieldDataType.STRING), 1, 1, true),
                        role("TARGET", ChartRoleType.TARGET, List.of(FieldDataType.STRING), 1, 1, true),
                        role("WEIGHT", ChartRoleType.WEIGHT, List.of(FieldDataType.NUMBER), 1, 1, true)))
                .optionalRoles(List.of(role("COLOR", ChartRoleType.COLOR, List.of(FieldDataType.STRING), 0, 1, false)))
                .supportedAggregations(List.of(AggregationType.SUM, AggregationType.COUNT))
                .supportedFilters(List.of("equals", "in"))
                .supportsSorting(false)
                .supportsLegend(true)
                .supportsTooltip(true)
                .supportsMultipleDimensions(true)
                .supportsMultipleMeasures(false)
                .build());
    }

    private void registerRadarChart() {
        chartDefinitions.put("RADAR", ChartDefinitionDTO.builder()
                .chartName("Radar Chart")
                .chartType("RADAR")
                .description("Compares multiple quantitative values across dimensions.")
                .requiredRoles(List.of(role("CATEGORY", ChartRoleType.CATEGORY, List.of(FieldDataType.STRING), 1, 1, true),
                        role("VALUE", ChartRoleType.VALUE, List.of(FieldDataType.NUMBER), 2, 10, true)))
                .optionalRoles(List.of(role("SERIES", ChartRoleType.SERIES, List.of(FieldDataType.STRING), 0, 3, false)))
                .supportedAggregations(List.of(AggregationType.AVG, AggregationType.SUM, AggregationType.COUNT))
                .supportedFilters(List.of("equals", "in"))
                .supportsSorting(false)
                .supportsLegend(true)
                .supportsTooltip(true)
                .supportsMultipleDimensions(true)
                .supportsMultipleMeasures(true)
                .build());
    }

    private void registerTableChart() {
        chartDefinitions.put("TABLE", ChartDefinitionDTO.builder()
                .chartName("Table")
                .chartType("TABLE")
                .description("Renders structured tabular data for detailed inspection.")
                .requiredRoles(List.of(role("ROW", ChartRoleType.ROW, List.of(FieldDataType.STRING, FieldDataType.DATE, FieldDataType.NUMBER), 1, 10, true)))
                .optionalRoles(List.of(role("COLUMN", ChartRoleType.COLUMN, List.of(FieldDataType.STRING, FieldDataType.DATE, FieldDataType.NUMBER), 0, 10, false),
                        role("TOOLTIP", ChartRoleType.TOOLTIP, List.of(FieldDataType.STRING, FieldDataType.NUMBER, FieldDataType.DATE), 0, 5, false)))
                .supportedAggregations(List.of(AggregationType.SUM, AggregationType.AVG, AggregationType.COUNT, AggregationType.NONE))
                .supportedFilters(List.of("equals", "in", "range", "contains"))
                .supportsSorting(true)
                .supportsLegend(false)
                .supportsTooltip(true)
                .supportsMultipleDimensions(true)
                .supportsMultipleMeasures(true)
                .build());
    }

    private ChartRoleDTO role(String roleName, ChartRoleType roleType, List<FieldDataType> acceptedDataTypes, int minimumSelections, int maximumSelections, boolean required) {
        return ChartRoleDTO.builder()
                .roleName(roleName)
                .roleType(roleType)
                .acceptedDataTypes(acceptedDataTypes)
                .minimumSelections(minimumSelections)
                .maximumSelections(maximumSelections)
                .required(required)
                .build();
    }
}

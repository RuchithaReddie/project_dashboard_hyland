package com.hyland.metadatadashboardbuilder.chartdefinition;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;

/**
 * Describes a semantic role a field can fulfill within a chart.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ChartRoleDTO {

    private String roleName;
    private ChartRoleType roleType;
    private List<FieldDataType> acceptedDataTypes;
    private int minimumSelections;
    private int maximumSelections;
    private boolean required;
}

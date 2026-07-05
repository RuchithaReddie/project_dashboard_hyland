package com.hyland.metadatadashboardbuilder.compatibility;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.Map;

/**
 * Input payload describing the dataset, chart type, and already selected roles.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CompatibilityRequestDTO {

    private Long datasetId;
    private String chartType;
    private Map<String, String> selectedRoles;
}

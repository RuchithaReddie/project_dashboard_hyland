package com.hyland.metadatadashboardbuilder.compatibility;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;
import java.util.Map;

/**
 * Response payload describing compatible roles and fields for a chart configuration.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CompatibilityResponseDTO {

    private List<String> remainingRoles;
    private Map<String, List<CompatibleFieldDTO>> compatibleFields;
    private List<String> supportedAggregations;
    private List<String> validationMessages;
}

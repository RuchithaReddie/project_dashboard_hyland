package com.hyland.metadatadashboardbuilder.compatibility;

/**
 * Contract for evaluating chart-role compatibility against dataset metadata.
 */
public interface CompatibilityService {

    /**
     * Evaluates which roles and fields remain compatible for the requested chart.
     *
     * @param request compatibility request parameters
     * @return compatibility evaluation response
     */
    CompatibilityResponseDTO evaluateCompatibility(CompatibilityRequestDTO request);
}

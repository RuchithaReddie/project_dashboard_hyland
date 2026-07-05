package com.hyland.metadatadashboardbuilder.compatibility;

import com.hyland.metadatadashboardbuilder.chartdefinition.ChartDefinitionDTO;
import com.hyland.metadatadashboardbuilder.chartdefinition.ChartDefinitionService;
import com.hyland.metadatadashboardbuilder.chartdefinition.ChartRoleDTO;
import com.hyland.metadatadashboardbuilder.chartdefinition.ChartRoleType;
import com.hyland.metadatadashboardbuilder.entity.Dataset;
import com.hyland.metadatadashboardbuilder.entity.DatasetField;
import com.hyland.metadatadashboardbuilder.repository.DatasetFieldRepository;
import com.hyland.metadatadashboardbuilder.repository.DatasetRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Evaluates which fields are compatible with the requested chart role configuration.
 *
 * <p>The service uses the chart definition as the authoritative contract, filters the
 * dataset's persisted field metadata by datatype and role compatibility, and removes
 * already selected fields so the frontend can present the remaining choices.</p>
 */
@Service
@RequiredArgsConstructor
public class CompatibilityServiceImpl implements CompatibilityService {

    private final ChartDefinitionService chartDefinitionService;
    private final DatasetRepository datasetRepository;
    private final DatasetFieldRepository datasetFieldRepository;
    private final CompatibilityValidator compatibilityValidator;

    @Override
    public CompatibilityResponseDTO evaluateCompatibility(CompatibilityRequestDTO request) {
        if (request == null || request.getDatasetId() == null || request.getChartType() == null || request.getChartType().isBlank()) {
            throw new IllegalArgumentException("Compatibility request must include datasetId and chartType.");
        }

        ChartDefinitionDTO chartDefinition = chartDefinitionService.getChartDefinition(request.getChartType());
        if (chartDefinition == null) {
            throw new IllegalArgumentException("Unsupported chart type: " + request.getChartType());
        }

        Dataset dataset = datasetRepository.findById(request.getDatasetId())
                .orElseThrow(() -> new IllegalArgumentException("Dataset not found for id: " + request.getDatasetId()));

        List<DatasetField> datasetFields = datasetFieldRepository.findByDatasetId(dataset.getId());
        List<String> validationMessages = compatibilityValidator.validateChartRequirements(chartDefinition);

        Map<String, List<CompatibleFieldDTO>> compatibleFields = new LinkedHashMap<>();
        Set<String> alreadySelectedPaths = new LinkedHashSet<>();
        if (request.getSelectedRoles() != null) {
            for (String selectedFieldPath : request.getSelectedRoles().values()) {
                if (selectedFieldPath != null && !selectedFieldPath.isBlank()) {
                    alreadySelectedPaths.add(selectedFieldPath);
                }
            }
        }

        List<String> remainingRoles = new ArrayList<>();
        List<ChartRoleDTO> allRoles = new ArrayList<>();
        if (chartDefinition.getRequiredRoles() != null) {
            allRoles.addAll(chartDefinition.getRequiredRoles());
        }
        if (chartDefinition.getOptionalRoles() != null) {
            allRoles.addAll(chartDefinition.getOptionalRoles());
        }

        for (ChartRoleDTO role : allRoles) {
            String roleName = role.getRoleName();
            boolean isAlreadySelected = request.getSelectedRoles() != null && request.getSelectedRoles().containsKey(roleName);

            // Required roles should stay in the remaining set until they are selected by the client.
            if (role.isRequired() && !isAlreadySelected) {
                remainingRoles.add(roleName);
            }

            // Optional roles are surfaced only when they are not already assigned.
            if (!role.isRequired() && !isAlreadySelected) {
                remainingRoles.add(roleName);
            }

            // Compatibility is evaluated against the role's allowed datatype contract.
            List<CompatibleFieldDTO> compatibleRoleFields = compatibilityValidator.filterCompatibleFieldsFromEntities(
                    datasetFields,
                    role,
                    alreadySelectedPaths
            );

            compatibleFields.put(roleName, compatibleRoleFields);

            validationMessages.addAll(compatibilityValidator.validateRole(role, null));
            validationMessages.addAll(compatibilityValidator.validateSelection(role, isAlreadySelected ? 1 : 0));
        }

        // Remove roles that have already been selected so the frontend sees only unresolved requirements.
        List<String> filteredRemainingRoles = remainingRoles.stream()
                .filter(roleName -> request.getSelectedRoles() == null || !request.getSelectedRoles().containsKey(roleName))
                .distinct()
                .collect(Collectors.toList());

        return CompatibilityResponseDTO.builder()
                .remainingRoles(filteredRemainingRoles)
                .compatibleFields(compatibleFields)
                .supportedAggregations(chartDefinition.getSupportedAggregations().stream()
                        .map(Enum::name)
                        .collect(Collectors.toList()))
                .validationMessages(validationMessages.stream().filter(message -> message != null && !message.isBlank()).distinct().collect(Collectors.toList()))
                .build();
    }
}

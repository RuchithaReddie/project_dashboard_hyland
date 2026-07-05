package com.hyland.metadatadashboardbuilder.controller;

import com.hyland.metadatadashboardbuilder.chartdefinition.ChartDefinitionDTO;
import com.hyland.metadatadashboardbuilder.chartdefinition.ChartDefinitionService;
import com.hyland.metadatadashboardbuilder.dto.common.ApiResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/chart-definitions")
@RequiredArgsConstructor
public class ChartDefinitionController {

    private final ChartDefinitionService chartDefinitionService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<ChartDefinitionDTO>>> getChartDefinitions() {
        return ResponseEntity.ok(ApiResponse.<List<ChartDefinitionDTO>>builder()
                .success(true)
                .message("Chart definitions retrieved successfully")
                .data(chartDefinitionService.getAllChartDefinitions())
                .timestamp(LocalDateTime.now())
                .build());
    }

    @GetMapping("/{chartType}")
    public ResponseEntity<ApiResponse<ChartDefinitionDTO>> getChartDefinition(@PathVariable String chartType) {
        ChartDefinitionDTO chartDefinition = chartDefinitionService.getChartDefinition(chartType);
        if (chartDefinition == null) {
            return ResponseEntity.badRequest().body(ApiResponse.<ChartDefinitionDTO>builder()
                    .success(false)
                    .message("Unsupported chart type: " + chartType)
                    .data(null)
                    .timestamp(LocalDateTime.now())
                    .build());
        }

        return ResponseEntity.ok(ApiResponse.<ChartDefinitionDTO>builder()
                .success(true)
                .message("Chart definition retrieved successfully")
                .data(chartDefinition)
                .timestamp(LocalDateTime.now())
                .build());
    }
}
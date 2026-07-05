package com.hyland.metadatadashboardbuilder.controller;

import com.hyland.metadatadashboardbuilder.dto.common.ApiResponse;
import com.hyland.metadatadashboardbuilder.dto.request.CreateDashboardRequest;
import com.hyland.metadatadashboardbuilder.dto.request.CreateWidgetRequest;
import com.hyland.metadatadashboardbuilder.dto.response.DashboardResponse;
import com.hyland.metadatadashboardbuilder.dto.response.WidgetResponse;
import com.hyland.metadatadashboardbuilder.entity.Dashboard;
import com.hyland.metadatadashboardbuilder.entity.Dataset;
import com.hyland.metadatadashboardbuilder.entity.Widget;
import com.hyland.metadatadashboardbuilder.entity.WidgetConfiguration;
import com.hyland.metadatadashboardbuilder.repository.DashboardRepository;
import com.hyland.metadatadashboardbuilder.repository.DatasetRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/dashboards")
@RequiredArgsConstructor
public class DashboardController {

    private final DashboardRepository dashboardRepository;
    private final DatasetRepository datasetRepository;

    @GetMapping
    public ResponseEntity<ApiResponse<List<DashboardResponse>>> listDashboards(@RequestParam(required = false) Long datasetId) {
        List<Dashboard> dashboards = datasetId == null
                ? dashboardRepository.findAll()
                : dashboardRepository.findByDatasetId(datasetId);

        return ResponseEntity.ok(ApiResponse.<List<DashboardResponse>>builder()
                .success(true)
                .message("Dashboards retrieved successfully")
                .data(dashboards.stream().map(this::toResponse).toList())
                .timestamp(LocalDateTime.now())
                .build());
    }

    @GetMapping("/{dashboardId}")
    public ResponseEntity<ApiResponse<DashboardResponse>> getDashboard(@PathVariable Long dashboardId) {
        Dashboard dashboard = dashboardRepository.findById(dashboardId)
                .orElseThrow(() -> new IllegalArgumentException("Dashboard not found for id: " + dashboardId));

        return ResponseEntity.ok(ApiResponse.<DashboardResponse>builder()
                .success(true)
                .message("Dashboard retrieved successfully")
                .data(toResponse(dashboard))
                .timestamp(LocalDateTime.now())
                .build());
    }

    @PostMapping
    public ResponseEntity<ApiResponse<DashboardResponse>> createDashboard(@RequestBody CreateDashboardRequest request) {
        if (request == null || request.getDatasetId() == null) {
            throw new IllegalArgumentException("datasetId is required to save a dashboard.");
        }

        Dataset dataset = datasetRepository.findById(request.getDatasetId())
                .orElseThrow(() -> new IllegalArgumentException("Dataset not found for id: " + request.getDatasetId()));

        LocalDateTime now = LocalDateTime.now();
        Dashboard dashboard = new Dashboard();
        dashboard.setDataset(dataset);
        dashboard.setDashboardName(blankToDefault(request.getDashboardName(), dataset.getName() + " Dashboard"));
        dashboard.setCreatedBy(blankToDefault(request.getCreatedBy(), "frontend-user"));
        dashboard.setCreatedAt(now);
        dashboard.setUpdatedAt(now);

        if (request.getWidgets() != null) {
            request.getWidgets().forEach(widgetRequest -> dashboard.getWidgets().add(toWidget(dashboard, widgetRequest)));
        }

        Dashboard saved = dashboardRepository.save(dashboard);
        return ResponseEntity.ok(ApiResponse.<DashboardResponse>builder()
                .success(true)
                .message("Dashboard saved successfully")
                .data(toResponse(saved))
                .timestamp(LocalDateTime.now())
                .build());
    }

    private DashboardResponse toResponse(Dashboard dashboard) {
        return DashboardResponse.builder()
                .dashboardId(dashboard.getId())
                .dashboardName(dashboard.getDashboardName())
                .datasetId(dashboard.getDataset().getId())
                .createdAt(dashboard.getCreatedAt())
                .updatedAt(dashboard.getUpdatedAt())
                .widgets(dashboard.getWidgets().stream().map(this::toWidgetResponse).toList())
                .build();
    }

    private Widget toWidget(Dashboard dashboard, CreateWidgetRequest request) {
        Widget widget = new Widget();
        widget.setDashboard(dashboard);
        widget.setTitle(blankToDefault(request.getTitle(), "Untitled widget"));
        widget.setChartType(blankToDefault(request.getChartType(), "table"));
        widget.setPositionX(defaultValue(request.getPositionX(), 0));
        widget.setPositionY(defaultValue(request.getPositionY(), dashboard.getWidgets().size()));
        widget.setWidth(defaultValue(request.getWidth(), 6));
        widget.setHeight(defaultValue(request.getHeight(), 4));

        WidgetConfiguration configuration = new WidgetConfiguration();
        configuration.setWidget(widget);
        configuration.setQueryDefinition(request.getQueryDefinition());
        configuration.setAppearance(request.getAppearance());
        configuration.setFilters(request.getFilters());
        configuration.setSortDefinition(request.getSortDefinition());
        widget.setWidgetConfiguration(configuration);
        return widget;
    }

    private WidgetResponse toWidgetResponse(Widget widget) {
        WidgetConfiguration configuration = widget.getWidgetConfiguration();
        return WidgetResponse.builder()
                .widgetId(widget.getId())
                .dashboardId(widget.getDashboard().getId())
                .title(widget.getTitle())
                .chartType(widget.getChartType())
                .positionX(widget.getPositionX())
                .positionY(widget.getPositionY())
                .width(widget.getWidth())
                .height(widget.getHeight())
                .queryDefinition(configuration != null ? configuration.getQueryDefinition() : null)
                .appearance(configuration != null ? configuration.getAppearance() : null)
                .filters(configuration != null ? configuration.getFilters() : null)
                .sortDefinition(configuration != null ? configuration.getSortDefinition() : null)
                .build();
    }

    private String blankToDefault(String value, String defaultValue) {
        return value == null || value.isBlank() ? defaultValue : value;
    }

    private Integer defaultValue(Integer value, Integer defaultValue) {
        return value == null ? defaultValue : value;
    }
}
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { WidgetSpec } from '../components/dashboard-builder/widget-tile.component';

interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  timestamp: string;
}

export interface SavedWidgetResponse {
  widgetId: number;
  dashboardId: number;
  title: string;
  chartType: string;
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  queryDefinition?: string;
  appearance?: string;
  filters?: string;
  sortDefinition?: string;
}

export interface SavedDashboardResponse {
  dashboardId: number;
  dashboardName: string;
  datasetId: number;
  createdAt: string;
  updatedAt: string;
  widgets: SavedWidgetResponse[];
}

@Injectable({ providedIn: 'root' })
export class DashboardWorkspaceService {
  private draftWidgets: WidgetSpec[] = [];
  private savedDashboard: SavedDashboardResponse | null = null;

  constructor(private http: HttpClient) {}

  setDraftWidgets(widgets: WidgetSpec[]): void {
    this.draftWidgets = widgets.map(widget => this.cloneWidget(widget));
  }

  getDraftWidgets(): WidgetSpec[] {
    return this.draftWidgets.map(widget => this.cloneWidget(widget));
  }

  getSavedDashboard(): SavedDashboardResponse | null {
    return this.savedDashboard;
  }

  async loadDashboard(dashboardId: number): Promise<SavedDashboardResponse> {
    const response = await firstValueFrom(this.http.get<ApiResponse<SavedDashboardResponse>>(`/api/dashboards/${dashboardId}`));
    this.savedDashboard = response.data;
    this.setDraftWidgets(this.widgetsFromSavedDashboard(response.data));
    return response.data;
  }

  async saveDashboard(datasetId: number, dashboardName: string, widgets: WidgetSpec[]): Promise<SavedDashboardResponse> {
    const response = await firstValueFrom(this.http.post<ApiResponse<SavedDashboardResponse>>('/api/dashboards', {
      datasetId,
      dashboardName,
      createdBy: 'frontend-user',
      widgets: widgets.map((widget, index) => ({
        title: widget.title || `Widget ${index + 1}`,
        chartType: widget.viz || widget.chartType || 'table',
        positionX: widget.layout?.x ?? index % 2,
        positionY: widget.layout?.y ?? Math.floor(index / 2),
        width: widget.layout?.width ?? 6,
        height: widget.layout?.height ?? 4,
        queryDefinition: JSON.stringify(widget.queryModel ?? {}),
        appearance: JSON.stringify(this.widgetDefinition(widget)),
        filters: JSON.stringify((widget.queryModel as any)?.filters ?? []),
        sortDefinition: JSON.stringify((widget.queryModel as any)?.sort ?? null)
      }))
    }));

    this.savedDashboard = response.data;
    this.setDraftWidgets(widgets);
    return response.data;
  }

  widgetsFromSavedDashboard(dashboard: SavedDashboardResponse): WidgetSpec[] {
    return dashboard.widgets
      .map((widget, index) => this.widgetFromSavedWidget(widget, index + 1))
      .filter((widget): widget is WidgetSpec => !!widget);
  }

  private widgetFromSavedWidget(widget: SavedWidgetResponse, fallbackId: number): WidgetSpec | null {
    if (!widget.appearance) return null;
    try {
      return { ...JSON.parse(widget.appearance), id: widget.widgetId ?? fallbackId } as WidgetSpec;
    } catch {
      return null;
    }
  }

  private cloneWidget(widget: WidgetSpec): WidgetSpec {
    return JSON.parse(JSON.stringify(widget)) as WidgetSpec;
  }

  private widgetDefinition(widget: WidgetSpec): Partial<WidgetSpec> {
    return {
      id: widget.id,
      viz: widget.viz,
      title: widget.title,
      chartType: widget.chartType,
      primary: widget.primary,
      fill: widget.fill,
      multiColor: widget.multiColor,
      radial: widget.radial,
      indexAxis: widget.indexAxis,
      showLegend: widget.showLegend,
      legendPosition: widget.legendPosition,
      showLabels: widget.showLabels,
      showAxisTitles: widget.showAxisTitles,
      xAxisTitle: widget.xAxisTitle,
      yAxisTitle: widget.yAxisTitle,
      stacked: widget.stacked,
      queryModel: widget.queryModel,
      sql: widget.sql,
      rowCount: widget.rowCount,
      executionTimeMs: widget.executionTimeMs,
      layout: widget.layout,
      datasetName: widget.datasetName,
      chartLabel: widget.chartLabel
    };
  }
}
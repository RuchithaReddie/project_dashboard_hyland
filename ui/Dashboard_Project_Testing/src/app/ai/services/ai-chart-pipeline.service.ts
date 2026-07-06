import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { WidgetSpec } from '../../components/dashboard-builder/widget-tile.component';
import { BuilderField, QueryResultSet } from '../../services/dashboard-builder.models';
import { QueryExecutionService } from '../../services/query-execution.service';
import { UserIntent } from '../models/user-intent.model';
import { IntentChartConfig, IntentChartEngineService } from './intent-chart-engine.service';
import { NlqService } from './nlq.service';

type QueryRow = Record<string, string | number>;

export interface AiChartPipelineContext {
  fields: BuilderField[];
  table: string;
  rows: QueryRow[];
  datasetName?: string;
}

export interface AiChartPipelineResult {
  intent: UserIntent;
  chartConfig: IntentChartConfig;
  resultSet: QueryResultSet;
  widget: WidgetSpec;
  guidance: string[];
}

@Injectable({ providedIn: 'root' })
export class AiChartPipelineService {
  constructor(
    private nlq: NlqService,
    private chartEngine: IntentChartEngineService,
    private queryExecution: QueryExecutionService
  ) {}

  run(userQuery: string, context: AiChartPipelineContext): Observable<AiChartPipelineResult> {
    return this.nlq.resolveIntent(userQuery, context.fields).pipe(
      map(intent => this.toPipelineResult(intent, context))
    );
  }

  createInputPipeline(input$: Observable<string>, context: AiChartPipelineContext): Observable<AiChartPipelineResult> {
    return this.nlq.createInputIntentPipeline(input$, context.fields).pipe(
      map(intent => this.toPipelineResult(intent, context))
    );
  }

  private toPipelineResult(intent: UserIntent, context: AiChartPipelineContext): AiChartPipelineResult {
    const chartConfig = this.chartEngine.toChartConfig(intent, context.fields, context.table);
    const resultSet = this.queryExecution.execute(chartConfig.queryModel, context.rows);
    const widget = this.toWidgetSpec(intent, chartConfig, resultSet, context.datasetName ?? context.table);
    return {
      intent,
      chartConfig,
      resultSet,
      widget,
      guidance: this.nlq.generateClickGuidance(intent)
    };
  }

  private toWidgetSpec(intent: UserIntent, chartConfig: IntentChartConfig, resultSet: QueryResultSet, datasetName: string): WidgetSpec {
    const labelIndex = resultSet.columns.indexOf(chartConfig.xKey);
    const series = chartConfig.series[0];
    const valueIndex = resultSet.columns.indexOf(series.dataKey);
    const labels = resultSet.rows.map(row => String(row[labelIndex] ?? ''));
    const data = resultSet.rows.map(row => this.toNumber(row[valueIndex]));
    const chartType = chartConfig.chartType;

    return {
      id: 0,
      viz: chartType,
      title: this.titleFor(intent, chartConfig),
      chartType,
      labels,
      datasets: [{ label: series.dataKey, data }],
      primary: '#2563eb',
      fill: chartType === 'line',
      multiColor: chartType === 'pie',
      radial: false,
      indexAxis: 'x',
      showLegend: chartType === 'pie',
      legendPosition: 'Bottom',
      queryModel: chartConfig.queryModel,
      sql: resultSet.sql,
      executionTimeMs: resultSet.executionTimeMs,
      rowCount: resultSet.rows.length,
      datasetName,
      chartLabel: chartType.toUpperCase(),
      showAxisTitles: chartType !== 'pie',
      xAxisTitle: chartConfig.xKey,
      yAxisTitle: series.dataKey
    };
  }

  private titleFor(intent: UserIntent, chartConfig: IntentChartConfig): string {
    const metric = intent.metric || chartConfig.series[0]?.dataKey || 'Metric';
    const dimension = intent.dimension || chartConfig.xKey || 'Dimension';
    return `${metric} by ${dimension}`;
  }

  private toNumber(value: string | number | undefined): number {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    const parsed = Number(String(value ?? '').replace(/[$,%\s,]/g, ''));
    return Number.isFinite(parsed) ? parsed : 0;
  }
}
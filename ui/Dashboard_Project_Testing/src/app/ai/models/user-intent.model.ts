export type IntentAggregation = 'sum' | 'avg' | 'count';

export type IntentChartType = 'bar' | 'line' | 'pie' | 'auto';

export interface ChartTypeDetection {
  chartType: IntentChartType;
  confidence: number;
}

export interface UserIntent {
  dimension: string;
  metric: string;
  aggregation: IntentAggregation;
  filters: Record<string, unknown>;
  timeRange: string | Record<string, unknown>;
  chartType: IntentChartType;
  confidence: number;
}
import { Injectable } from '@angular/core';
import { UserIntent } from '../models/user-intent.model';
import { Aggregation, BuilderField, QueryFilter, QueryMeasure, QueryModel } from '../../services/dashboard-builder.models';

export interface IntentSeriesConfig {
  dataKey: string;
  aggregation: Aggregation;
}

export interface IntentChartConfig {
  chartType: 'bar' | 'line' | 'pie';
  xKey: string;
  series: IntentSeriesConfig[];
  queryModel: QueryModel;
}

@Injectable({ providedIn: 'root' })
export class IntentChartEngineService {
  toChartConfig(intent: UserIntent, fields: BuilderField[], table: string, limit = 12): IntentChartConfig {
    const dimension = this.findField(intent.dimension, fields) ?? this.firstDimension(fields);
    const metric = this.findField(intent.metric, fields) ?? this.firstMeasure(fields) ?? dimension;
    const aggregation = this.toAggregation(intent.aggregation);
    const measure = this.toMeasure(metric, aggregation);
    const queryModel: QueryModel = {
      table,
      dimensions: dimension ? [dimension] : [],
      measures: [measure],
      filters: this.toFilters(intent, fields),
      sort: null,
      limit
    };

    return {
      chartType: this.toChartType(intent.chartType),
      xKey: dimension?.name ?? '',
      series: [{ dataKey: measure.alias, aggregation }],
      queryModel
    };
  }

  private findField(name: string, fields: BuilderField[]): BuilderField | null {
    const normalized = this.normalize(name);
    if (!normalized) return null;
    return fields.find(field => this.normalize(field.name) === normalized || this.normalize(field.path ?? '') === normalized)
      ?? fields.find(field => this.normalize(field.name).includes(normalized) || this.normalize(field.path ?? '').includes(normalized))
      ?? null;
  }

  private firstDimension(fields: BuilderField[]): BuilderField | null {
    return fields.find(field => ['string', 'date', 'boolean'].includes(field.type)) ?? null;
  }

  private firstMeasure(fields: BuilderField[]): BuilderField | null {
    return fields.find(field => field.type === 'number') ?? null;
  }

  private toMeasure(field: BuilderField | null, aggregation: Aggregation): QueryMeasure {
    const column = field ?? { name: '__rowCount', path: '__rowCount', type: 'number', role: 'measure' } satisfies BuilderField;
    return {
      column,
      aggregation,
      alias: `${aggregation.toUpperCase()} ${column.name}`
    };
  }

  private toFilters(intent: UserIntent, fields: BuilderField[]): QueryFilter[] {
    return Object.entries(intent.filters ?? {}).reduce<QueryFilter[]>((filters, [key, value]) => {
      const column = this.findField(key, fields);
      if (!column) return filters;
      filters.push({ column, operator: '=', value: String(value), join: 'AND' });
      return filters;
    }, []);
  }

  private toAggregation(aggregation: UserIntent['aggregation']): Aggregation {
    return aggregation === 'avg' ? 'avg' : aggregation === 'sum' ? 'sum' : 'count';
  }

  private toChartType(chartType: UserIntent['chartType']): 'bar' | 'line' | 'pie' {
    return chartType === 'line' || chartType === 'pie' ? chartType : 'bar';
  }

  private normalize(value: string): string {
    return value.trim().toLowerCase().replace(/[\s_-]+/g, '');
  }
}
import { Injectable } from '@angular/core';
import { Observable, concat, debounceTime, delay, distinctUntilChanged, filter, map, of, switchMap } from 'rxjs';
import { BuilderField } from '../../services/dashboard-builder.models';
import { ChartTypeDetection, IntentAggregation, IntentChartType, UserIntent } from '../models/user-intent.model';

@Injectable({ providedIn: 'root' })
export class NlqService {
  private readonly intentCache = new Map<string, UserIntent>();

  parseQuery(text: string, fields: BuilderField[] = []): Observable<UserIntent> {
    return this.resolveIntent(text, fields);
  }

  createInputIntentPipeline(input$: Observable<string>, fields: BuilderField[] = []): Observable<UserIntent> {
    return input$.pipe(
      map(text => text.trim()),
      debounceTime(400),
      distinctUntilChanged(),
      switchMap(text => this.resolveIntent(text, fields))
    );
  }

  generateClickGuidance(intent: UserIntent): string[] {
    const steps: string[] = [];

    if (intent.dimension) {
      steps.push(`Dimension - Click "${intent.dimension}" dropdown`);
    }

    if (intent.metric) {
      steps.push(`Metric - Click "${intent.metric}"`);
    }

    steps.push(`Aggregation - Select "${this.formatAggregation(intent.aggregation)}"`);

    Object.entries(intent.filters ?? {}).forEach(([key, value]) => {
      steps.push(`Filter - Add "${key}" = "${String(value)}"`);
    });

    if (intent.timeRange) {
      steps.push(`Time Range - Select "${this.formatTimeRange(intent.timeRange)}"`);
    }

    steps.push(`Chart - Choose "${this.formatChartType(intent.chartType)}"`);
    return steps;
  }

  buildAiPrompt(userQuery: string, fields: BuilderField[] = []): string {
    return [
      'Convert the user dashboard request into structured chart intent.',
      'Use only fields that exist in the available field list. Do not invent field names.',
      'Return ONLY valid JSON. Do not include markdown, comments, explanations, or surrounding text.',
      'The JSON object must use exactly these keys:',
      '{',
      '  "dimension": string,',
      '  "metric": string,',
      '  "aggregation": "sum" | "avg" | "count",',
      '  "filters": object,',
      '  "timeRange": string | object,',
      '  "chartType": "bar" | "line" | "pie" | "auto",',
      '  "confidence": number',
      '}',
      'Confidence must be between 0 and 1.',
      `Available fields: ${fields.map(field => field.name).join(', ') || 'none'}`,
      `User query: ${JSON.stringify(userQuery)}`
    ].join('\n');
  }

  callAiApi(prompt: string, fields: BuilderField[] = []): Observable<UserIntent> {
    const simulatedDelayMs = 500 + Math.floor(Math.random() * 501);
    return of(this.parseRuleBasedIntent(prompt, fields)).pipe(delay(simulatedDelayMs));
  }

  resolveIntent(text: string, fields: BuilderField[] = []): Observable<UserIntent> {
    const cacheKey = this.cacheKey(text, fields);
    const cachedIntent = this.intentCache.get(cacheKey);
    if (cachedIntent) {
      return of({ ...cachedIntent });
    }

    const localIntent = this.parseRuleBasedIntent(text, fields);
    if (localIntent.confidence >= 0.7) {
      this.intentCache.set(cacheKey, localIntent);
      return of(localIntent);
    }

    return concat(
      of(localIntent),
      this.callAiApi(this.buildAiPrompt(text, fields), fields).pipe(
        map(aiIntent => {
          const resolvedIntent = this.mergeIntentByConfidence(localIntent, aiIntent);
          this.intentCache.set(cacheKey, resolvedIntent);
          return resolvedIntent;
        }),
        filter(resolvedIntent => resolvedIntent.confidence > localIntent.confidence)
      )
    );
  }

  private cacheKey(text: string, fields: BuilderField[]): string {
    return `${text.trim().toLowerCase()}::${fields.map(field => `${field.name}:${field.type}`).join('|')}`;
  }

  private mergeIntentByConfidence(localIntent: UserIntent, aiIntent: UserIntent): UserIntent {
    return aiIntent.confidence > localIntent.confidence
      ? { ...localIntent, ...aiIntent }
      : localIntent;
  }

  private parseRuleBasedIntent(text: string, fields: BuilderField[] = []): UserIntent {
    const normalized = text.trim().toLowerCase();
    const dimension = this.extractDimension(normalized, fields);
    const requestedAggregation = this.extractAggregation(normalized);
    const metric = this.extractMetric(normalized, fields, dimension, requestedAggregation);
    const aggregation = this.normalizeAggregationForMetric(requestedAggregation, metric, fields, normalized);
    const intent: UserIntent = {
      dimension,
      metric,
      aggregation,
      filters: {},
      timeRange: this.extractTimeRange(normalized),
      chartType: this.extractChartType(normalized),
      confidence: normalized ? (fields.length ? 0.65 : 0.45) : 0
    };

    if (intent.chartType === 'auto') {
      const detection = this.detectChartType(intent);
      intent.chartType = detection.chartType;
      intent.confidence = Math.max(intent.confidence, detection.confidence);
    }

    return intent;
  }

  detectChartType(intent: Partial<UserIntent>): ChartTypeDetection {
    const dimension = String(intent.dimension ?? '').toLowerCase();
    const metric = String(intent.metric ?? '').toLowerCase();
    const timeRange = intent.timeRange;
    const timeRangeText = typeof timeRange === 'string' ? timeRange.toLowerCase() : JSON.stringify(timeRange ?? {}).toLowerCase();
    const hasTimeSignal = !!timeRangeText || /date|time|month|year|day|week|quarter|period/.test(dimension);
    const hasShareSignal = /percent|percentage|share|portion|ratio|distribution/.test(metric) || /percent|percentage|share|portion|ratio|distribution/.test(dimension);

    if (hasTimeSignal) {
      return { chartType: 'line', confidence: 0.8 };
    }

    if (hasShareSignal) {
      return { chartType: 'pie', confidence: 0.75 };
    }

    if (dimension && metric) {
      return { chartType: 'bar', confidence: 0.7 };
    }

    return { chartType: 'auto', confidence: 0.35 };
  }

  private extractDimension(text: string, fields: BuilderField[]): string {
    if (!fields.length) {
      const match = text.match(/\bby\s+([a-z0-9_.-]+)/i);
      return match?.[1] ?? '';
    }

    const dimensionFields = fields.filter(field => this.canUseAsDimension(field));
    const byCandidate = this.extractByCandidate(text);
    return this.findFieldName(byCandidate, dimensionFields)
      ?? this.findMentionedFieldName(text, dimensionFields)
      ?? (byCandidate ? dimensionFields[0]?.name : '')
      ?? '';
  }

  private extractMetric(text: string, fields: BuilderField[], dimension: string, aggregation: IntentAggregation): string {
    if (!fields.length) {
      const match = text.match(/\b(sales|revenue|count)\b/i);
      return match?.[1] ?? '';
    }

    const measureFields = fields.filter(field => this.canUseAsMeasure(field));
    if (aggregation === 'count' && this.isCountByDimensionQuery(text)) {
      const rowCount = this.rowCountField(measureFields);
      if (rowCount) return rowCount.name;
    }

    const mentionedMeasure = this.findMentionedFieldName(text, measureFields);
    if (mentionedMeasure) return mentionedMeasure;

    const fallbackMeasure = measureFields.find(field => field.name !== dimension) ?? measureFields[0];
    if (fallbackMeasure && (/\b(total|sum|avg|average|mean|count|records|rows)\b/i.test(text) || aggregation !== 'count')) {
      return fallbackMeasure.name;
    }

    return '';
  }

  private normalizeAggregationForMetric(aggregation: IntentAggregation, metric: string, fields: BuilderField[], text: string): IntentAggregation {
    if (aggregation !== 'count') return aggregation;
    const metricField = this.findFieldByName(metric, fields);
    if (!metricField || this.isRowCountField(metricField)) return aggregation;
    return metricField.type === 'number' && !this.isCountByDimensionQuery(text) ? 'sum' : aggregation;
  }

  private isCountByDimensionQuery(text: string): boolean {
    return /\b(count|number\s+of|how\s+many)\b/i.test(text) && /\bby\b/i.test(text) && !/\b(sum|total|avg|average|mean)\b/i.test(text);
  }

  private rowCountField(fields: BuilderField[]): BuilderField | null {
    return fields.find(field => this.isRowCountField(field)) ?? null;
  }

  private isRowCountField(field: BuilderField): boolean {
    const normalizedName = this.normalizeFieldText(field.name);
    const normalizedPath = this.normalizeFieldText(field.path ?? '');
    return normalizedName === 'rowcount' || normalizedPath === 'rowcount';
  }

  private findFieldByName(name: string, fields: BuilderField[]): BuilderField | null {
    const normalized = this.normalizeFieldText(name);
    if (!normalized) return null;
    return fields.find(field => this.normalizeFieldText(field.name) === normalized || this.normalizeFieldText(field.path ?? '') === normalized) ?? null;
  }

  private extractByCandidate(text: string): string {
    const match = text.match(/\bby\s+(.+?)(?:\s+as\s+|\s+in\s+|\s+for\s+|\s+where\s+|\s+last\s+|$)/i);
    return (match?.[1] ?? '').replace(/\b(bar|line|pie|chart|graph|table)\b/gi, '').trim();
  }

  private findFieldName(candidate: string, fields: BuilderField[]): string | null {
    const normalized = this.normalizeFieldText(candidate);
    if (!normalized) return null;
    return fields.find(field => this.normalizeFieldText(field.name) === normalized || this.normalizeFieldText(field.path ?? '') === normalized)?.name
      ?? fields.find(field => this.normalizeFieldText(field.name).includes(normalized) || this.normalizeFieldText(field.path ?? '').includes(normalized))?.name
      ?? null;
  }

  private findMentionedFieldName(text: string, fields: BuilderField[]): string | null {
    const normalizedText = this.normalizeFieldText(text);
    return [...fields]
      .sort((left, right) => right.name.length - left.name.length)
      .find(field => {
        const name = this.normalizeFieldText(field.name);
        const path = this.normalizeFieldText(field.path ?? '');
        return !!name && (normalizedText.includes(name) || (!!path && normalizedText.includes(path)));
      })?.name ?? null;
  }

  private canUseAsDimension(field: BuilderField): boolean {
    return field.role === 'dimension' || ['string', 'date', 'boolean'].includes(field.type);
  }

  private canUseAsMeasure(field: BuilderField): boolean {
    return field.role === 'measure' || field.type === 'number';
  }

  private normalizeFieldText(value: string): string {
    return String(value ?? '').trim().toLowerCase().replace(/[\s_.-]+/g, '');
  }

  private extractAggregation(text: string): IntentAggregation {
    if (/\b(avg|average|mean)\b/i.test(text)) return 'avg';
    if (/\b(sum|total|sales|revenue)\b/i.test(text)) return 'sum';
    return 'count';
  }

  private extractTimeRange(text: string): string {
    if (/\blast\s+month\b/i.test(text)) return 'last month';
    if (/\blast\s+year\b/i.test(text)) return 'last year';
    if (/\blast\s+6\s+months\b/i.test(text)) return 'last 6 months';
    return '';
  }

  private extractChartType(text: string): IntentChartType {
    if (/\bbar\b/i.test(text)) return 'bar';
    if (/\bline\b/i.test(text)) return 'line';
    if (/\bpie\b/i.test(text)) return 'pie';
    return 'auto';
  }

  private formatAggregation(aggregation: IntentAggregation): string {
    return aggregation === 'avg' ? 'Average' : aggregation === 'sum' ? 'Sum' : 'Count';
  }

  private formatChartType(chartType: IntentChartType): string {
    return chartType === 'auto' ? 'Auto' : chartType.charAt(0).toUpperCase() + chartType.slice(1);
  }

  private formatTimeRange(timeRange: string | Record<string, unknown>): string {
    return typeof timeRange === 'string' ? timeRange : JSON.stringify(timeRange);
  }
}
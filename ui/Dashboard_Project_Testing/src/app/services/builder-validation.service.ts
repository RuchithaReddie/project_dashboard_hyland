import { Injectable } from '@angular/core';
import { AggregationValidationService } from './aggregation-validation.service';
import { BuilderCompatibilityService } from './builder-compatibility.service';
import { BuilderField, BuilderIssue, FilterOperator, QueryFilter, QueryModel, QueryResultSet } from './dashboard-builder.models';

interface ValidationContext {
  hasDataset: boolean;
  hasRuntimeRows: boolean;
  availableFields: BuilderField[];
  result: QueryResultSet;
  selectedViz: string | null;
  resultStale: boolean;
  committedWidgetCount: number;
  distinctValues: (field: BuilderField) => number;
}

@Injectable({ providedIn: 'root' })
export class BuilderValidationService {
  private readonly maxPreviewLimit = 100;
  private readonly highCardinalityThreshold = 50;

  constructor(private aggregations: AggregationValidationService, private compatibility: BuilderCompatibilityService) {}

  validate(query: QueryModel, context: ValidationContext): BuilderIssue[] {
    const issues: BuilderIssue[] = [];
    const selectedFields = [...query.dimensions, ...query.measures.map(measure => measure.column)];

    if (!context.hasDataset) {
      issues.push(this.issue('error', 'dataset', 'No uploaded dataset is loaded for the Builder.', 'Enterprise BI builders bind every explore/report to a governed dataset before query authoring.'));
    }
    if (context.hasDataset && !context.hasRuntimeRows) {
      issues.push(this.issue('warning', 'dataset', 'The dataset has no preview rows available, so charts may render empty.', 'Tools like Looker and Power BI separate metadata availability from executable row previews and warn when only schema is available.'));
    }
    if (!selectedFields.length) {
      issues.push(this.issue('info', 'query', 'Select at least one dimension or measure to create a query.', 'Enterprise builders guide users from fields to a query contract before enabling preview or save.'));
    }

    query.measures.forEach(measure => {
      if (!this.aggregations.isValid(measure.column, measure.aggregation)) {
        issues.push(this.issue('error', 'aggregation', `${measure.aggregation} is not valid for ${measure.column.name}.`, 'BI tools constrain aggregate functions by datatype to prevent invalid SQL and misleading results.'));
      }
    });

    query.filters.forEach(filter => issues.push(...this.validateFilter(filter)));

    if (query.sort && ![...query.dimensions.map(field => field.name), ...query.measures.map(measure => measure.alias)].includes(query.sort.field)) {
      issues.push(this.issue('error', 'query', `Sort field ${query.sort.field} is not in the result set.`, 'Enterprise tools only allow sorting by projected fields or explicit hidden sort keys.'));
    }
    if (!Number.isFinite(query.limit) || query.limit < 1) {
      issues.push(this.issue('error', 'query', 'Result limit must be at least 1.', 'BI previews require row limits to protect the browser and database.'));
    } else if (query.limit > this.maxPreviewLimit) {
      issues.push(this.issue('warning', 'performance', `Preview limit ${query.limit} may be slow in the browser.`, 'Enterprise BI tools cap previews and push larger extracts to the backend execution layer.'));
    }

    query.dimensions.forEach(field => {
      const cardinality = context.distinctValues(field);
      if (cardinality > this.highCardinalityThreshold) {
        issues.push(this.issue('warning', 'performance', `${field.name} has ${cardinality} distinct values and may create a crowded chart.`, 'Tools like Tableau and Power BI warn on high-cardinality dimensions and recommend filters, Top N, or tables.'));
      }
      if (field.type === 'object' || field.type === 'array') {
        issues.push(this.issue('error', 'query', `${field.name} is ${field.type} metadata and cannot be queried as a scalar field.`, 'Enterprise semantic layers require object and array fields to be flattened or modeled before charting.'));
      }
    });

    if (context.selectedViz) {
      const compatibility = this.compatibility.evaluate(context.selectedViz, query);
      if (!compatibility.allowed) {
        issues.push(this.issue('error', 'visualization', compatibility.reason, 'BI products validate chart grammar before rendering or saving a widget.'));
      }
    }
    if (context.resultStale && context.result.columns.length) {
      issues.push(this.issue('warning', 'state', 'The query changed after preview; rerun View before adding or saving.', 'Enterprise builders track dirty query state so stale visualization results are not saved.'));
    }
    if (context.committedWidgetCount >= 12) {
      issues.push(this.issue('warning', 'performance', 'This dashboard already has many widgets and may load slowly.', 'Enterprise dashboards monitor widget count because each tile can trigger an independent query.'));
    }

    return issues;
  }

  hasBlockingIssues(issues: BuilderIssue[]): boolean {
    return issues.some(issue => issue.severity === 'error');
  }

  private validateFilter(filter: QueryFilter): BuilderIssue[] {
    const issues: BuilderIssue[] = [];
    const needsValue = !['isNull', 'isNotNull'].includes(filter.operator);
    if (needsValue && !String(filter.value ?? '').trim()) {
      issues.push(this.issue('error', 'filter', `Filter on ${filter.column.name} needs a value.`, 'BI filter builders require complete predicates before query execution.'));
    }
    if (filter.operator === 'between' && !String(filter.valueTo ?? '').trim()) {
      issues.push(this.issue('error', 'filter', `Between filter on ${filter.column.name} needs an end value.`, 'Range filters in enterprise tools validate both bounds before SQL generation.'));
    }
    if (this.isNumericOperator(filter.operator) && filter.column.type !== 'number' && filter.column.type !== 'date') {
      issues.push(this.issue('warning', 'filter', `${filter.operator} on ${filter.column.name} may compare text instead of numbers.`, 'Semantic layers usually restrict comparison operators by datatype or apply explicit casting.'));
    }
    if ((filter.operator === 'in' || filter.operator === 'notIn') && String(filter.value ?? '').split(',').filter(item => item.trim()).length < 2) {
      issues.push(this.issue('info', 'filter', `${filter.operator.toUpperCase()} filters work best with comma-separated values.`, 'Enterprise filter UIs expose multi-select controls for set membership filters.'));
    }
    return issues;
  }

  private isNumericOperator(operator: FilterOperator): boolean {
    return ['>', '>=', '<', '<=', 'between'].includes(operator);
  }

  private issue(severity: BuilderIssue['severity'], area: BuilderIssue['area'], message: string, enterprisePattern: string): BuilderIssue {
    return { severity, area, message, enterprisePattern };
  }
}
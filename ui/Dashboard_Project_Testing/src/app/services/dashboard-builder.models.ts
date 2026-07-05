export type BuilderFieldType = 'string' | 'number' | 'date' | 'boolean' | 'object' | 'array';
export type Aggregation = 'none' | 'count' | 'countDistinct' | 'sum' | 'avg' | 'min' | 'max' | 'median' | 'first' | 'last';
export type FilterOperator = '=' | '!=' | '>' | '>=' | '<' | '<=' | 'contains' | 'startsWith' | 'endsWith' | 'between' | 'in' | 'notIn' | 'isNull' | 'isNotNull';
export type FilterJoin = 'AND' | 'OR';
export type SortDirection = 'asc' | 'desc';

export interface BuilderField {
  name: string;
  type: BuilderFieldType;
  index?: number;
  path?: string;
  role?: 'dimension' | 'measure';
  nullable?: boolean;
  isObject?: boolean;
  isArray?: boolean;
}

export interface QueryMeasure {
  column: BuilderField;
  aggregation: Aggregation;
  alias: string;
}

export interface QueryFilter {
  column: BuilderField;
  operator: FilterOperator;
  value: string;
  valueTo?: string;
  join: FilterJoin;
}

export interface QuerySort {
  field: string;
  direction: SortDirection;
}

export interface QueryModel {
  table: string;
  dimensions: BuilderField[];
  measures: QueryMeasure[];
  filters: QueryFilter[];
  sort: QuerySort | null;
  limit: number;
}

export interface CompatibilityResult {
  allowed: boolean;
  reason: string;
}

export interface QueryResultSet {
  columns: string[];
  rows: (string | number)[][];
  sql: string;
  executionTimeMs: number;
}

export type BuilderIssueSeverity = 'error' | 'warning' | 'info';
export type BuilderIssueArea = 'dataset' | 'query' | 'filter' | 'aggregation' | 'visualization' | 'performance' | 'state' | 'save';

export interface BuilderIssue {
  severity: BuilderIssueSeverity;
  area: BuilderIssueArea;
  message: string;
  enterprisePattern: string;
}

export interface ChartRecommendation {
  chartType: string;
  label: string;
  score: number;
  reason: string;
}

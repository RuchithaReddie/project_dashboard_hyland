import { Injectable } from '@angular/core';
import { AggregationValidationService } from './aggregation-validation.service';
import { FilterOperator, QueryFilter, QueryModel, QueryResultSet } from './dashboard-builder.models';
import { SqlGeneratorService } from './sql-generator.service';

type QueryRow = Record<string, string | number>;

@Injectable({ providedIn: 'root' })
export class QueryExecutionService {
  constructor(private aggregations: AggregationValidationService, private sql: SqlGeneratorService) {}

  execute(query: QueryModel, rows: QueryRow[]): QueryResultSet {
    const started = performance.now();
    const filtered = rows.filter(row => this.matchesFilters(row, query.filters));
    const columns = [...query.dimensions.map(field => field.name), ...query.measures.map(measure => measure.alias)];
    const resultRows = query.measures.length ? this.aggregateRows(query, filtered) : this.distinctDimensionRows(query, filtered);
    const sorted = this.sortAndLimit(query, { columns, rows: resultRows });
    return {
      ...sorted,
      sql: this.sql.generate(query),
      executionTimeMs: Math.max(1, Math.round(performance.now() - started))
    };
  }

  private matchesFilters(row: QueryRow, filters: QueryFilter[]): boolean {
    if (!filters.length) return true;
    return filters.reduce((result, filter, index) => {
      const current = this.matchesFilter(row, filter);
      return index === 0 ? current : filter.join === 'OR' ? result || current : result && current;
    }, true);
  }

  private matchesFilter(row: QueryRow, filter: QueryFilter): boolean {
    const actual = row[filter.column.name];
    const expected = filter.value;
    const actualNumber = this.toNumber(actual);
    const expectedNumber = this.toNumber(expected);
    switch (filter.operator) {
      case 'isNull': return actual === '' || actual === null || actual === undefined;
      case 'isNotNull': return actual !== '' && actual !== null && actual !== undefined;
      case 'contains': return String(actual ?? '').toLowerCase().includes(expected.toLowerCase());
      case 'startsWith': return String(actual ?? '').toLowerCase().startsWith(expected.toLowerCase());
      case 'endsWith': return String(actual ?? '').toLowerCase().endsWith(expected.toLowerCase());
      case 'between': return actualNumber !== null && expectedNumber !== null && this.toNumber(filter.valueTo) !== null && actualNumber >= expectedNumber && actualNumber <= this.toNumber(filter.valueTo)!;
      case 'in': return expected.split(',').map(value => value.trim()).includes(String(actual));
      case 'notIn': return !expected.split(',').map(value => value.trim()).includes(String(actual));
      case '=': return actualNumber !== null && expectedNumber !== null ? actualNumber === expectedNumber : String(actual) === expected;
      case '!=': return actualNumber !== null && expectedNumber !== null ? actualNumber !== expectedNumber : String(actual) !== expected;
      case '>': return actualNumber !== null && expectedNumber !== null && actualNumber > expectedNumber;
      case '<': return actualNumber !== null && expectedNumber !== null && actualNumber < expectedNumber;
      case '>=': return actualNumber !== null && expectedNumber !== null && actualNumber >= expectedNumber;
      case '<=': return actualNumber !== null && expectedNumber !== null && actualNumber <= expectedNumber;
    }
  }

  private aggregateRows(query: QueryModel, rows: QueryRow[]): (string | number)[][] {
    if (!query.dimensions.length) {
      return [query.measures.map(measure => this.aggregations.aggregate(rows.map(row => row[measure.column.name]), measure.aggregation)) as (string | number)[]];
    }

    const groups = new Map<string, { dims: (string | number)[]; rows: QueryRow[] }>();
    rows.forEach(row => {
      const dims = query.dimensions.map(dimension => row[dimension.name] ?? '');
      const key = JSON.stringify(dims);
      const group = groups.get(key) ?? { dims, rows: [] };
      group.rows.push(row);
      groups.set(key, group);
    });

    return Array.from(groups.values()).map(group => [
      ...group.dims,
      ...query.measures.map(measure => this.aggregations.aggregate(group.rows.map(row => row[measure.column.name]), measure.aggregation))
    ] as (string | number)[]);
  }

  private distinctDimensionRows(query: QueryModel, rows: QueryRow[]): (string | number)[][] {
    const seen = new Set<string>();
    const output: (string | number)[][] = [];
    rows.forEach(row => {
      const values = query.dimensions.map(dimension => row[dimension.name] ?? '');
      const key = JSON.stringify(values);
      if (seen.has(key)) return;
      seen.add(key);
      output.push(values);
    });
    return output;
  }

  private sortAndLimit(query: QueryModel, result: { columns: string[]; rows: (string | number)[][] }): { columns: string[]; rows: (string | number)[][] } {
    const sortIndex = query.sort ? result.columns.indexOf(query.sort.field) : -1;
    const rows = [...result.rows];
    if (query.sort && sortIndex >= 0) {
      const direction = query.sort.direction === 'asc' ? 1 : -1;
      rows.sort((a, b) => this.compare(a[sortIndex], b[sortIndex]) * direction);
    }
    return { columns: result.columns, rows: rows.slice(0, query.limit) };
  }

  private compare(a: string | number, b: string | number): number {
    const an = this.toNumber(a);
    const bn = this.toNumber(b);
    if (an !== null && bn !== null) return an - bn;
    return String(a).localeCompare(String(b));
  }

  private toNumber(value: unknown): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    const parsed = Number(String(value ?? '').replace(/[$,%\s,]/g, ''));
    return Number.isFinite(parsed) ? parsed : null;
  }
}

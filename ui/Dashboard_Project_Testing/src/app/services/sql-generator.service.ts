import { Injectable } from '@angular/core';
import { FilterOperator, QueryFilter, QueryModel } from './dashboard-builder.models';

@Injectable({ providedIn: 'root' })
export class SqlGeneratorService {
  generate(query: QueryModel): string {
    const dimensions = query.dimensions.map(field => this.ident(field.name));
    const measures = query.measures.map(measure => `${this.aggregationSql(measure.aggregation, measure.column.name)} AS ${this.ident(measure.alias)}`);
    const select = [...dimensions, ...measures].join(',\n  ') || '*';
    const filters = query.filters.filter(filter => this.hasFilterValue(filter)).map((filter, index) => `${index > 0 ? filter.join + ' ' : ''}${this.filterSql(filter)}`);
    const hasAggregatedMeasures = query.measures.some(measure => measure.aggregation !== 'none');
    const rawMeasureFields = query.measures.filter(measure => measure.aggregation === 'none').map(measure => this.ident(measure.column.name));
    const groupByFields = [...dimensions, ...rawMeasureFields];
    const groupBy = hasAggregatedMeasures && groupByFields.length ? `\nGROUP BY ${groupByFields.join(', ')}` : '';
    const orderBy = query.sort ? `\nORDER BY ${this.ident(query.sort.field)} ${query.sort.direction.toUpperCase()}` : '';
    return `SELECT\n  ${select}\nFROM ${this.ident(query.table)}${filters.length ? `\nWHERE ${filters.join('\n  ')}` : ''}${groupBy}${orderBy}\nLIMIT ${query.limit}`;
  }

  private filterSql(filter: QueryFilter): string {
    const field = this.ident(filter.column.name);
    switch (filter.operator) {
      case 'contains': return `${field} LIKE ${this.value('%' + filter.value + '%')}`;
      case 'startsWith': return `${field} LIKE ${this.value(filter.value + '%')}`;
      case 'endsWith': return `${field} LIKE ${this.value('%' + filter.value)}`;
      case 'between': return `${field} BETWEEN ${this.value(filter.value)} AND ${this.value(filter.valueTo ?? '')}`;
      case 'in': return `${field} IN (${this.listValue(filter.value)})`;
      case 'notIn': return `${field} NOT IN (${this.listValue(filter.value)})`;
      case 'isNull': return `${field} IS NULL`;
      case 'isNotNull': return `${field} IS NOT NULL`;
      default: return `${field} ${filter.operator} ${this.value(filter.value)}`;
    }
  }

  private hasFilterValue(filter: QueryFilter): boolean {
    return filter.operator === 'isNull' || filter.operator === 'isNotNull' || filter.value !== '';
  }

  private aggregationSql(aggregation: string, fieldName: string): string {
    const field = this.ident(fieldName);
    if (aggregation === 'none') return field;
    if (aggregation === 'countDistinct') return `COUNT(DISTINCT ${field})`;
    if (aggregation === 'first') return `FIRST(${field})`;
    if (aggregation === 'last') return `LAST(${field})`;
    return `${aggregation.toUpperCase()}(${field})`;
  }

  private listValue(value: string): string {
    return value.split(',').map(item => this.value(item.trim())).join(', ');
  }

  private ident(value: string): string {
    return `[${value.replace(/]/g, ']]')}]`;
  }

  private value(value: string): string {
    return `'${value.replace(/'/g, "''")}'`;
  }
}

import { Injectable } from '@angular/core';
import { Aggregation, BuilderField } from './dashboard-builder.models';

@Injectable({ providedIn: 'root' })
export class AggregationValidationService {
  readonly allAggregations: Aggregation[] = ['sum', 'count', 'countDistinct', 'avg', 'min', 'max', 'median', 'first', 'last', 'none'];

  validAggregations(field: BuilderField): Aggregation[] {
    switch (field.type) {
      case 'number': return ['sum', 'count', 'countDistinct', 'avg', 'min', 'max', 'median', 'first', 'last', 'none'];
      case 'date': return ['count', 'countDistinct', 'min', 'max', 'first', 'last', 'none'];
      case 'string':
        return ['count', 'countDistinct', 'first', 'last', 'none'];
      case 'boolean': return ['count', 'countDistinct', 'first', 'last', 'none'];
      default: return ['count', 'none'];
    }
  }

  isValid(field: BuilderField, aggregation: Aggregation): boolean {
    return this.validAggregations(field).includes(aggregation);
  }

  defaultAggregation(field: BuilderField): Aggregation {
    return field.type === 'number' ? 'sum' : 'count';
  }

  aggregate(values: unknown[], aggregation: Aggregation): number | string {
    const present = values.filter(value => value !== '' && value !== null && value !== undefined);
    const numbers = present.map(value => this.toNumber(value)).filter((value): value is number => value !== null);
    if (aggregation === 'none' || aggregation === 'first') return String(present[0] ?? '');
    if (aggregation === 'last') return String(present[present.length - 1] ?? '');
    if (aggregation === 'count') return present.length;
    if (aggregation === 'countDistinct') return new Set(present.map(value => String(value))).size;
    if ((aggregation === 'min' || aggregation === 'max') && !numbers.length) {
      const sorted = present.map(value => String(value)).sort((a, b) => a.localeCompare(b));
      return aggregation === 'min' ? sorted[0] ?? '' : sorted[sorted.length - 1] ?? '';
    }
    if (!numbers.length) return 0;
    if (aggregation === 'avg') return Math.round(numbers.reduce((sum, value) => sum + value, 0) / numbers.length);
    if (aggregation === 'median') {
      const sorted = [...numbers].sort((a, b) => a - b);
      const middle = Math.floor(sorted.length / 2);
      return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
    }
    if (aggregation === 'min') return Math.min(...numbers);
    if (aggregation === 'max') return Math.max(...numbers);
    return numbers.reduce((sum, value) => sum + value, 0);
  }

  private toNumber(value: unknown): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    const parsed = Number(String(value ?? '').replace(/[$,%\s,]/g, ''));
    return Number.isFinite(parsed) ? parsed : null;
  }
}

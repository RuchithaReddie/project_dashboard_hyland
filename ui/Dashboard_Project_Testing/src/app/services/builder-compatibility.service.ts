import { Injectable } from '@angular/core';
import { BuilderField, CompatibilityResult, QueryModel } from './dashboard-builder.models';

@Injectable({ providedIn: 'root' })
export class BuilderCompatibilityService {
  evaluate(chartType: string, query: QueryModel): CompatibilityResult {
    const dimensions = query.dimensions;
    const measures = query.measures;
    const numericMeasures = measures.filter(measure => measure.column.type === 'number' || measure.aggregation === 'count' || measure.aggregation === 'countDistinct');
    const aggregateMeasures = numericMeasures.filter(measure => !['none', 'first', 'last'].includes(measure.aggregation));
    const dimensionOrDate = dimensions.filter(field => field.type === 'string' || field.type === 'date' || field.type === 'boolean');
    const hasOneDateDimension = dimensions.length === 1 && dimensions[0].type === 'date';
    const total = dimensions.length + measures.length;
    const hasOneDimension = dimensionOrDate.length === 1;
    const hasOneMeasure = numericMeasures.length === 1 && measures.length === 1;
    const hasOneAggregateMeasure = aggregateMeasures.length === 1 && measures.length === 1;
    const hasAggregateMeasure = aggregateMeasures.length >= 1 && aggregateMeasures.length === measures.length;
    const hasTwoAggregateMeasures = aggregateMeasures.length >= 2 && aggregateMeasures.length === measures.length;
    const hasTwoMeasures = numericMeasures.length >= 2 && measures.length >= 2;
    const ok = (allowed: boolean, compatibleReason: string, blockedReason: string): CompatibilityResult => ({ allowed, reason: allowed ? compatibleReason : blockedReason });

    if (!total) return { allowed: false, reason: 'Build a query first.' };
    switch (chartType) {
      case 'kpi': return dimensions.length > 0
        ? { allowed: false, reason: 'Remove dimensions first.' }
        : ok(hasOneAggregateMeasure, 'One aggregated Measure', 'Needs one aggregated Measure such as SUM, AVG, COUNT, MIN, or MAX.');
      case 'bar': return ok(hasOneDimension && hasAggregateMeasure, 'One Dimension + aggregated Measure', 'Needs one Dimension and at least one aggregated Measure.');
      case 'hbar': return ok(hasOneDimension && hasAggregateMeasure, 'One Dimension + aggregated Measure', 'Needs one Dimension and at least one aggregated Measure.');
      case 'stacked': return ok(hasOneDimension && hasTwoAggregateMeasures, 'One Dimension + two aggregated Measures', 'Needs one Dimension and two aggregated Measures.');
      case 'line': return ok(hasOneDimension && hasAggregateMeasure, 'One Dimension/Date + aggregated Measure', 'Needs one Dimension or Date and at least one aggregated Measure.');
      case 'area': return ok(hasOneDateDimension && hasAggregateMeasure, 'One Date + aggregated Measure', 'Needs one Date field and at least one aggregated Measure.');
      case 'pie': return ok(hasOneDimension && hasOneAggregateMeasure, 'One Dimension + one aggregated Measure', 'Needs exactly one Dimension and one aggregated Measure.');
      case 'donut': return ok(hasOneDimension && hasOneAggregateMeasure, 'One Dimension + one aggregated Measure', 'Needs exactly one Dimension and one aggregated Measure.');
      case 'scatter': return ok(dimensions.length === 0 && hasTwoAggregateMeasures && measures.length === 2, 'Two aggregated Measures', 'Needs exactly two aggregated Measures and no Dimensions.');
      case 'radar': return ok(hasOneDimension && hasTwoAggregateMeasures, 'One Dimension + two aggregated Measures', 'Needs one Dimension and at least two aggregated Measures.');
      case 'polar': return ok(hasOneDimension && hasOneAggregateMeasure, 'One Dimension + one aggregated Measure', 'Needs exactly one Dimension and one aggregated Measure.');
      case 'table': return { allowed: true, reason: 'Any selected fields' };
      default: return { allowed: false, reason: 'Unknown visualization.' };
    }
  }

  compatibleCharts(field: BuilderField): string[] {
    if (field.type === 'number') return ['KPI', 'Bar Chart', 'Line Chart', 'Scatter', 'Table'];
    if (field.type === 'date') return ['Line Chart', 'Area Chart', 'Bar Chart', 'Table'];
    if (field.type === 'object' || field.type === 'array') return ['Table'];
    return ['Bar Chart', 'Pie Chart', 'Donut', 'Table'];
  }
}

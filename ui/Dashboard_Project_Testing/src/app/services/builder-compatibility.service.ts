import { Injectable } from '@angular/core';
import { BuilderField, CompatibilityResult, QueryModel } from './dashboard-builder.models';

@Injectable({ providedIn: 'root' })
export class BuilderCompatibilityService {
  evaluate(chartType: string, query: QueryModel): CompatibilityResult {
    const dimensions = query.dimensions;
    const measures = query.measures;
    const numericMeasures = measures.filter(measure => measure.column.type === 'number' || measure.aggregation === 'count' || measure.aggregation === 'countDistinct');
    const dimensionOrDate = dimensions.filter(field => field.type === 'string' || field.type === 'date' || field.type === 'boolean');
    const total = dimensions.length + measures.length;
    const hasOneDimension = dimensionOrDate.length === 1;
    const hasOneMeasure = numericMeasures.length === 1 && measures.length === 1;
    const hasTwoMeasures = numericMeasures.length >= 2 && measures.length >= 2;
    const ok = (allowed: boolean, compatibleReason: string, blockedReason: string): CompatibilityResult => ({ allowed, reason: allowed ? compatibleReason : blockedReason });

    if (!total) return { allowed: false, reason: 'Build a query first.' };
    switch (chartType) {
      case 'kpi': return dimensions.length > 0
        ? { allowed: false, reason: 'Remove dimensions first.' }
        : ok(hasOneMeasure, 'One Measure', 'Needs exactly one Measure.');
      case 'bar': return ok(hasOneDimension && numericMeasures.length >= 1, 'One Dimension + One Measure', 'Needs one Dimension and one Measure.');
      case 'hbar': return ok(hasOneDimension && numericMeasures.length >= 1, 'One Dimension + One Measure', 'Needs one Dimension and one Measure.');
      case 'stacked': return ok(hasOneDimension && hasTwoMeasures, 'One Dimension + Two Measures', 'Needs one Dimension and two Measures.');
      case 'line': return ok(hasOneDimension && numericMeasures.length >= 1, 'One Dimension/Date + One Measure', 'Needs one Dimension or Date and one Measure.');
      case 'area': return ok(hasOneDimension && numericMeasures.length >= 1, 'One Dimension/Date + One Measure', 'Needs one Dimension or Date and one Measure.');
      case 'pie': return ok(hasOneDimension && hasOneMeasure, 'One Dimension + One Measure', 'Needs exactly one Dimension and one Measure.');
      case 'donut': return ok(hasOneDimension && hasOneMeasure, 'One Dimension + One Measure', 'Needs exactly one Dimension and one Measure.');
      case 'scatter': return ok(dimensions.length === 0 && hasTwoMeasures, 'Two Numeric Measures', 'Needs two numeric Measures and no Dimensions.');
      case 'radar': return ok(hasOneDimension && hasTwoMeasures, 'One Dimension + Two Measures', 'Needs one Dimension and two Measures.');
      case 'polar': return ok(hasOneDimension && hasOneMeasure, 'One Dimension + One Measure', 'Needs one Dimension and one Measure.');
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

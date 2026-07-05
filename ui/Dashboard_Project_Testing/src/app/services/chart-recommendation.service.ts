import { Injectable } from '@angular/core';
import { BuilderCompatibilityService } from './builder-compatibility.service';
import { ChartRecommendation, QueryModel, QueryResultSet } from './dashboard-builder.models';

interface ChartOption { key: string; label: string; }

@Injectable({ providedIn: 'root' })
export class ChartRecommendationService {
  constructor(private compatibility: BuilderCompatibilityService) {}

  recommend(query: QueryModel, options: ChartOption[], result: QueryResultSet): ChartRecommendation[] {
    const dimensions = query.dimensions;
    const measures = query.measures;
    const firstDimensionType = dimensions[0]?.type;
    const rowCount = result.rows.length;

    return options
      .map(option => {
        const compatibility = this.compatibility.evaluate(option.key, query);
        if (!compatibility.allowed) return null;
        let score = 50;
        const reasons: string[] = [];
        if (option.key === 'kpi' && !dimensions.length && measures.length === 1) { score += 35; reasons.push('single headline metric'); }
        if ((option.key === 'line' || option.key === 'area') && firstDimensionType === 'date') { score += 30; reasons.push('date trend'); }
        if ((option.key === 'bar' || option.key === 'hbar') && dimensions.length === 1 && measures.length >= 1) { score += 22; reasons.push('category comparison'); }
        if (option.key === 'hbar' && rowCount > 8) { score += 10; reasons.push('readable ranked labels'); }
        if ((option.key === 'pie' || option.key === 'donut' || option.key === 'polar') && rowCount <= 6 && measures.length === 1) { score += 18; reasons.push('small part-to-whole set'); }
        if (option.key === 'table' && (rowCount > 25 || dimensions.length > 2)) { score += 20; reasons.push('dense result set'); }
        if (option.key === 'scatter' && measures.length === 2 && !dimensions.length) { score += 28; reasons.push('two-measure relationship'); }
        if ((option.key === 'pie' || option.key === 'donut') && rowCount > 8) { score -= 25; reasons.push('many slices'); }
        return { chartType: option.key, label: option.label, score, reason: reasons.join(', ') || 'matches the current query shape' };
      })
      .filter((item): item is ChartRecommendation => !!item)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
  }
}
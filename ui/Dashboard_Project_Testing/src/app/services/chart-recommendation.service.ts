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
        if (option.key === 'line' && firstDimensionType === 'date') { score += measures.length > 1 ? 34 : 38; reasons.push(measures.length > 1 ? 'multi-measure date trend' : 'date trend'); }
        if (option.key === 'line' && firstDimensionType !== 'date') { score -= 10; reasons.push('line works best with ordered dimensions'); }
        if (option.key === 'area' && firstDimensionType === 'date') { score += measures.length === 1 ? 32 : 24; reasons.push(measures.length === 1 ? 'date trend with volume' : 'multi-measure volume trend'); }
        if (option.key === 'bar' && dimensions.length === 1 && measures.length >= 1 && firstDimensionType !== 'date') { score += rowCount > 8 ? 12 : 26; reasons.push(rowCount > 8 ? 'category comparison' : 'compact category comparison'); }
        if (option.key === 'bar' && firstDimensionType === 'date') { score -= 12; reasons.push('date fields usually read better as trends'); }
        if (option.key === 'hbar' && dimensions.length === 1 && measures.length >= 1 && firstDimensionType !== 'date') { score += rowCount > 8 ? 30 : 18; reasons.push(rowCount > 8 ? 'readable ranked labels' : 'category comparison'); }
        if (option.key === 'stacked' && dimensions.length === 1 && measures.length >= 2 && firstDimensionType !== 'date') { score += rowCount <= 10 ? 30 : 18; reasons.push(rowCount <= 10 ? 'compare category composition' : 'multi-measure category composition'); }
        if (option.key === 'stacked' && firstDimensionType === 'date') { score -= 8; reasons.push('date composition may read better as trend'); }
        if (option.key === 'pie' && rowCount > 0 && rowCount <= 6 && measures.length === 1 && firstDimensionType !== 'date') { score += 24; reasons.push('small part-to-whole set'); }
        if (option.key === 'pie' && firstDimensionType === 'date') { score -= 18; reasons.push('date values are not ideal pie slices'); }
        if (option.key === 'donut' && rowCount > 0 && rowCount <= 6 && measures.length === 1 && firstDimensionType !== 'date') { score += 22; reasons.push('small part-to-whole set with total emphasis'); }
        if (option.key === 'donut' && firstDimensionType === 'date') { score -= 18; reasons.push('date values are not ideal donut slices'); }
        if (option.key === 'polar' && rowCount > 0 && rowCount <= 6 && measures.length === 1 && firstDimensionType !== 'date') { score += 18; reasons.push('small proportional magnitude set'); }
        if (option.key === 'polar' && firstDimensionType === 'date') { score -= 18; reasons.push('date values are not ideal polar segments'); }
        if (option.key === 'radar' && rowCount > 0 && rowCount <= 8 && measures.length >= 2 && firstDimensionType !== 'date') { score += 24; reasons.push('compare multiple measures across few categories'); }
        if (option.key === 'radar' && rowCount > 8) { score -= 20; reasons.push('too many axes for radar'); }
        if (option.key === 'radar' && firstDimensionType === 'date') { score -= 18; reasons.push('date trends are better as line charts'); }
        if (option.key === 'table' && (rowCount > 25 || dimensions.length > 2)) { score += 20; reasons.push('dense result set'); }
        if (option.key === 'scatter' && measures.length === 2 && !dimensions.length) { score += 30; reasons.push('two aggregated measures relationship'); }
        if ((option.key === 'pie' || option.key === 'donut') && rowCount > 8) { score -= 25; reasons.push('many slices'); }
        return { chartType: option.key, label: option.label, score, reason: reasons.join(', ') || 'matches the current query shape' };
      })
      .filter((item): item is ChartRecommendation => !!item)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
  }
}
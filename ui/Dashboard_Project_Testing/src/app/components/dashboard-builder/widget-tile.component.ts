import { Component, Input, Output, EventEmitter, ViewChild, ElementRef, AfterViewInit, OnChanges, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Chart, registerables } from 'chart.js';

Chart.register(...registerables);

export interface Series { label: string; data: number[]; }

export interface WidgetSpec {
  id: number;
  viz: string;
  title: string;
  chartType: 'bar' | 'line' | 'doughnut' | 'pie' | 'radar' | 'polarArea' | 'scatter' | null;
  labels: string[];
  datasets: Series[];
  points?: { x: number; y: number }[];
  primary: string;
  fill: boolean;
  multiColor: boolean;
  radial: boolean;
  indexAxis: 'x' | 'y';
  showLegend: boolean;
  legendPosition?: string;
  stacked?: boolean;
  queryModel?: unknown;
  sql?: string;
  executionTimeMs?: number;
  rowCount?: number;
  layout?: { x: number; y: number; width: number; height: number };
  kpiTotal?: number;
  kpiLabel?: string;
  kpiCaption?: string;
  tableColumns?: string[];
  tableRows?: (string | number)[][];
  showLabels?: boolean;
  showAxisTitles?: boolean;
  xAxisTitle?: string;
  yAxisTitle?: string;
  datasetName?: string;
  chartLabel?: string;
}

const PALETTE = ['#2563eb', '#f97316', '#10b981', '#eab308', '#ef4444', '#0ea5e9', '#8b5cf6', '#64748b'];

@Component({
  selector: 'app-widget-tile',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="tile">
      <div class="tile-head">
        <div>
          <span class="tile-title">{{ spec.title }}</span>
          <div class="tile-meta"><span>{{ spec.datasetName || 'Dataset' }}</span><span>{{ spec.chartLabel || spec.viz }}</span></div>
        </div>
        <button class="tile-remove" (click)="remove.emit()" title="Remove widget">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="tile-body">
        <div class="tile-chart" *ngIf="spec.chartType"><canvas #cv></canvas></div>

        <div class="tile-note" *ngIf="hasSingleCategory()">
          Only one category is available for this dimension. Choose a field with more different values to compare bars or slices.
        </div>

        <div class="tile-kpi" *ngIf="spec.viz === 'kpi'">
          <div class="tk-num">{{ spec.kpiTotal | number }}</div>
          <div class="tk-cap">{{ spec.kpiLabel }}</div>
          <div class="tk-context" *ngIf="spec.kpiCaption">{{ spec.kpiCaption }}</div>
        </div>

        <div class="tile-table" *ngIf="spec.viz === 'table'">
          <div class="table-summary">{{ spec.tableRows?.length || 0 | number }} rows · {{ spec.tableColumns?.length || 0 }} columns</div>
          <table>
            <thead><tr><th *ngFor="let c of spec.tableColumns" [title]="c">{{ c }}</th></tr></thead>
            <tbody>
              <tr *ngFor="let r of spec.tableRows"><td *ngFor="let cell of r" [class.numeric]="isNumericCell(cell)" [title]="cellTitle(cell)">{{ formatCell(cell) }}</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .tile { background: white; border: 1px solid #e8ebf2; border-radius: 12px; padding: 16px; height: 260px; min-width: 0; display: flex; flex-direction: column; overflow: hidden; }
    .tile-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
    .tile-title { font-size: 13px; font-weight: 700; color: #0f172a; }
    .tile-meta { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 4px; }
    .tile-meta span { border: 1px solid #e2e8f0; background: #f8fafc; color: #64748b; border-radius: 999px; padding: 3px 7px; font-size: 10px; font-weight: 800; }
    .tile-remove { width: 26px; height: 26px; border: none; background: none; color: #cbd5e1; border-radius: 7px; cursor: pointer; display: flex; align-items: center; justify-content: center; }
    .tile-remove:hover { background: #fef2f2; color: #ef4444; }
    .tile-body { flex: 1; min-height: 0; min-width: 0; position: relative; }
    .tile-chart { position: absolute; inset: 0; min-width: 0; min-height: 0; }
    .tile-chart canvas { display: block; max-width: 100%; max-height: 100%; }
    .tile-note { position: absolute; left: 10px; right: 10px; bottom: 6px; z-index: 2; border: 1px solid #fed7aa; background: #fff7ed; color: #9a3412; border-radius: 8px; padding: 6px 8px; font-size: 10px; font-weight: 800; text-align: center; }
    .tile-kpi { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; }
    .tk-num { font-size: 40px; font-weight: 800; color: #0f172a; letter-spacing: -0.5px; }
    .tk-cap { font-size: 12px; color: #94a3b8; text-transform: capitalize; margin-top: 2px; }
    .tk-context { font-size: 11px; color: #64748b; font-weight: 700; margin-top: 10px; text-align: center; }
    .tile-table { height: 100%; overflow: auto; border: 1px solid #eef1f6; border-radius: 9px; }
    .table-summary { position: sticky; top: 0; z-index: 2; background: #f8fafc; border-bottom: 1px solid #eef1f6; color: #64748b; font-size: 10px; font-weight: 800; padding: 7px 10px; text-transform: uppercase; }
    .tile-table table { width: 100%; min-width: max-content; border-collapse: collapse; }
    .tile-table th { text-align: left; padding: 7px 10px; font-size: 10px; font-weight: 800; color: #475569; text-transform: uppercase; border-bottom: 1px solid #eef1f6; position: sticky; top: 29px; background: white; z-index: 1; max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .tile-table td { padding: 7px 10px; font-size: 12px; color: #334155; border-bottom: 1px solid #f4f6fb; white-space: nowrap; max-width: 220px; overflow: hidden; text-overflow: ellipsis; }
    .tile-table td.numeric { text-align: right; font-variant-numeric: tabular-nums; color: #0f172a; }
    .tile-table tbody tr:nth-child(even) { background: #fbfcfe; }
  `]
})
export class WidgetTileComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() spec!: WidgetSpec;
  @Output() remove = new EventEmitter<void>();
  @ViewChild('cv') canvas?: ElementRef<HTMLCanvasElement>;
  private chart?: Chart;

  ngAfterViewInit() { setTimeout(() => this.render(), 0); }
  ngOnChanges() { setTimeout(() => this.render(), 0); }
  ngOnDestroy() { this.chart?.destroy(); }

  private render() {
    if (!this.spec.chartType || !this.canvas) return;
    this.chart?.destroy();
    this.chart = new Chart(this.canvas.nativeElement.getContext('2d')!, buildChartConfig(this.spec, true));
  }

  isNumericCell(value: string | number): boolean {
    return typeof value === 'number' || (value !== '' && Number.isFinite(Number(String(value).replace(/[$,%\s,]/g, ''))));
  }

  formatCell(value: string | number): string {
    if (!this.isNumericCell(value)) return String(value ?? '');
    const text = String(value);
    const numeric = Number(text.replace(/[$,%\s,]/g, ''));
    if (!Number.isFinite(numeric)) return text;
    return numeric.toLocaleString(undefined, { maximumFractionDigits: 2 });
  }

  cellTitle(value: string | number): string {
    return String(value ?? '');
  }

  hasSingleCategory(): boolean {
    return !!this.spec.chartType && this.spec.chartType !== 'scatter' && this.spec.labels.length === 1;
  }
}

/** Shared Chart.js config builder — used by tiles and the builder preview. */
export function buildChartConfig(s: WidgetSpec, compact: boolean): any {
  const fontSize = compact ? 10 : 11;
  const pointSize = compact ? 3 : 4;
  const variant = s.viz;
  let data: any;

  if (s.chartType === 'scatter') {
    data = { datasets: [{ label: s.datasets[0]?.label ?? '', data: s.points ?? [], backgroundColor: s.primary, borderColor: s.primary, pointRadius: compact ? 5 : 7, pointHoverRadius: compact ? 7 : 9 }] };
  } else if (s.multiColor) {
    // pie / doughnut / polar — one series, many colours
    const palette = variant === 'polar' ? PALETTE.map(color => color + 'bf') : PALETTE;
    data = { labels: s.labels, datasets: [{ data: s.datasets[0]?.data ?? [], backgroundColor: palette, borderColor: '#fff', borderWidth: variant === 'polar' ? 1 : 2, hoverOffset: variant === 'pie' || variant === 'donut' ? 8 : 0 }] };
  } else {
    // bar / line / area / radar — one dataset per measure
    data = {
      labels: s.labels,
      datasets: s.datasets.map((d, i) => {
        const c = PALETTE[i % PALETTE.length];
        const isArea = variant === 'area';
        const isStacked = variant === 'stacked';
        const isHbar = variant === 'hbar';
        const isRadar = variant === 'radar';
        return {
          label: d.label,
          data: d.data,
          backgroundColor: isArea || isRadar ? c + '35' : c,
          borderColor: c,
          borderWidth: (s.chartType === 'line' || s.chartType === 'radar') ? 2.5 : isStacked ? 1 : 0,
          fill: isArea ? true : isRadar ? 'origin' : false,
          tension: s.chartType === 'line' ? (isArea ? 0.42 : 0.18) : 0.4,
          pointRadius: s.chartType === 'line' ? (isArea ? Math.max(1, pointSize - 1) : pointSize) : s.chartType === 'radar' ? pointSize : 0,
          pointHoverRadius: s.chartType === 'line' ? pointSize + 2 : undefined,
          borderRadius: s.chartType === 'bar' ? (isStacked ? 2 : compact ? 5 : 6) : 0,
          barThickness: isHbar ? (compact ? 10 : 14) : undefined,
          maxBarThickness: isHbar ? 18 : undefined
        };
      })
    };
  }

  const showLegend = s.showLegend;
  const legendPosition = (s.legendPosition ?? 'bottom').toLowerCase();
  const cartesian = s.chartType === 'bar' || s.chartType === 'line';
  const pieLike = s.chartType === 'pie' || s.chartType === 'doughnut' || s.chartType === 'polarArea';
  const scatter = s.chartType === 'scatter';
  const categoryAxis = {
    stacked: !!s.stacked,
    title: { display: !!s.showAxisTitles, text: s.xAxisTitle ?? '' },
    grid: { display: false },
    ticks: { font: { size: fontSize }, color: '#94a3b8', maxRotation: s.chartType === 'line' ? 35 : 50 }
  };
  const valueAxis = {
    beginAtZero: true,
    stacked: !!s.stacked,
    title: { display: !!s.showAxisTitles, text: s.yAxisTitle ?? '' },
    grid: { color: '#f1f5f9' },
    ticks: { font: { size: fontSize }, color: '#94a3b8' }
  };
  const cartesianScales = s.chartType === 'bar' && s.indexAxis === 'y'
    ? {
        x: valueAxis,
        y: {
          ...categoryAxis,
          title: { display: !!s.showAxisTitles, text: s.xAxisTitle ?? '' },
          ticks: {
            ...categoryAxis.ticks,
            autoSkip: false,
            callback(this: any, value: string | number) {
              const label = String(this.getLabelForValue?.(value) ?? value);
              return label.length > 28 ? `${label.slice(0, 25)}...` : label;
            }
          }
        }
      }
    : { y: valueAxis, x: categoryAxis };

  return {
    type: s.chartType,
    data,
    options: {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: s.indexAxis,
      cutout: s.chartType === 'doughnut' ? '68%' : undefined,
      spacing: s.chartType === 'doughnut' ? 4 : s.chartType === 'pie' ? 1 : undefined,
      plugins: {
        legend: { display: showLegend, position: legendPosition, labels: { usePointStyle: true, boxWidth: 8, font: { size: fontSize } } },
        tooltip: scatter ? {
          callbacks: {
            label(context: any) {
              const point = context.raw ?? {};
              const xLabel = s.xAxisTitle || 'X';
              const yLabel = s.yAxisTitle || 'Y';
              return `${xLabel}: ${Number(point.x ?? 0).toLocaleString()} · ${yLabel}: ${Number(point.y ?? 0).toLocaleString()}`;
            }
          }
        } : pieLike ? {
          callbacks: {
            label(context: any) {
              const values = context.dataset.data as number[];
              const total = values.reduce((sum, value) => sum + Number(value || 0), 0);
              const value = Number(context.raw || 0);
              const percent = total ? Math.round((value / total) * 100) : 0;
              return `${context.label}: ${value.toLocaleString()} (${percent}%)`;
            }
          }
        } : undefined
      },
      scales: s.chartType === 'scatter'
        ? { x: { type: 'linear', position: 'bottom', title: { display: !!s.showAxisTitles, text: s.xAxisTitle ?? '' }, grid: { color: '#f1f5f9' }, ticks: { font: { size: fontSize }, color: '#94a3b8' } }, y: { title: { display: !!s.showAxisTitles, text: s.yAxisTitle ?? '' }, grid: { color: '#f1f5f9' }, ticks: { font: { size: fontSize }, color: '#94a3b8' } } }
        : cartesian
          ? cartesianScales
          : s.chartType === 'polarArea'
            ? { r: { beginAtZero: true, grid: { color: '#e2e8f0' }, angleLines: { color: '#e2e8f0' }, ticks: { display: !compact, backdropColor: 'transparent', color: '#94a3b8', font: { size: fontSize } } } }
          : s.chartType === 'radar'
            ? { r: { beginAtZero: true, grid: { color: '#e2e8f0' }, angleLines: { color: '#cbd5e1' }, pointLabels: { color: '#475569', font: { size: fontSize } }, ticks: { display: !compact, backdropColor: 'transparent', color: '#94a3b8', font: { size: fontSize } } } }
          : {}
    }
  };
}

import { buildChartConfig, WidgetSpec } from './widget-tile.component';

function baseSpec(overrides: Partial<WidgetSpec>): WidgetSpec {
  return {
    id: 1,
    viz: 'bar',
    title: 'Preview',
    chartType: 'bar',
    labels: ['A', 'B'],
    datasets: [{ label: 'Amount', data: [10, 20] }],
    primary: '#2563eb',
    fill: false,
    multiColor: false,
    radial: false,
    indexAxis: 'x',
    showLegend: true,
    ...overrides
  };
}

describe('buildChartConfig chart variants', () => {
  it('renders horizontal bar as a y-axis bar with hbar-specific thickness', () => {
    const config = buildChartConfig(baseSpec({ viz: 'hbar', indexAxis: 'y' }), false);

    expect(config.type).toBe('bar');
    expect(config.options.indexAxis).toBe('y');
    expect(config.data.datasets[0].barThickness).toBe(14);
  });

  it('renders donut as a doughnut chart with a distinct center cutout', () => {
    const config = buildChartConfig(baseSpec({ viz: 'donut', chartType: 'doughnut', multiColor: true }), false);

    expect(config.type).toBe('doughnut');
    expect(config.options.cutout).toBe('68%');
    expect(config.options.spacing).toBe(4);
  });
});
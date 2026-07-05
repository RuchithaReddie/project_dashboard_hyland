import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { BarChartWidgetComponent } from './bar-chart-widget.component';
import { AggregatedData, Widget } from '../types/dashboard.types';

describe('BarChartWidgetComponent', () => {
  let fixture: ComponentFixture<BarChartWidgetComponent>;
  let component: BarChartWidgetComponent;

  const widget: Widget = {
    id: 'sales-by-region',
    type: 'chart',
    title: 'Sales by Region',
    config: {
      type: 'bar',
      title: 'Sales by Region',
      xAxisField: 'region',
      yAxisField: 'sales'
    }
  };

  const chartData: AggregatedData = {
    groupBy: ['region'],
    aggregations: [
      { region: 'East', sales: 120 },
      { region: 'West', sales: 90 }
    ]
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BarChartWidgetComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(BarChartWidgetComponent);
    component = fixture.componentInstance;
  });

  it('should display a chart for a user-selected bar chart widget with data', () => {
    component.widget = widget;
    component.data = chartData;

    fixture.detectChanges();

    expect(component.chartData.labels).toEqual(['East', 'West']);
    expect(component.chartData.datasets[0].data).toEqual([120, 90]);
    expect(fixture.debugElement.query(By.css('canvas[baseChart]'))).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('Sales by Region');
  });
});
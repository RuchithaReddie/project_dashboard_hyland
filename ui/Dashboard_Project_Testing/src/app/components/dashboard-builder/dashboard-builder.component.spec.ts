import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { DashboardBuilderComponent } from './dashboard-builder.component';
import { DataTable } from '../../models';
import { DashboardWorkspaceService } from '../../services/dashboard-workspace.service';
import { DatasetDetails, DatasetFieldResponse, UploadService } from '../../services/upload.service';

class MockUploadService {
  private readonly testTable: DataTable = {
    name: 'Generic Mixed Dataset',
    columns: ['Category A', 'Category B', 'Period Label', 'Metric Currency', 'Metric Amount', 'Metric Count', 'Group Label'],
    types: ['text', 'text', 'text', 'money', 'money', 'num', 'text'],
    rows: [
      ['Alpha', 'One', 'P1', 124000, 31000, 186, 'Large'],
      ['Alpha', 'Two', 'P2', 138500, 36200, 204, 'Large'],
      ['Beta', 'One', 'P1', 98000, 21400, 151, 'Medium'],
      ['Gamma', 'Two', 'P1', 151200, 42750, 219, 'Large']
    ]
  };

  tables: DataTable[] = [];
  fileName = 'generic-mixed-dataset.json';
  datasetDetails: DatasetDetails | null = null;
  datasetFields: DatasetFieldResponse[] = [];
  selectedDatasetId: number | null = null;

  get hasData(): boolean { return this.tables.length > 0; }

  async ensureDatasetLoaded(): Promise<DataTable[]> {
    this.tables = [{
      ...this.testTable,
      columns: [...this.testTable.columns],
      types: [...this.testTable.types],
      rows: this.testTable.rows.map(row => [...row])
    }];
    this.datasetDetails = {
      id: 0,
      name: this.testTable.name,
      originalFileName: this.fileName,
      status: 'TEST',
      uploadedBy: 'test-user',
      uploadedAt: new Date('2026-01-01T00:00:00.000Z').toISOString(),
      lastAccessedAt: new Date('2026-01-01T00:00:00.000Z').toISOString()
    };
    this.datasetFields = this.testTable.columns.map((column, index) => ({
      fieldName: column,
      fieldPath: column,
      dataType: this.testTable.types[index] === 'num' || this.testTable.types[index] === 'money' ? 'NUMBER' : 'STRING',
      role: this.testTable.types[index] === 'num' || this.testTable.types[index] === 'money' ? 'measure' : 'dimension',
      isNullable: false
    }));
    return this.tables;
  }
}

describe('DashboardBuilderComponent', () => {
  let fixture: ComponentFixture<DashboardBuilderComponent>;
  let component: DashboardBuilderComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DashboardBuilderComponent],
      providers: [
        provideRouter([]),
        { provide: UploadService, useClass: MockUploadService },
        {
          provide: DashboardWorkspaceService,
          useValue: {
            getDraftWidgets: () => [],
            setDraftWidgets: jasmine.createSpy('setDraftWidgets')
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(DashboardBuilderComponent);
    component = fixture.componentInstance;
  });

  it('loads a selectable mixed dataset and renders a filtered chart preview', async () => {
    await component.ngOnInit();
    fixture.detectChanges();

    expect(component.availableColumns.map(column => column.name)).toContain('Category A');
    expect(component.availableColumns.map(column => column.name)).toContain('Metric Currency');
    expect(component.queryModel.dimensions.length).toBe(1);
    expect(component.queryModel.measures.length).toBe(1);
    expect(component.selectedViz).toBe('bar');
    expect(component.resultSet.columns).toEqual([
      component.queryModel.dimensions[0].name,
      component.queryModel.measures[0].alias
    ]);
    expect(component.resultSet.rows.length).toBeGreaterThan(0);

    const dimensionName = component.queryModel.dimensions[0].name;
    const measureAlias = component.queryModel.measures[0].alias;
    const firstDimensionValue = String(component.resultSet.rows[0][0]);
    const expectedFilteredRows = component.resultSet.rows.filter(row => row[0] === firstDimensionValue);

    component.addFilter();
    component.queryModel.filters[0].value = firstDimensionValue;
    component.markQueryDirty();
    fixture.detectChanges();

    expect(component.queryModel.filters[0].column.name).toBe(dimensionName);
    expect(component.resultSet.columns).toEqual([dimensionName, measureAlias]);
    expect(component.resultSet.rows).toEqual(expectedFilteredRows);
    expect(component.canAddCurrentWidget()).toBeTrue();
    expect(fixture.debugElement.query(By.css('.chart-wrap canvas'))).toBeTruthy();
    expect(fixture.debugElement.query(By.css('.add-widget')).nativeElement.disabled).toBeFalse();
  });
});
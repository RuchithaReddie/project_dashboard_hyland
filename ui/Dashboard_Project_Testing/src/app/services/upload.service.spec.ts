import { HttpClient } from '@angular/common/http';
import { DatasetSummary, UploadService } from './upload.service';

class FailingDatasetUploadService extends UploadService {
  constructor() {
    super({} as HttpClient);
  }

  override async refreshDatasets(): Promise<DatasetSummary[]> {
    this.datasets = [{
      id: 42,
      name: 'Timed Out Dataset',
      originalFileName: 'timed-out.json',
      status: 'READY',
      uploadedBy: 'test-user',
      uploadedAt: '2026-01-01T00:00:00.000Z',
      lastAccessedAt: '2026-01-01T00:00:00.000Z'
    }];
    this.selectedDatasetId = 42;
    return this.datasets;
  }

  override async loadDataset(): Promise<never> {
    throw new Error('Backend timed out');
  }
}

describe('UploadService', () => {
  it('falls back to demo data when the selected backend dataset cannot load', async () => {
    const service = new FailingDatasetUploadService();

    const tables = await service.ensureDatasetLoaded();

    expect(tables.length).toBe(1);
    expect(tables[0].name).toBe('Sales Performance Demo');
    expect(tables[0].columns).toContain('Region');
    expect(tables[0].columns).toContain('Sales');
    expect(tables[0].rows.length).toBeGreaterThan(0);
    expect(service.hasData).toBeTrue();
    expect(service.datasetDetails?.status).toBe('DEMO');
    expect(service.selectedDatasetId).toBeNull();
  });
});
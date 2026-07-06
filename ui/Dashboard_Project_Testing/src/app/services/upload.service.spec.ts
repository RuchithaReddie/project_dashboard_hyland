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
  it('does not replace backend dataset failures with static demo data', async () => {
    const service = new FailingDatasetUploadService();

    await expectAsync(service.ensureDatasetLoaded()).toBeRejectedWithError('Backend timed out');

    expect(service.hasData).toBeFalse();
    expect(service.datasetDetails).toBeNull();
    expect(service.selectedDatasetId).toBe(42);
  });
});
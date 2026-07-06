import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { DataTable } from '../models';

type Cell = string | number;

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  timestamp: string;
}

interface PageResponse<T> {
  content: T[];
}

export interface DatasetSummary {
  id: number;
  name: string;
  originalFileName: string;
  createdAt?: string;
  updatedAt?: string;
  status: string;
  uploadedBy: string;
  uploadedAt: string;
  lastAccessedAt: string;
}

export interface DatasetDetails extends DatasetSummary {
  schemaHash?: string;
  datasetSize?: number;
}

export interface DashboardSummary {
  dashboardId: number;
  dashboardName: string;
  datasetId: number;
  createdAt: string;
  updatedAt: string;
}

interface UploadDatasetResponse {
  datasetId: number;
  datasetName: string;
  uploadedAt: string;
  schemaHash: string;
  status: string;
}

export interface DatasetFieldResponse {
  id?: number;
  fieldName: string;
  fieldPath: string;
  dataType: string;
  role?: string;
  aggregation?: string;
  isArray?: boolean;
  isObject?: boolean;
  isNullable?: boolean;
}

export interface DatasetStatisticsResponse {
  totalRecords: number;
  totalFields: number;
  totalObjects: number;
  totalArrays: number;
  totalPrimitiveFields: number;
  uploadTime?: string;
  lastAccessTime?: string;
  datasetSize: number;
}

export interface DatasetComparisonResponse {
  currentDatasetId: number;
  previousDatasetId?: number;
  originalFileName: string;
  uploadedBy: string;
  currentUploadedAt: string;
  previousUploadedAt?: string;
  currentRecords: number;
  previousRecords: number;
  recordDelta: number;
  currentFields: number;
  previousFields: number;
  fieldDelta: number;
  currentSize: number;
  previousSize: number;
  sizeDelta: number;
  comparisonAvailable: boolean;
}

@Injectable({ providedIn: 'root' })
export class UploadService {
  tables: DataTable[] = [];
  fileName = '';
  datasetSize = 0;
  datasets: DatasetSummary[] = [];
  datasetDetails: DatasetDetails | null = null;
  datasetFields: DatasetFieldResponse[] = [];
  datasetStatistics: DatasetStatisticsResponse | null = null;
  datasetRows: Record<string, unknown>[] = [];
  selectedDatasetId: number | null = null;

  constructor(private http: HttpClient) {}

  get hasData(): boolean { return this.tables.length > 0; }

  async parse(file: File): Promise<DataTable[]> {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (ext !== 'json') {
      throw new Error('The backend upload API currently supports JSON files only.');
    }

    const uploadResponse = await firstValueFrom(this.uploadDataset(file));
    if (!uploadResponse.success || !uploadResponse.data?.datasetId) {
      throw new Error(uploadResponse.message || 'Dataset upload failed.');
    }

    await this.refreshDatasets();
    return this.loadDataset(uploadResponse.data.datasetId);
  }

  async refreshDatasets(): Promise<DatasetSummary[]> {
    const params = new HttpParams().set('page', 0).set('size', 1000);
    const response = await firstValueFrom(this.http.get<ApiResponse<PageResponse<DatasetSummary>>>('/api/datasets', { params }));
    this.datasets = response.data?.content ?? [];
    if (!this.selectedDatasetId && this.datasets.length) {
      this.selectedDatasetId = this.datasets[0].id;
    }
    return this.datasets;
  }

  async listDashboards(datasetId?: number): Promise<DashboardSummary[]> {
    const options = datasetId ? { params: new HttpParams().set('datasetId', datasetId) } : undefined;
    const response = await firstValueFrom(this.http.get<ApiResponse<DashboardSummary[]>>('/api/dashboards', options));
    return response.data ?? [];
  }

  async getDatasetStatistics(datasetId: number): Promise<DatasetStatisticsResponse> {
    const response = await firstValueFrom(this.http.get<ApiResponse<DatasetStatisticsResponse>>(`/api/datasets/${datasetId}/statistics`));
    return response.data ?? { totalRecords: 0, totalFields: 0, totalObjects: 0, totalArrays: 0, totalPrimitiveFields: 0, datasetSize: 0 };
  }

  async getDatasetDetails(datasetId: number): Promise<DatasetDetails> {
    const response = await firstValueFrom(this.http.get<ApiResponse<DatasetDetails>>(`/api/datasets/${datasetId}`));
    return response.data;
  }

  async getDatasetFields(datasetId: number): Promise<DatasetFieldResponse[]> {
    const response = await firstValueFrom(this.http.get<ApiResponse<DatasetFieldResponse[]>>(`/api/datasets/${datasetId}/fields`));
    return response.data ?? [];
  }

  async getDatasetRows(datasetId: number): Promise<Record<string, unknown>[]> {
    const response = await firstValueFrom(this.http.get<ApiResponse<Record<string, unknown>[]>>(`/api/datasets/${datasetId}/rows`));
    return response.data ?? [];
  }

  async getDatasetComparison(datasetId: number): Promise<DatasetComparisonResponse | null> {
    const response = await firstValueFrom(this.http.get<ApiResponse<DatasetComparisonResponse>>(`/api/datasets/${datasetId}/comparison`));
    return response.data ?? null;
  }

  async ensureDatasetLoaded(): Promise<DataTable[]> {
    if (this.hasData) {
      return this.tables;
    }

    await this.refreshDatasets();
    if (this.selectedDatasetId) {
      return this.loadDataset(this.selectedDatasetId);
    }

    this.reset();
    return [];
  }

  async loadDataset(datasetId: number): Promise<DataTable[]> {
    this.selectedDatasetId = datasetId;
    const [details, fields, rows, statistics] = await Promise.all([
      this.getDatasetDetails(datasetId),
      this.getDatasetFields(datasetId),
      this.getDatasetRows(datasetId),
      this.getDatasetStatistics(datasetId)
    ]);

    const dataset = details;
    this.datasetDetails = details;
    this.datasetFields = fields;
    this.datasetStatistics = statistics;
    this.datasetRows = rows;
    this.fileName = dataset?.originalFileName || dataset?.name || `Dataset ${datasetId}`;
    this.datasetSize = statistics?.datasetSize ?? dataset?.datasetSize ?? 0;
    this.tables = [this.tableFromBackendRows(dataset?.name || 'dataset', fields, rows)];
    return this.tables;
  }

  reset(): void {
    this.tables = [];
    this.fileName = '';
    this.datasetSize = 0;
    this.datasetDetails = null;
    this.datasetFields = [];
    this.datasetStatistics = null;
    this.datasetRows = [];
    this.selectedDatasetId = null;
  }

  private uploadDataset(file: File) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('uploadedBy', 'frontend-user');

    return this.http.post<ApiResponse<UploadDatasetResponse>>('/api/upload', formData);
  }

  private tableFromBackendRows(name: string, fields: DatasetFieldResponse[], rows: Record<string, unknown>[]): DataTable {
    const rowColumns = Array.from(rows.reduce((columns, row) => {
      Object.keys(row).forEach((column) => columns.add(column));
      return columns;
    }, new Set<string>()));
    const fieldColumns = fields.map((field) => field.fieldPath || field.fieldName).filter(Boolean);
    const columns = rowColumns.length ? rowColumns : fieldColumns;
    const values = rows.map((row) => columns.map((column) => this.toCell(row[column])));

    return {
      name,
      columns,
      types: this.inferTypes(columns, fields, values),
      rows: values
    };
  }

  private toCell(value: unknown): Cell {
    if (value === null || value === undefined) return '';
    if (typeof value === 'number') return value;
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
  }

  private inferTypes(columns: string[], fields: DatasetFieldResponse[], rows: Cell[][]): DataTable['types'] {
    const fieldTypes = new Map(fields.map((field) => [field.fieldPath || field.fieldName, field.dataType]));
    return columns.map((column, index) => {
      const backendType = fieldTypes.get(column)?.toUpperCase();
      if (backendType && ['NUMBER', 'INT', 'INTEGER', 'FLOAT', 'DOUBLE', 'LONG', 'DECIMAL', 'BIGDECIMAL', 'SHORT'].includes(backendType)) {
        return 'num';
      }
      if (backendType && ['DATE', 'DATETIME', 'TIMESTAMP', 'TIME'].includes(backendType)) {
        return 'date';
      }

      const values = rows.map((row) => row[index]).filter((value) => value !== '' && value !== null && value !== undefined);
      if (!values.length) return 'text';
      if (values.every((value) => typeof value === 'number')) return 'num';
      if (/date|time|day|month|year/i.test(column) && values.every((value) => !Number.isNaN(Date.parse(String(value))))) return 'date';
      return 'text';
    });
  }
}

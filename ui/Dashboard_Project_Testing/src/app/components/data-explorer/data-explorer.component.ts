import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  DatasetComparisonResponse,
  DatasetDetails,
  DatasetFieldResponse,
  DatasetStatisticsResponse,
  UploadService
} from '../../services/upload.service';

type ColumnType = 'num' | 'text' | 'money' | 'date';
type FieldRole = 'Dimension' | 'Measure';

interface DataTable {
  name: string;
  columns: string[];
  types: ColumnType[];
  rows: any[][];
}

interface FieldNode {
  key: string;
  name: string;
  path: string;
  type: string;
  role: FieldRole;
  nullable: boolean;
  isObject: boolean;
  isArray: boolean;
  level: number;
  expandable: boolean;
  field?: DatasetFieldResponse;
}

interface QualityMetric {
  label: string;
  value: string;
  tone: 'ok' | 'warn' | 'bad';
}

interface VizSuggestion {
  label: string;
  field: string;
  chart: string;
  reason: string;
}

@Component({
  selector: 'app-data-explorer',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="page">
      <!-- Header -->
      <div class="head">
        <div>
          <div class="crumbs">Data <span>/</span> <b>Uploaded Report</b></div>
          <h1>Uploaded Data</h1>
          <p class="sub">Parsed from <b>{{ fileName }}</b> — {{ tables.length }} table{{ tables.length === 1 ? '' : 's' }} auto-detected</p>
        </div>
        <div class="head-actions">
          <button class="btn ghost" (click)="exportMetadata()">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            Export
          </button>
          <button class="btn primary" routerLink="/builder">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>
            Build Chart
          </button>
        </div>
      </div>

      <!-- Stat cards -->
      <div class="stats">
        <div class="stat"><span class="stat-label">Tables</span><span class="stat-value">{{ tables.length }}</span></div>
        <div class="stat"><span class="stat-label">Total Rows</span><span class="stat-value">{{ totalRows() | number }}</span></div>
        <div class="stat"><span class="stat-label">Total Columns</span><span class="stat-value">{{ totalCols() }}</span></div>
        <div class="stat"><span class="stat-label">File Size</span><span class="stat-value">{{ formatBytes(fileSize) }}</span></div>
      </div>

      <div class="dataset-summary">
        <div class="meta"><span>Dataset Name</span><b>{{ datasetDetails?.name || active().name }}</b></div>
        <div class="meta"><span>Upload Time</span><b>{{ datasetDetails?.uploadedAt ? (datasetDetails?.uploadedAt | date:'medium') : 'Unknown' }}</b></div>
        <div class="meta"><span>Uploaded By</span><b>{{ datasetDetails?.uploadedBy || 'Unknown' }}</b></div>
        <div class="meta"><span>Status</span><b class="status" [class.ok]="isSuccessStatus()" [class.bad]="!isSuccessStatus()">{{ datasetDetails?.status || 'Unknown' }}</b></div>
        <div class="meta"><span>Dataset ID</span><b>{{ upload.selectedDatasetId || '—' }}</b></div>
        <div class="meta"><span>Record Count</span><b>{{ statistics?.totalRecords ?? totalRows() | number }}</b></div>
        <div class="meta"><span>Processing Time</span><b>{{ processingTime() }}</b></div>
      </div>

      <div class="quick-actions">
        <button class="mini-action" routerLink="/builder">Build Dashboard</button>
        <button class="mini-action" (click)="exportMetadata()">Export Metadata</button>
        <button class="mini-action" (click)="downloadSample()">Download Sample</button>
        <button class="mini-action" (click)="refreshDataset()">Refresh Dataset</button>
        <button class="mini-action" (click)="showApiResponse = !showApiResponse">View API Response</button>
      </div>

      <pre class="api-response" *ngIf="showApiResponse">{{ apiResponseText() }}</pre>

      <div class="compare-card" *ngIf="comparison">
        <div>
          <div class="compare-title">Old vs New Upload</div>
          <div class="compare-sub" *ngIf="comparison.comparisonAvailable">Compared with dataset #{{ comparison.previousDatasetId }} uploaded {{ comparison.previousUploadedAt | date:'medium' }}</div>
          <div class="compare-sub" *ngIf="!comparison.comparisonAvailable">No previous upload found for this file and user yet.</div>
        </div>
        <div class="compare-metrics" *ngIf="comparison.comparisonAvailable">
          <span>Rows <b [class.pos]="comparison.recordDelta > 0" [class.neg]="comparison.recordDelta < 0">{{ signed(comparison.recordDelta) }}</b></span>
          <span>Fields <b [class.pos]="comparison.fieldDelta > 0" [class.neg]="comparison.fieldDelta < 0">{{ signed(comparison.fieldDelta) }}</b></span>
          <span>Size <b [class.pos]="comparison.sizeDelta > 0" [class.neg]="comparison.sizeDelta < 0">{{ signedBytes(comparison.sizeDelta) }}</b></span>
        </div>
      </div>

      <div class="schema-grid">
        <section class="schema-card">
          <div class="panel-head">
            <div>
              <div class="nav-label">FIELDS</div>
              <span class="detail-meta">{{ filteredFieldNodes().length }} visible fields</span>
            </div>
            <div class="detail-search small">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              <input [value]="fieldSearch" (input)="fieldSearch = $any($event.target).value" placeholder="Search fields…" />
            </div>
          </div>
          <div class="field-tree">
            <button class="field-row" *ngFor="let node of visibleFieldNodes()" [class.active]="selectedField?.key === node.key" (click)="selectField(node)" [style.paddingLeft.px]="12 + node.level * 16">
              <span class="twisty" (click)="toggleNode(node); $event.stopPropagation()">{{ node.expandable ? (expandedNodes.has(node.key) ? '▾' : '▸') : '' }}</span>
              <span class="field-ic" [ngClass]="fieldIconClass(node)">{{ fieldIcon(node) }}</span>
              <span class="field-name">{{ node.name }}</span>
              <span class="role-badge" [class.measure]="node.role === 'Measure'">{{ node.role }}</span>
            </button>
            <div class="empty" *ngIf="!visibleFieldNodes().length">No fields match “{{ fieldSearch }}”</div>
          </div>
        </section>

        <section class="schema-card field-detail">
          <div class="nav-label">FIELD DETAILS</div>
          <ng-container *ngIf="selectedField; else noField">
            <h3>{{ selectedField.name }}</h3>
            <div class="detail-list">
              <div><span>Field Name</span><b>{{ selectedField.path }}</b></div>
              <div><span>Data Type</span><b>{{ selectedField.type }}</b></div>
              <div><span>Role</span><b>{{ selectedField.role }}</b></div>
              <div><span>Nullable</span><b>{{ selectedField.nullable ? 'Yes' : 'No' }}</b></div>
              <div><span>Distinct Values</span><b>{{ distinctValues(selectedField) | number }}</b></div>
              <div><span>Sample Values</span><b>{{ sampleValues(selectedField).join(', ') || '—' }}</b></div>
              <div><span>Description</span><b>{{ fieldDescription(selectedField) }}</b></div>
            </div>
            <div class="viz-list">
              <span class="tchip" *ngFor="let viz of compatibleVisualizations(selectedField)">{{ viz }}</span>
            </div>
          </ng-container>
          <ng-template #noField><div class="empty">Select a field to inspect metadata and chart compatibility.</div></ng-template>
        </section>
      </div>

      <div class="insight-grid">
        <section class="schema-card">
          <div class="nav-label">DATASET STATISTICS</div>
          <div class="metric-grid">
            <div><span>Total Objects</span><b>{{ statistics?.totalObjects ?? objectFieldCount() }}</b></div>
            <div><span>Total Arrays</span><b>{{ statistics?.totalArrays ?? arrayFieldCount() }}</b></div>
            <div><span>Primitive Fields</span><b>{{ statistics?.totalPrimitiveFields ?? primitiveFieldCount() }}</b></div>
            <div><span>Numeric Fields</span><b>{{ measureFields().length }}</b></div>
            <div><span>String Fields</span><b>{{ stringFieldCount() }}</b></div>
            <div><span>Date Fields</span><b>{{ dateFieldCount() }}</b></div>
            <div><span>Boolean Fields</span><b>{{ booleanFieldCount() }}</b></div>
            <div><span>Missing Values</span><b>{{ missingValueCount() }}</b></div>
            <div><span>Duplicate Records</span><b>{{ duplicateRecordCount() }}</b></div>
          </div>
        </section>

        <section class="schema-card">
          <div class="nav-label">DATA QUALITY</div>
          <div class="quality-list">
            <div class="quality" *ngFor="let q of qualityMetrics()" [ngClass]="q.tone"><span>{{ q.label }}</span><b>{{ q.value }}</b></div>
          </div>
        </section>
      </div>

      <section class="schema-card suggestions">
        <div class="panel-head">
          <div>
            <div class="nav-label">SUGGESTED VISUALIZATIONS</div>
            <span class="detail-meta">Recommended from detected field roles and names</span>
          </div>
        </div>
        <div class="suggestion-row" *ngFor="let s of suggestions()">
          <div><b>{{ s.label }}</b><span>{{ s.field }} → {{ s.chart }} · {{ s.reason }}</span></div>
          <button class="mini-action" routerLink="/builder">Build Dashboard</button>
        </div>
      </section>

      <!-- Explorer -->
      <div class="explorer">
        <!-- Table list -->
        <aside class="tables-nav">
          <div class="nav-label">TABLES</div>
          <button class="tbl-item" *ngFor="let t of tables; let i = index"
                  [class.active]="i === selected" (click)="select(i)">
            <span class="tbl-ic"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg></span>
            <span class="tbl-name">{{ t.name }}</span>
            <span class="tbl-count">{{ t.rows.length }}</span>
          </button>
        </aside>

        <!-- Table detail -->
        <section class="detail">
          <div class="detail-head">
            <div>
              <h3>{{ active().name }}</h3>
              <span class="detail-meta">{{ filteredRows().length }} rows · page {{ currentPage }} of {{ totalPages() }} · {{ visibleColumns().length }} visible columns</span>
            </div>
            <div class="detail-search">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              <input [value]="search" (input)="onSearch($any($event.target).value)" placeholder="Search rows…" />
            </div>
          </div>

          <div class="table-tools">
            <select [(ngModel)]="filterColumn">
              <option [ngValue]="''">All columns</option>
              <option *ngFor="let c of active().columns" [ngValue]="c">{{ c }}</option>
            </select>
            <input [value]="columnFilter" (input)="onColumnFilter($any($event.target).value)" placeholder="Column filter…" />
            <select [(ngModel)]="pageSize" (ngModelChange)="goToPage(1)">
              <option [ngValue]="10">10 rows</option>
              <option [ngValue]="25">25 rows</option>
              <option [ngValue]="50">50 rows</option>
              <option [ngValue]="100">100 rows</option>
            </select>
          </div>

          <!-- column type chips -->
          <div class="type-chips">
            <button class="tchip toggle" *ngFor="let c of active().columns; let ci = index" [ngClass]="active().types[ci]" [class.hidden-col]="!isColumnVisible(c)" (click)="toggleColumn(c)">
              <span class="tdot">{{ typeGlyph(active().types[ci]) }}</span>{{ c }}
            </button>
          </div>

          <div class="table-scroll">
            <table>
              <thead>
                <tr><th class="rownum">#</th><th *ngFor="let c of visibleColumns()" (click)="sortBy(c)">{{ c }} <span class="sort-ind">{{ sortIndicator(c) }}</span></th></tr>
              </thead>
              <tbody>
                <tr *ngFor="let r of pagedRows(); let ri = index">
                  <td class="rownum">{{ (currentPage - 1) * pageSize + ri + 1 }}</td>
                  <td *ngFor="let c of visibleColumns()" [ngClass]="columnType(c)">{{ cellValue(r, c) }}</td>
                </tr>
                <tr *ngIf="pagedRows().length === 0">
                  <td [attr.colspan]="visibleColumns().length + 1" class="empty">No rows match the current filters.</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="pager">
            <button class="mini-action" (click)="goToPage(currentPage - 1)" [disabled]="currentPage <= 1">Previous</button>
            <span>{{ filteredRows().length | number }} rows</span>
            <button class="mini-action" (click)="goToPage(currentPage + 1)" [disabled]="currentPage >= totalPages()">Next</button>
          </div>
        </section>
      </div>
    </div>
  `,
  styles: [`
    .page { padding: 28px 32px; max-width: 1400px; margin: 0 auto; }

    .head { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 22px; }
    .crumbs { font-size: 12px; color: #94a3b8; font-weight: 500; margin-bottom: 6px; }
    .crumbs span { margin: 0 6px; color: #cbd5e1; }
    .crumbs b { color: #475569; }
    .head h1 { margin: 0 0 6px; font-size: 26px; font-weight: 800; color: #0f172a; letter-spacing: -0.5px; }
    .sub { margin: 0; font-size: 14px; color: #64748b; }
    .sub b { color: #2563eb; }
    .head-actions { display: flex; gap: 10px; }
    .btn { display: inline-flex; align-items: center; gap: 7px; padding: 10px 16px; border-radius: 9px; font-size: 13px; font-weight: 600; cursor: pointer; border: 1px solid transparent; }
    .btn.ghost { background: white; border-color: #e2e8f0; color: #475569; }
    .btn.ghost:hover { border-color: #cbd5e1; color: #2563eb; }
    .btn.primary { background: #2563eb; color: white; }
    .btn.primary:hover { background: #1d4ed8; }

    .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 24px; }
    .stat { background: white; border: 1px solid #e8ebf2; border-radius: 14px; padding: 16px 20px; display: flex; flex-direction: column; gap: 8px; }
    .stat-label { font-size: 12px; font-weight: 600; color: #94a3b8; }
    .stat-value { font-size: 24px; font-weight: 800; color: #0f172a; letter-spacing: -0.5px; }

    .dataset-summary { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 18px; }
    .meta { background: white; border: 1px solid #e8ebf2; border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 5px; min-width: 0; }
    .meta span { font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.3px; }
    .meta b { font-size: 13px; color: #0f172a; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .status.ok { color: #059669; } .status.bad { color: #dc2626; }
    .quick-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 18px; }
    .mini-action { border: 1px solid #dbe3ef; background: white; color: #475569; border-radius: 8px; padding: 7px 11px; font-size: 12px; font-weight: 700; cursor: pointer; }
    .mini-action:hover { color: #2563eb; border-color: #bfdbfe; background: #eff6ff; }
    .mini-action:disabled { opacity: 0.45; cursor: not-allowed; }
    .api-response { margin: 0 0 18px; border-radius: 10px; background: #0f172a; color: #dbeafe; padding: 14px; font-size: 11px; line-height: 1.5; max-height: 280px; overflow: auto; }

    .compare-card { background: white; border: 1px solid #dbeafe; border-radius: 14px; padding: 16px 18px; margin-bottom: 24px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
    .compare-title { font-size: 13px; font-weight: 800; color: #0f172a; margin-bottom: 4px; }
    .compare-sub { font-size: 12px; color: #64748b; }
    .compare-metrics { display: flex; gap: 10px; flex-wrap: wrap; }
    .compare-metrics span { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 999px; padding: 7px 11px; font-size: 12px; color: #64748b; }
    .compare-metrics b { color: #0f172a; }
    .compare-metrics b.pos { color: #059669; }
    .compare-metrics b.neg { color: #dc2626; }

    .schema-grid, .insight-grid { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 20px; margin-bottom: 24px; }
    .schema-card { background: white; border: 1px solid #e8ebf2; border-radius: 14px; padding: 16px; min-width: 0; }
    .panel-head { display: flex; justify-content: space-between; gap: 12px; align-items: center; margin-bottom: 12px; }
    .field-tree { max-height: 380px; overflow: auto; }
    .field-row { width: 100%; display: flex; align-items: center; gap: 8px; border: none; background: white; border-radius: 8px; padding: 8px 10px; cursor: pointer; color: #475569; text-align: left; }
    .field-row:hover { background: #f8fbff; }
    .field-row.active { background: #eff6ff; color: #2563eb; }
    .twisty { width: 12px; color: #94a3b8; }
    .field-ic { width: 20px; height: 20px; border-radius: 6px; background: #f1f5f9; display: inline-flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 800; color: #64748b; }
    .field-ic.num { background: #dbeafe; color: #2563eb; } .field-ic.date { background: #dcfce7; color: #059669; } .field-ic.bool { background: #fef3c7; color: #d97706; } .field-ic.obj { background: #eef2ff; color: #4f46e5; } .field-ic.arr { background: #fce7f3; color: #db2777; }
    .field-name { flex: 1; font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .role-badge { font-size: 10px; font-weight: 800; border-radius: 999px; padding: 3px 7px; color: #2563eb; background: #eff6ff; }
    .role-badge.measure { color: #059669; background: #ecfdf5; }
    .field-detail h3 { margin: 8px 0 12px; color: #0f172a; font-size: 16px; }
    .detail-list, .metric-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .detail-list div, .metric-grid div { border: 1px solid #eef1f6; border-radius: 10px; padding: 10px; min-width: 0; }
    .detail-list span, .metric-grid span { display: block; font-size: 10.5px; font-weight: 800; color: #94a3b8; text-transform: uppercase; margin-bottom: 5px; }
    .detail-list b, .metric-grid b { font-size: 12px; color: #0f172a; overflow-wrap: anywhere; }
    .viz-list { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
    .quality-list { display: grid; gap: 9px; }
    .quality { display: flex; justify-content: space-between; align-items: center; border: 1px solid #eef1f6; border-radius: 10px; padding: 10px 12px; font-size: 12px; color: #64748b; }
    .quality b { color: #0f172a; } .quality.ok b { color: #059669; } .quality.warn b { color: #d97706; } .quality.bad b { color: #dc2626; }
    .suggestions { margin-bottom: 24px; }
    .suggestion-row { display: flex; justify-content: space-between; align-items: center; gap: 14px; border-top: 1px solid #f4f6fb; padding: 12px 0; }
    .suggestion-row:first-of-type { border-top: none; }
    .suggestion-row b { display: block; color: #0f172a; font-size: 13px; margin-bottom: 3px; }
    .suggestion-row span { color: #64748b; font-size: 12px; }

    .explorer { display: grid; grid-template-columns: 240px 1fr; gap: 20px; }
    .tables-nav { background: white; border: 1px solid #e8ebf2; border-radius: 14px; padding: 14px; height: fit-content; }
    .nav-label { font-size: 10.5px; font-weight: 700; color: #94a3b8; letter-spacing: 0.5px; padding: 6px 8px 10px; }
    .tbl-item { width: 100%; display: flex; align-items: center; gap: 10px; padding: 10px 12px; background: none; border: none; border-radius: 9px; cursor: pointer; font-size: 13px; color: #475569; transition: all 0.15s ease; margin-bottom: 2px; }
    .tbl-item:hover { background: #f4f6fb; }
    .tbl-item.active { background: #eff6ff; color: #2563eb; }
    .tbl-ic { color: #94a3b8; display: flex; }
    .tbl-item.active .tbl-ic { color: #2563eb; }
    .tbl-name { flex: 1; text-align: left; font-weight: 600; }
    .tbl-count { font-size: 11px; font-weight: 700; background: #eef1f6; color: #64748b; padding: 2px 8px; border-radius: 20px; }
    .tbl-item.active .tbl-count { background: #dbeafe; color: #2563eb; }

    .detail { background: white; border: 1px solid #e8ebf2; border-radius: 14px; overflow: hidden; }
    .detail-head { display: flex; justify-content: space-between; align-items: center; padding: 18px 20px; border-bottom: 1px solid #eef1f6; }
    .detail-head h3 { margin: 0 0 3px; font-size: 16px; font-weight: 700; color: #0f172a; text-transform: capitalize; }
    .detail-meta { font-size: 12px; color: #94a3b8; }
    .detail-search { display: flex; align-items: center; gap: 8px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 9px; padding: 8px 12px; width: 240px; }
    .detail-search.small { width: 220px; }
    .detail-search input { border: none; background: none; outline: none; font-size: 13px; flex: 1; color: #334155; min-width: 0; }
    .table-tools { display: flex; gap: 10px; padding: 14px 20px; border-bottom: 1px solid #f4f6fb; }
    .table-tools select, .table-tools input { border: 1px solid #dbe3ef; border-radius: 8px; background: white; color: #0f172a; font-size: 12px; padding: 7px 9px; }
    .table-tools input { flex: 1; }

    .type-chips { display: flex; flex-wrap: wrap; gap: 8px; padding: 14px 20px; border-bottom: 1px solid #f4f6fb; }
    .tchip { display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; font-weight: 600; padding: 4px 10px; border-radius: 20px; background: #f1f5f9; color: #64748b; border: none; }
    .tchip.toggle { cursor: pointer; }
    .tchip.hidden-col { opacity: 0.45; text-decoration: line-through; }
    .tdot { width: 15px; height: 15px; border-radius: 4px; display: flex; align-items: center; justify-content: center; font-size: 9px; font-weight: 800; }
    .tchip.num .tdot, .tchip.money .tdot { background: #dbeafe; color: #2563eb; }
    .tchip.text .tdot { background: #e2e8f0; color: #64748b; }
    .tchip.date .tdot { background: #dcfce7; color: #059669; }

    .table-scroll { overflow-x: auto; max-height: 560px; }
    table { width: 100%; border-collapse: collapse; }
    th { text-align: left; padding: 11px 16px; font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.3px; border-bottom: 1px solid #eef1f6; white-space: nowrap; background: #fcfdfe; position: sticky; top: 0; z-index: 1; cursor: pointer; }
    td { padding: 12px 16px; font-size: 13px; color: #334155; border-bottom: 1px solid #f4f6fb; white-space: nowrap; }
    td.num, td.money { font-family: 'SF Mono', Monaco, monospace; color: #0f172a; }
    td.money { color: #059669; font-weight: 600; }
    td.date { color: #64748b; }
    tbody tr:hover { background: #f8faff; }
    tbody tr:last-child td { border-bottom: none; }
    .rownum { width: 44px; color: #cbd5e1; font-size: 12px; font-family: 'SF Mono', Monaco, monospace; text-align: right; }
    .empty { text-align: center; color: #94a3b8; padding: 30px; font-style: italic; }
    .sort-ind { color: #2563eb; }
    .pager { display: flex; align-items: center; justify-content: flex-end; gap: 12px; padding: 14px 20px; border-top: 1px solid #f4f6fb; color: #64748b; font-size: 12px; }

    @media (max-width: 900px) {
      .stats, .dataset-summary { grid-template-columns: repeat(2, 1fr); }
      .schema-grid, .insight-grid { grid-template-columns: 1fr; }
      .compare-card, .suggestion-row { align-items: flex-start; flex-direction: column; }
      .explorer { grid-template-columns: 1fr; }
      .detail-head, .panel-head, .table-tools { flex-direction: column; align-items: stretch; }
      .detail-search, .detail-search.small { width: auto; }
    }
  `]
})
export class DataExplorerComponent implements OnInit {
  selected = 0;
  search = '';
  fieldSearch = '';
  filterColumn = '';
  columnFilter = '';
  sortColumn = '';
  sortDirection: 'asc' | 'desc' = 'asc';
  pageSize = 25;
  currentPage = 1;
  showApiResponse = false;

  tables: DataTable[] = [];
  fileName = '';
  fileSize = 0;
  datasetDetails: DatasetDetails | null = null;
  statistics: DatasetStatisticsResponse | null = null;
  comparison: DatasetComparisonResponse | null = null;
  fields: DatasetFieldResponse[] = [];
  rows: Record<string, unknown>[] = [];
  fieldNodes: FieldNode[] = [];
  selectedField: FieldNode | null = null;
  expandedNodes = new Set<string>();
  hiddenColumns = new Set<string>();

  constructor(public upload: UploadService) {}

  async ngOnInit(): Promise<void> {
    await this.loadCurrentDataset();
  }

  async refreshDataset(): Promise<void> {
    if (this.upload.selectedDatasetId) {
      this.upload.tables = [];
      await this.loadCurrentDataset();
    }
  }

  active(): DataTable { return this.tables[this.selected] ?? { name: 'No dataset', columns: [], types: [], rows: [] }; }

  select(index: number) {
    this.selected = index;
    this.search = '';
    this.columnFilter = '';
    this.filterColumn = '';
    this.sortColumn = '';
    this.currentPage = 1;
    this.hiddenColumns.clear();
  }

  onSearch(value: string) { this.search = value; this.currentPage = 1; }
  onColumnFilter(value: string) { this.columnFilter = value; this.currentPage = 1; }
  totalRows(): number { return this.tables.reduce((total, table) => total + table.rows.length, 0); }
  totalCols(): number { return this.tables.reduce((total, table) => total + table.columns.length, 0); }
  typeGlyph(type: string): string { return type === 'money' ? '$' : type === 'num' ? '#' : type === 'date' ? 'D' : 'A'; }
  dimensionFields(): string[] { return this.active().columns.filter((_, index) => !['num', 'money'].includes(this.active().types[index])); }
  measureFields(): string[] { return this.active().columns.filter((_, index) => ['num', 'money'].includes(this.active().types[index])); }
  stringFieldCount(): number { return this.active().types.filter(type => type === 'text').length; }
  dateFieldCount(): number { return this.active().types.filter(type => type === 'date').length; }
  booleanFieldCount(): number { return this.fields.filter(field => /boolean/i.test(field.dataType)).length; }
  objectFieldCount(): number { return this.fields.filter(field => field.isObject).length; }
  arrayFieldCount(): number { return this.fields.filter(field => field.isArray).length; }
  primitiveFieldCount(): number { return this.fields.filter(field => !field.isObject && !field.isArray).length || this.totalCols(); }
  signed(value: number): string { return value > 0 ? `+${value}` : String(value); }
  signedBytes(value: number): string { return value > 0 ? `+${this.formatBytes(value)}` : value < 0 ? `-${this.formatBytes(Math.abs(value))}` : '0 B'; }

  formatBytes(value: number): string {
    if (!value) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    let size = value;
    let unitIndex = 0;
    while (size >= 1024 && unitIndex < units.length - 1) {
      size /= 1024;
      unitIndex++;
    }
    return `${size.toFixed(size >= 10 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
  }

  isSuccessStatus(): boolean {
    return !this.datasetDetails?.status || /uploaded|processed|success|complete/i.test(this.datasetDetails.status);
  }

  processingTime(): string {
    if (!this.datasetDetails?.uploadedAt || !this.statistics?.uploadTime) return 'Instant';
    const start = new Date(this.datasetDetails.uploadedAt).getTime();
    const end = new Date(this.statistics.uploadTime).getTime();
    const delta = Math.max(0, end - start);
    return delta < 1000 ? 'Instant' : `${(delta / 1000).toFixed(1)}s`;
  }

  filteredFieldNodes(): FieldNode[] {
    const query = this.fieldSearch.trim().toLowerCase();
    if (!query) return this.fieldNodes;
    return this.fieldNodes.filter(node => node.name.toLowerCase().includes(query) || node.path.toLowerCase().includes(query));
  }

  visibleFieldNodes(): FieldNode[] {
    return this.filteredFieldNodes().filter(node => this.parentsExpanded(node)).slice(0, 300);
  }

  toggleNode(node: FieldNode): void {
    if (!node.expandable) return;
    if (this.expandedNodes.has(node.key)) this.expandedNodes.delete(node.key);
    else this.expandedNodes.add(node.key);
  }

  selectField(node: FieldNode): void {
    this.selectedField = node;
    if (node.expandable) this.toggleNode(node);
  }

  fieldIcon(node: FieldNode): string {
    if (node.isArray) return '[]';
    if (node.isObject) return '{}';
    if (/number|int|float|double|decimal|long|short/i.test(node.type)) return '#';
    if (/date|time/i.test(node.type)) return 'D';
    if (/boolean/i.test(node.type)) return 'T';
    return 'A';
  }

  fieldIconClass(node: FieldNode): string {
    if (node.isArray) return 'arr';
    if (node.isObject) return 'obj';
    if (/number|int|float|double|decimal|long|short/i.test(node.type)) return 'num';
    if (/date|time/i.test(node.type)) return 'date';
    if (/boolean/i.test(node.type)) return 'bool';
    return 'text';
  }

  distinctValues(node: FieldNode): number {
    return new Set(this.columnValues(node.path).filter(value => value !== '')).size;
  }

  sampleValues(node: FieldNode): string[] {
    return Array.from(new Set(this.columnValues(node.path).filter(value => value !== '').map(String))).slice(0, 5);
  }

  fieldDescription(node: FieldNode): string {
    if (node.isArray) return 'Nested array detected by backend metadata discovery.';
    if (node.isObject) return 'Nested object detected by backend metadata discovery.';
    return `${node.role} field discovered from ${this.fileName}.`;
  }

  compatibleVisualizations(node: FieldNode): string[] {
    if (node.isObject || node.isArray) return ['Table'];
    if (node.role === 'Measure') return ['KPI', 'Bar Chart', 'Line Chart', 'Scatter', 'Table'];
    if (/date|time/i.test(node.type)) return ['Line Chart', 'Area Chart', 'Bar Chart', 'Table'];
    if (/boolean/i.test(node.type)) return ['Pie Chart', 'Donut', 'Bar Chart', 'Table'];
    return ['Bar Chart', 'Pie Chart', 'Donut', 'Table'];
  }

  filteredRows(): any[][] {
    const query = this.search.trim().toLowerCase();
    const columnQuery = this.columnFilter.trim().toLowerCase();
    const columnIndex = this.filterColumn ? this.active().columns.indexOf(this.filterColumn) : -1;
    let rows = this.active().rows.filter(row => {
      const searchMatch = !query || row.some(cell => String(cell).toLowerCase().includes(query));
      const columnMatch = !columnQuery || (columnIndex >= 0
        ? String(row[columnIndex]).toLowerCase().includes(columnQuery)
        : row.some(cell => String(cell).toLowerCase().includes(columnQuery)));
      return searchMatch && columnMatch;
    });

    if (this.sortColumn) {
      const sortIndex = this.active().columns.indexOf(this.sortColumn);
      rows = [...rows].sort((a, b) => this.compare(a[sortIndex], b[sortIndex]) * (this.sortDirection === 'asc' ? 1 : -1));
    }
    return rows;
  }

  pagedRows(): any[][] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.filteredRows().slice(start, start + this.pageSize);
  }

  totalPages(): number { return Math.max(1, Math.ceil(this.filteredRows().length / this.pageSize)); }
  goToPage(page: number): void { this.currentPage = Math.min(this.totalPages(), Math.max(1, page)); }
  visibleColumns(): string[] { return this.active().columns.filter(column => !this.hiddenColumns.has(column)); }
  isColumnVisible(column: string): boolean { return !this.hiddenColumns.has(column); }
  toggleColumn(column: string): void { this.hiddenColumns.has(column) ? this.hiddenColumns.delete(column) : this.hiddenColumns.add(column); }
  columnType(column: string): ColumnType { return this.active().types[this.active().columns.indexOf(column)] ?? 'text'; }
  cellValue(row: any[], column: string): unknown { return row[this.active().columns.indexOf(column)] ?? ''; }
  sortIndicator(column: string): string { return this.sortColumn === column ? (this.sortDirection === 'asc' ? '↑' : '↓') : ''; }

  sortBy(column: string): void {
    if (this.sortColumn === column) this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    else { this.sortColumn = column; this.sortDirection = 'asc'; }
  }

  missingValueCount(): number {
    return this.active().rows.reduce((count, row) => count + row.filter(cell => cell === '' || cell === null || cell === undefined).length, 0);
  }

  duplicateRecordCount(): number {
    const seen = new Set<string>();
    let duplicates = 0;
    this.active().rows.forEach(row => {
      const key = JSON.stringify(row);
      if (seen.has(key)) duplicates++;
      seen.add(key);
    });
    return duplicates;
  }

  invalidDateCount(): number {
    return this.active().columns.reduce((count, column, index) => {
      if (this.active().types[index] !== 'date') return count;
      return count + this.active().rows.filter(row => row[index] && Number.isNaN(Date.parse(String(row[index])))).length;
    }, 0);
  }

  emptyFieldCount(): number {
    return this.active().columns.filter((_, index) => this.active().rows.every(row => row[index] === '' || row[index] === null || row[index] === undefined)).length;
  }

  nullPercentage(): string {
    const totalCells = Math.max(1, this.totalRows() * this.totalCols());
    return `${((this.missingValueCount() / totalCells) * 100).toFixed(1)}%`;
  }

  qualityMetrics(): QualityMetric[] {
    return [
      { label: 'Missing values', value: String(this.missingValueCount()), tone: this.missingValueCount() ? 'warn' : 'ok' },
      { label: 'Null percentage', value: this.nullPercentage(), tone: this.missingValueCount() ? 'warn' : 'ok' },
      { label: 'Invalid dates', value: String(this.invalidDateCount()), tone: this.invalidDateCount() ? 'bad' : 'ok' },
      { label: 'Duplicate records', value: String(this.duplicateRecordCount()), tone: this.duplicateRecordCount() ? 'warn' : 'ok' },
      { label: 'Empty fields', value: String(this.emptyFieldCount()), tone: this.emptyFieldCount() ? 'warn' : 'ok' },
      { label: 'Parsing warnings', value: this.isSuccessStatus() ? '0' : 'Review status', tone: this.isSuccessStatus() ? 'ok' : 'bad' }
    ];
  }

  suggestions(): VizSuggestion[] {
    const columns = this.active().columns;
    const fields = columns.map(column => this.fieldFromColumn(column));
    const typedColumns = columns.map((column, index) => ({
      column,
      type: this.active().types[index] ?? 'text',
      distinctValues: this.distinctColumnValues(column),
      filledValues: this.columnValues(column).filter(value => value !== '' && value !== null && value !== undefined).length
    }));
    const measure = typedColumns.find(field => field.type === 'num' || field.type === 'money');
    const date = typedColumns.find(field => field.type === 'date');
    const compactDimension = typedColumns
      .filter(field => field.type !== 'num' && field.type !== 'money' && field.distinctValues > 1)
      .sort((a, b) => this.dimensionScore(a, this.active().rows.length) - this.dimensionScore(b, this.active().rows.length))[0];
    const wideOrText = typedColumns.find(field => field.type === 'text' && field.distinctValues > Math.max(10, this.active().rows.length * 0.5));
    const suggestions: VizSuggestion[] = [];
    if (measure) suggestions.push({ label: this.displayColumnLabel(measure.column), field: measure.column, chart: 'KPI', reason: `${this.typeLabel(measure.type)} field can be summarized` });
    if (date && measure) suggestions.push({ label: this.displayColumnLabel(date.column), field: date.column, chart: 'Line Chart', reason: 'Date field with a numeric measure supports a trend' });
    if (compactDimension && measure) suggestions.push({ label: this.displayColumnLabel(compactDimension.column), field: compactDimension.column, chart: 'Bar Chart', reason: `${compactDimension.distinctValues} groups with a numeric measure` });
    if (compactDimension && compactDimension.distinctValues <= 8) suggestions.push({ label: this.displayColumnLabel(compactDimension.column), field: compactDimension.column, chart: 'Donut', reason: 'Compact categorical field supports proportions' });
    if (wideOrText || fields.length) suggestions.push({ label: this.displayColumnLabel((wideOrText?.column ?? fields[0]?.fieldName) || 'Records'), field: (wideOrText?.column ?? fields[0]?.fieldName) || '', chart: 'Table', reason: 'Detailed records are best inspected as a table' });
    return suggestions.slice(0, 5);
  }

  exportMetadata(): void {
    this.downloadJson(`${this.fileName || 'dataset'}-metadata.json`, this.apiPayload());
  }

  downloadSample(): void {
    const columns = this.active().columns;
    const sample = this.active().rows.slice(0, 25).map(row => columns.reduce((out, column, index) => ({ ...out, [column]: row[index] }), {}));
    this.downloadJson(`${this.fileName || 'dataset'}-sample.json`, sample);
  }

  apiResponseText(): string {
    return JSON.stringify(this.apiPayload(), null, 2);
  }

  private async loadCurrentDataset(): Promise<void> {
    this.tables = await this.upload.ensureDatasetLoaded() as DataTable[];
    this.fileName = this.upload.fileName;
    this.fileSize = this.upload.datasetSize;
    const datasetId = this.upload.selectedDatasetId;
    this.datasetDetails = this.upload.datasetDetails;
    this.statistics = this.upload.datasetStatistics;
    this.fields = this.upload.datasetFields;
    this.rows = this.upload.datasetRows;
    this.comparison = datasetId ? await this.upload.getDatasetComparison(datasetId) : null;
    this.fieldNodes = this.buildFieldNodes();
    this.expandedNodes = new Set(this.fieldNodes.filter(node => node.level === 0).map(node => node.key));
    this.selectedField = this.fieldNodes.find(node => !node.expandable) ?? this.fieldNodes[0] ?? null;
    this.currentPage = 1;
  }

  private buildFieldNodes(): FieldNode[] {
    const paths = this.fields.length
      ? this.fields.map(field => ({ field, path: field.fieldPath || field.fieldName }))
      : this.active().columns.map(column => ({ field: this.fieldFromColumn(column), path: column }));

    const nodeMap = new Map<string, FieldNode>();
    paths.forEach(({ field, path }) => {
      const parts = this.pathParts(path);
      parts.forEach((part, index) => {
        const key = parts.slice(0, index + 1).join('.');
        const isLeaf = index === parts.length - 1;
        if (!nodeMap.has(key)) {
          nodeMap.set(key, {
            key,
            name: part,
            path: key,
            type: isLeaf ? field.dataType : 'OBJECT',
            role: this.resolveRole(field),
            nullable: field.isNullable ?? false,
            isObject: !isLeaf || !!field.isObject,
            isArray: isLeaf ? !!field.isArray : false,
            level: index,
            expandable: !isLeaf,
            field: isLeaf ? field : undefined
          });
        }
      });
    });

    const nodes = Array.from(nodeMap.values()).sort((a, b) => a.path.localeCompare(b.path));
    return nodes.map(node => ({ ...node, expandable: nodes.some(other => other.path.startsWith(`${node.path}.`)) }));
  }

  private pathParts(path: string): string[] {
    return path.replace(/\[(\d+)\]/g, '.$1').split(/[./]/).map(part => part.trim()).filter(Boolean);
  }

  private parentsExpanded(node: FieldNode): boolean {
    if (this.fieldSearch.trim()) return true;
    const parts = node.path.split('.');
    return parts.slice(0, -1).every((_, index) => this.expandedNodes.has(parts.slice(0, index + 1).join('.')));
  }

  private resolveRole(field: DatasetFieldResponse): FieldRole {
    if (field.role) return /measure/i.test(field.role) ? 'Measure' : 'Dimension';
    return /number|int|float|double|decimal|long|short/i.test(field.dataType) ? 'Measure' : 'Dimension';
  }

  private fieldFromColumn(column: string): DatasetFieldResponse {
    const type = this.active().types[this.active().columns.indexOf(column)];
    return { fieldName: column, fieldPath: column, dataType: type === 'num' || type === 'money' ? 'NUMBER' : type === 'date' ? 'DATE' : 'STRING', role: type === 'num' || type === 'money' ? 'measure' : 'dimension' };
  }

  private columnValues(path: string): unknown[] {
    const columnIndex = this.active().columns.indexOf(path);
    if (columnIndex >= 0) return this.active().rows.map(row => row[columnIndex]);
    const parts = path.split('.');
    const leaf = parts.length ? parts[parts.length - 1] : path;
    const leafIndex = this.active().columns.indexOf(leaf);
    return leafIndex >= 0 ? this.active().rows.map(row => row[leafIndex]) : [];
  }

  private distinctColumnValues(column: string): number {
    return new Set(this.columnValues(column).filter(value => value !== '' && value !== null && value !== undefined).map(String)).size;
  }

  private dimensionScore(field: { distinctValues: number; filledValues: number }, rowCount: number): number {
    const ideal = Math.min(8, Math.max(2, Math.ceil(Math.sqrt(Math.max(1, rowCount)))));
    const sparsityPenalty = rowCount ? (rowCount - field.filledValues) / rowCount : 0;
    return Math.abs(field.distinctValues - ideal) + sparsityPenalty;
  }

  private displayColumnLabel(column: string): string {
    return column
      .replace(/[_-]+/g, ' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\b\w/g, char => char.toUpperCase()) || column;
  }

  private typeLabel(type: ColumnType): string {
    if (type === 'money') return 'currency';
    if (type === 'num') return 'numeric';
    if (type === 'date') return 'date';
    return 'text';
  }

  private compare(left: unknown, right: unknown): number {
    const leftNumber = Number(String(left ?? '').replace(/[$,%\s,]/g, ''));
    const rightNumber = Number(String(right ?? '').replace(/[$,%\s,]/g, ''));
    if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) return leftNumber - rightNumber;
    return String(left ?? '').localeCompare(String(right ?? ''));
  }

  private apiPayload(): unknown {
    return {
      details: this.datasetDetails,
      statistics: this.statistics,
      fields: this.fields,
      comparison: this.comparison,
      quality: this.qualityMetrics(),
      sampleRows: this.rows.slice(0, 25)
    };
  }

  private downloadJson(fileName: string, payload: unknown): void {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName.replace(/[^a-z0-9._-]+/gi, '-');
    anchor.click();
    URL.revokeObjectURL(url);
  }
}

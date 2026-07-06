import { Component, ElementRef, ViewChild, HostListener, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { Chart, registerables } from 'chart.js';
import { WidgetTileComponent, WidgetSpec, Series, buildChartConfig } from './widget-tile.component';
import { ChartCompatibilityService, VizDef } from '../../services/chart-compatibility.service';
import { UploadService } from '../../services/upload.service';
import { DashboardWorkspaceService } from '../../services/dashboard-workspace.service';
import { AggregationValidationService } from '../../services/aggregation-validation.service';
import { BuilderCompatibilityService } from '../../services/builder-compatibility.service';
import { SqlGeneratorService } from '../../services/sql-generator.service';
import { QueryExecutionService } from '../../services/query-execution.service';
import { BuilderValidationService } from '../../services/builder-validation.service';
import { ChartRecommendationService } from '../../services/chart-recommendation.service';
import { ChartDataTransformService } from '../../services/chart-data-transform.service';
import { AiAssistantComponent } from '../../ai/components/ai-assistant.component';
import { UserIntent } from '../../ai/models/user-intent.model';
import {
  Aggregation,
  BuilderField,
  BuilderIssue,
  ChartRecommendation,
  CompatibilityResult,
  FilterOperator,
  QueryFilter,
  QueryMeasure,
  QueryModel,
  QueryResultSet,
  SortDirection
} from '../../services/dashboard-builder.models';
import { DataTable } from '../../models';

Chart.register(...registerables);

interface VizCard extends VizDef { iconSafe: SafeHtml; }
interface ChartMeta { t: WidgetSpec['chartType']; axis: 'x' | 'y'; fill: boolean; multi: boolean; radial: boolean; }
type UploadedFieldType = BuilderField['type'];
type BuilderColumn = BuilderField & {
  uploadedType?: UploadedFieldType;
  isVirtual?: boolean;
  virtualKind?: 'rowCount' | 'distinctRecordCount' | 'recordPercentage';
  discoveryScore?: number;
  defaultAggregation?: Aggregation;
};
type QueryRow = Record<string, string | number>;
interface FieldStats { nullPercentage: string; nullCount: number; distinctValues: number; sampleValues: string[]; }
interface FieldGroup { key: string; label: string; helper: string; fields: BuilderColumn[]; }
interface CompatibilityRow { label: string; allowed: boolean; reason: string; }

const TECHNICAL_FIELD_PATTERNS = [
  /^_/, /(^|\.)(id|key)$/i, /(^|\.)(uuid|guid|hash|checksum|etag)$/i, /(^|\.)(path|xpath|selector|locator)$/i,
  /(^|\.)(css|html|node|raw|debug|trace|stack)$/i, /(^|\.)(schema|parser|metadata|system|internal|config|version|source|upload|file)/i
];

const FRIENDLY_ACRONYMS = new Set(['id', 'url', 'uri', 'uuid', 'guid', 'api', 'json', 'xml', 'html', 'css', 'sql', 'ui', 'ip']);

@Component({
  selector: 'app-dashboard-builder',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, WidgetTileComponent, AiAssistantComponent],
  template: `
    <div class="builder" [class.dragging]="dragging">
      <!-- Toolbar -->
      <div class="toolbar">
        <div class="tb-left">
          <button class="add-widget" (click)="beginNewWidget()" title="Start building a new widget" aria-label="Start building a new widget">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            Add Widget
          </button>
          <div class="divider"></div>
          <button class="tb-icon" title="Reset" aria-label="Reset query builder" (click)="startOver()"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg></button>
          <div class="divider"></div>
          <button class="view-data" routerLink="/data">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3h18v18H3z"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg>
            View Uploaded Data
          </button>
        </div>
        <div class="tb-right">
          <input class="dashboard-name" [(ngModel)]="dashboardName" placeholder="Dashboard name" aria-label="Dashboard name" />
          <button class="tb-text" (click)="openDashboardPage()" [disabled]="!committedWidgets.length">Open Dashboard Page</button>
          <button class="tb-save" (click)="saveDashboard()" [disabled]="saving || !committedWidgets.length">{{ saving ? 'Saving...' : 'Save Dashboard' }}</button>
        </div>
      </div>

      <div class="body">
        <!-- LEFT: available columns (multi-select) -->
        <aside class="rail" [class.mini]="railWidth < 150" [style.width.px]="railWidth">
          <div class="rail-head">FIELD EXPLORER</div>
          <div class="rail-hint">Search business fields by default. Technical metadata stays collapsed unless you need it.</div>
          <div class="rail-hint loading" *ngIf="builderLoading">Loading dataset fields...</div>
          <input class="field-search" [(ngModel)]="fieldSearch" (ngModelChange)="onFieldSearchChange()" placeholder="Search business fields..." />
          <ng-container *ngFor="let group of fieldGroupList; trackBy: trackFieldGroup">
            <div class="rail-group" (click)="toggleGroup(group.key)">
              <span>{{ expandedGroups.has(group.key) ? '▾' : '▸' }} {{ group.label }}<ng-container *ngIf="group.key === 'advanced'"> ({{ group.fields.length }})</ng-container></span>
              <b *ngIf="group.key !== 'advanced'">{{ group.fields.length }}</b>
            </div>
            <div class="rail-group-help" [hidden]="!expandedGroups.has(group.key)">{{ group.helper }}</div>
            <div class="col-item" *ngFor="let c of group.fields; trackBy: trackField" [class.active]="isSelected(c)" [hidden]="!expandedGroups.has(group.key)" draggable="true" tabindex="0" (keyup.enter)="autoAddField(c)" (dragstart)="startFieldDrag(c)" (click)="autoAddField(c)">
              <span class="col-badge" [ngClass]="c.type">{{ glyph(c.uploadedType || c.type) }}</span>
              <span class="col-name">
                {{ displayName(c) }}
                <small><span class="type-badge">{{ c.type }}</span> {{ fieldSummary(c) }}</small>
              </span>
              <span class="col-actions">
                <button type="button" class="role-pill" *ngIf="canBeDimension(c)" [class.active]="isDimension(c)" (click)="toggleDimension(c); $event.stopPropagation()">{{ isDimension(c) ? 'Remove' : 'Add ' + suggestedRole(c) }}</button>
                <button type="button" class="role-pill" *ngIf="canBeMeasure(c)" [class.active]="isMeasure(c)" (click)="toggleMeasure(c); $event.stopPropagation()">{{ isMeasure(c) ? 'Remove' : (c.type === 'number' ? 'Add Measure' : 'Count') }}</button>
              </span>
            </div>
          </ng-container>
        </aside>
        <div class="rail-resizer" (mousedown)="startDrag($event)" (dblclick)="toggleRail()"><span class="grip"></span></div>

        <!-- CENTER -->
        <section class="center">
          <div class="section-card dataset-card">
            <div class="section-intro"><span>1. Select Dataset</span><p>Confirm the dataset loaded for this dashboard.</p></div>
            <div><span>Dataset</span><b>{{ datasetName() }}</b></div>
            <div><span>Source</span><b>{{ upload.fileName || 'Backend dataset' }}</b></div>
            <div><span>Rows</span><b>{{ uploadedTable?.rows?.length || 0 | number }}</b></div>
            <div><span>Fields</span><b>{{ availableColumns.length }}</b></div>
            <div><span>Uploaded</span><b>{{ upload.datasetDetails?.uploadedAt ? (upload.datasetDetails?.uploadedAt | date:'medium') : 'Unknown' }}</b></div>
            <label class="table-select"><span>2. Select Table</span>
            <select [(ngModel)]="selectedTableIndex" (ngModelChange)="switchTable($event)" [disabled]="upload.tables.length <= 1" aria-label="Select table">
              <option *ngFor="let table of upload.tables; let i = index" [ngValue]="i">{{ table.name }}</option>
            </select>
            </label>
          </div>

          <div class="guidance-card" aria-live="polite">
            <span>CURRENT STEP</span>
            <b>{{ nextStepTitle }}</b>
            <p>{{ nextStepDetail }}</p>
          </div>

          <!-- Stepper -->
          <div class="stepper" aria-label="Dashboard builder workflow">
            <div class="stp" [class.done]="upload.hasData"><span class="stp-num">1</span> Select Dataset</div>
            <div class="stp" [class.done]="!!queryModel.table"><span class="stp-num">2</span> Select Table</div>
            <div class="stp" [class.active]="!queryModel.dimensions.length" [class.done]="queryModel.dimensions.length"><span class="stp-num">3</span> Choose Dimensions</div>
            <div class="stp" [class.active]="queryModel.dimensions.length && !queryModel.measures.length" [class.done]="queryModel.measures.length"><span class="stp-num">4</span> Choose Measures</div>
            <div class="stp" [class.done]="queryModel.measures.length"><span class="stp-num">5</span> Select Aggregation</div>
            <div class="stp" [class.done]="queryModel.filters.length"><span class="stp-num">6</span> Apply Filters</div>
            <div class="stp" [class.active]="hasColumns() && !selectedViz" [class.done]="!!selectedViz"><span class="stp-num">7</span> Select Visualization</div>
            <div class="stp" [class.active]="canRunCurrentQuery && (!resultSet.columns.length || resultStale)" [class.done]="resultSet.columns.length && !resultStale"><span class="stp-num">8</span> Preview</div>
            <div class="stp" [class.active]="canAddWidget"><span class="stp-num">9</span> Save Widget</div>
            <div class="stp" [class.done]="committedWidgets.length"><span class="stp-num">10</span> Dashboard Page</div>
          </div>

          <div class="step-panel">
            <div class="field-inspector" *ngIf="selectedField">
              <div><span>Selected Field</span><b>{{ displayName(selectedField) }}</b></div>
              <div><span>Datatype</span><b>{{ selectedField.type }}</b></div>
              <div><span>Suggested Role</span><b>{{ suggestedRole(selectedField) }}</b></div>
              <div><span>Null %</span><b>{{ nullPercentage(selectedField) }}</b></div>
              <div><span>Distinct</span><b>{{ distinctValues(selectedField) }}</b></div>
              <div><span>Samples</span><b>{{ sampleValues(selectedField).join(', ') || '—' }}</b></div>
              <button class="mini-btn add" (click)="autoAddField(selectedField)" [disabled]="!canAutoAdd(selectedField)">Add as {{ suggestedRole(selectedField) }}</button>
            </div>
            <!-- query builder -->
            <div class="sel-head">
              <h2>Query Builder</h2>
              <span class="sig" *ngIf="hasColumns()">{{ signatureText() }}</span>
            </div>
            <p class="section-helper">Build the query as a business question. SQL is available only when you choose to view it.</p>
            <div class="query-story" aria-label="Readable query summary">
              <div class="story-line" *ngFor="let line of queryStoryRows">
                <span>{{ line.label }}</span>
                <b>{{ line.value }}</b>
              </div>
            </div>
            <div class="query-grid">
              <div class="query-card drop-zone" (dragover)="allowFieldDrop($event, 'dimension')" (drop)="dropField('dimension')">
                <div class="section-label">3. CHOOSE DIMENSIONS</div>
                <p class="card-helper">Pick the categories, dates, or boolean fields to group by.</p>
                <div class="chips compact">
                  <span class="chip" *ngFor="let c of queryModel.dimensions">
                    <span class="col-badge sm" [ngClass]="c.type">{{ glyph(c.type) }}</span>
                    {{ displayName(c) }}
                    <button class="chip-x" (click)="toggleDimension(c)">✕</button>
                  </span>
                  <span class="chips-empty" *ngIf="!queryModel.dimensions.length">None selected</span>
                </div>
              </div>

              <div class="query-card drop-zone" (dragover)="allowFieldDrop($event, 'measure')" (drop)="dropField('measure')">
                <div class="section-label">4-5. CHOOSE MEASURES & AGGREGATIONS</div>
                <p class="card-helper">Choose the value to calculate, then select how it should be aggregated.</p>
                <div class="measure-row" *ngFor="let m of queryModel.measures">
                  <span class="chip measure-chip">
                    <span class="col-badge sm number">#</span>
                    {{ displayName(m.column) }}
                    <button class="chip-x" (click)="toggleMeasure(m.column)">✕</button>
                  </span>
                  <select [(ngModel)]="m.aggregation" (ngModelChange)="updateMeasureAlias(m)">
                    <option *ngFor="let agg of aggregationOptions(m.column)" [ngValue]="agg">{{ aggregationLabel(agg) }}</option>
                  </select>
                </div>
                <span class="chips-empty" *ngIf="!queryModel.measures.length">Add numeric measures from the left.</span>
              </div>
            </div>

            <div class="query-grid lower">
              <div class="query-card">
                <div class="section-label">6. APPLY FILTERS</div>
                <p class="card-helper">Narrow the result set. Incomplete filters will explain what is missing.</p>
                <div class="filter-row" *ngFor="let f of queryModel.filters; let i = index">
                  <select class="join-select" [(ngModel)]="f.join" (ngModelChange)="markQueryDirty()" [disabled]="i === 0">
                    <option [ngValue]="'AND'">AND</option>
                    <option [ngValue]="'OR'">OR</option>
                  </select>
                  <select [(ngModel)]="f.column" (ngModelChange)="markQueryDirty()">
                    <option *ngFor="let c of availableColumns" [ngValue]="c">{{ displayName(c) }}</option>
                  </select>
                  <select [(ngModel)]="f.operator" (ngModelChange)="markQueryDirty()">
                    <option *ngFor="let op of availableFilterOperators(f.column)" [ngValue]="op">{{ operatorLabel(op) }}</option>
                  </select>
                  <input *ngIf="filterNeedsValue(f)" [(ngModel)]="f.value" (ngModelChange)="markQueryDirty()" placeholder="Value" />
                  <input *ngIf="filterNeedsRange(f)" [(ngModel)]="f.valueTo" (ngModelChange)="markQueryDirty()" placeholder="To" />
                  <button class="mini-btn" (click)="removeFilter(i)">Remove</button>
                </div>
                <div class="filter-chips" *ngIf="queryModel.filters.length">
                  <span class="filter-chip" *ngFor="let chip of filterChipList">{{ chip }}</span>
                </div>
                <button class="mini-btn add" (click)="addFilter()" [class.disabled]="!availableColumns.length">Add Filter</button>
              </div>

              <div class="query-card">
                <div class="section-label">SORT & LIMIT</div>
                <p class="card-helper">Control result order and the number of preview rows.</p>
                <div class="sort-row">
                  <select [(ngModel)]="sortField" (ngModelChange)="setSortField($event)">
                    <option [ngValue]="''">No sort</option>
                    <option *ngFor="let field of queryFieldNameList" [ngValue]="field">{{ field }}</option>
                  </select>
                  <select [(ngModel)]="sortDirection" (ngModelChange)="setSortDirection($event)" [disabled]="!queryModel.sort">
                    <option [ngValue]="'asc'">ASC</option>
                    <option [ngValue]="'desc'">DESC</option>
                  </select>
                  <input class="limit-input" type="number" min="1" max="100" [(ngModel)]="queryModel.limit" (ngModelChange)="markQueryDirty()" />
                </div>
              </div>
            </div>

            <div class="query-actions">
              <button class="view-query" (click)="togglePreviewPanel()">{{ showPreviewPanel ? 'Hide Preview' : 'View Preview' }}</button>
              <button class="view-query secondary" (click)="addWidget()" [class.disabled]="!canAddWidget">{{ editingWidgetId ? 'Update Widget' : 'Save Widget' }}</button>
              <button class="view-query tertiary" (click)="showSqlQuery = !showSqlQuery">{{ showSqlQuery ? 'Hide SQL Query' : 'View SQL Query' }}</button>
              <span class="chips-empty" *ngIf="!canRunCurrentQuery">{{ previewGuidanceText }}</span>
              <span class="sig" *ngIf="canRunCurrentQuery && resultStale">Query changed — click Preview to refresh results.</span>
              <span class="sig saved" *ngIf="saveMessage">{{ saveMessage }}</span>
              <span class="sig error" *ngIf="queryError">{{ queryError }}</span>
            </div>

            <pre class="sql-preview" *ngIf="showSqlQuery">{{ sqlPreviewText || 'Select fields to generate SQL.' }}</pre>

            <div class="bi-issues" *ngIf="builderIssues.length" aria-live="polite">
              <div class="bi-issue" *ngFor="let issue of builderIssues" [ngClass]="issue.severity">
                <b>{{ issue.area | uppercase }}</b>
                <span>{{ issue.message }}</span>
                <small>{{ issue.enterprisePattern }}</small>
              </div>
            </div>

            <div class="chips result-fields" *ngIf="resultSet.columns.length">
              <span class="chip" *ngFor="let c of selectedCols">
                <span class="col-badge sm" [ngClass]="c.type">{{ glyph(c.uploadedType || c.type) }}</span>
                {{ displayName(c) }}
              </span>
            </div>

            <!-- compatible visualizations -->
            <div>
              <div class="section-label">7. SELECT VISUALIZATION</div>
              <p class="section-helper">Every chart type is shown. Disabled cards explain the missing requirement.</p>
              <div class="compat-panel" aria-label="Chart compatibility guidance">
                <div class="compat-row" *ngFor="let row of compatibilityRowList" [class.ok]="row.allowed" [class.no]="!row.allowed">
                  <span>{{ row.label }}</span>
                  <b>{{ row.allowed ? '✓ Compatible' : '✕ ' + row.reason }}</b>
                </div>
              </div>
              <div class="recommendations" *ngIf="chartRecommendations.length">
                <button *ngFor="let rec of chartRecommendations" (click)="pickViz(rec.chartType)" [class.active]="selectedViz === rec.chartType">
                  Recommended: {{ rec.label }} <span>{{ rec.reason }}</span>
                </button>
              </div>
              <div class="viz-grid">
                <button class="viz-card" *ngFor="let v of vizCards"
                        [class.active]="v.key === selectedViz"
                        [class.disabled]="!compatibilityByKey[v.key]?.allowed"
                      [disabled]="!compatibilityByKey[v.key]?.allowed"
                        [title]="compatibilityByKey[v.key]?.reason"
                        (click)="pickViz(v.key)">
                  <span class="vc-ic" [innerHTML]="v.iconSafe"></span>
                  <span class="vc-label">{{ v.label }}</span>
                  <span class="vc-desc">{{ v.desc }}</span>
                  <span class="vc-req" [class.bad]="!compatibilityByKey[v.key]?.allowed">{{ compatibilityByKey[v.key]?.reason }}</span>
                </button>
              </div>
            </div>

            <!-- preview -->
            <div class="preview" *ngIf="showPreviewPanel">
              <div class="preview-split">
                <div class="preview-meta">
                  <span>8. Preview</span>
                  <b *ngIf="resultSet.columns.length">{{ resultSet.rows.length | number }} rows · {{ resultSet.executionTimeMs }} ms</b>
                  <b *ngIf="!resultSet.columns.length">{{ canRunCurrentQuery ? 'Click Preview to execute the current query.' : previewGuidanceText }}</b>
                </div>
                <div class="table-preview preview-card">
                  <div class="preview-section-title">Preview Data</div>
                  <table *ngIf="previewColumns.length">
                    <thead><tr><th *ngFor="let c of previewColumns" [title]="c">{{ c }}</th></tr></thead>
                    <tbody>
                      <tr *ngFor="let row of previewRows"><td *ngFor="let cell of row" [class.numeric]="isNumericCell(cell)" [title]="cellTitle(cell)">{{ formatCell(cell) }}</td></tr>
                    </tbody>
                  </table>
                  <div class="ph compact" *ngIf="!previewColumns.length"><p>{{ canRunCurrentQuery ? 'Preview data will appear after you click Preview.' : previewGuidanceText }}</p></div>
                </div>
                <div class="chart-pane preview-card">
                  <div class="preview-section-title">{{ selectedViz ? selectedVizLabel() + ' Preview' : 'Chart Preview' }}</div>
                  <div class="chart-wrap" *ngIf="selectedViz && resultSet.columns.length && isChartViz(selectedViz)"><canvas #previewCanvas></canvas></div>

                  <div class="kpi-preview" *ngIf="selectedViz === 'kpi' && resultSet.columns.length">
                    <div class="kpi-big">{{ previewKpi | number }}</div>
                    <div class="kpi-cap">{{ kpiPreviewLabel }}</div>
                    <div class="kpi-context">{{ kpiPreviewCaption }}</div>
                  </div>
                  <div class="ph compact" *ngIf="!selectedViz || !resultSet.columns.length || selectedViz === 'table'"><p>{{ !selectedViz ? 'Choose a visualization to see a chart preview.' : selectedViz === 'table' && resultSet.columns.length ? 'Table output is shown in Preview Data.' : 'Run Preview to render the chart.' }}</p></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- RIGHT: AI assistant + style options -->
        <aside class="right">
          <app-ai-assistant [fields]="availableColumns" (applyToChart)="applyAiIntent($event)"></app-ai-assistant>
          <div class="right-divider"></div>
          <div class="right-head">Widget Properties</div>
          <label class="prop-field">
            <span>Widget Name</span>
            <input [(ngModel)]="widgetTitle" placeholder="Auto-generated title" />
          </label>
          <div class="section-title">DISPLAY</div>
          <label class="check-row">
            <input type="checkbox" [(ngModel)]="showLegend" (ngModelChange)="refreshPreview()" />
            <span>Legend</span>
          </label>
          <label class="check-row">
            <input type="checkbox" [(ngModel)]="showAxisTitles" (ngModelChange)="refreshPreview()" [disabled]="!isChartViz(selectedViz)" />
            <span>Axis titles</span>
          </label>
          <div *ngIf="showAxisTitles && isChartViz(selectedViz)" class="axis-fields">
            <label class="prop-field">
              <span>X Axis</span>
              <input [(ngModel)]="xAxisTitle" (ngModelChange)="refreshPreview()" />
            </label>
            <label class="prop-field">
              <span>Y Axis</span>
              <input [(ngModel)]="yAxisTitle" (ngModelChange)="refreshPreview()" />
            </label>
          </div>
          <div *ngIf="!selectedViz" class="right-hint">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#cbd5e1" stroke-width="1.5"><circle cx="13.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="10.5" r="2.5"/><circle cx="8.5" cy="7.5" r="2.5"/><circle cx="6.5" cy="12.5" r="2.5"/><path d="M12 2a10 10 0 0 0 0 20 3 3 0 0 0 0-6 2 2 0 0 1 0-4 3 3 0 0 0 0-6z"/></svg>
            <p>Select a compatible visualization to configure the widget.</p>
          </div>
          <div *ngIf="selectedViz && isChartViz(selectedViz)">
            <div class="section-title">COLOR PALETTE</div>
            <div class="palette">
              <span class="sw" *ngFor="let c of palette; let i = index" [style.background]="c" [class.sel]="i === selPalette" (click)="setPalette(i)"></span>
            </div>
            <div class="section-title">LEGEND POSITION</div>
            <div class="legend-seg">
              <button *ngFor="let p of ['Bottom','Right','Top']" [class.active]="p === legendPos" (click)="setLegend(p)">{{ p }}</button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  `,
  styles: [`
    .builder { display: flex; flex-direction: column; height: 100%; min-height: 0; background: #f4f6fb; overflow: hidden; }
    .builder.dragging { user-select: none; cursor: col-resize; }
    .toolbar { min-height: 56px; background: white; border-bottom: 1px solid #e8ebf2; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 20px; flex-shrink: 0; }
    .tb-left { display: flex; align-items: center; gap: 6px; }
    .add-widget { display: inline-flex; align-items: center; gap: 7px; background: #2563eb; color: white; border: none; padding: 8px 15px; border-radius: 9px; font-size: 13px; font-weight: 600; cursor: pointer; }
    .add-widget:hover { background: #1d4ed8; }
    .divider { width: 1px; height: 24px; background: #e2e8f0; margin: 0 8px; }
    .tb-icon { width: 34px; height: 34px; border: none; background: none; border-radius: 8px; color: #64748b; cursor: pointer; display: flex; align-items: center; justify-content: center; }
    .tb-icon:hover { background: #f1f5f9; color: #2563eb; }
    .view-data { display: inline-flex; align-items: center; gap: 7px; background: #eff6ff; color: #2563eb; border: 1px solid #bfdbfe; padding: 8px 14px; border-radius: 9px; font-size: 13px; font-weight: 600; cursor: pointer; }
    .view-data:hover { background: #dbeafe; }
    button:disabled, button.disabled { opacity: 0.45; cursor: not-allowed; }
    .tb-right { display: flex; align-items: center; gap: 10px; }
    .dashboard-name { width: 190px; }
    .tb-text { background: none; border: none; color: #475569; font-size: 13px; font-weight: 600; cursor: pointer; padding: 8px 12px; }
    .tb-text:hover { color: #2563eb; }
    .tb-save { background: white; border: 1px solid #2563eb; color: #2563eb; padding: 8px 20px; border-radius: 9px; font-size: 13px; font-weight: 600; cursor: pointer; }
    .tb-save:hover { background: #eff6ff; }

    .body { flex: 1; display: flex; min-height: 0; overflow: hidden; }

    /* Left column list */
    .rail { background: white; border-right: 1px solid #e8ebf2; padding: 16px 12px; overflow-y: auto; overflow-x: hidden; flex-shrink: 0; min-height: 0; max-width: min(400px, 45vw); }
    .rail-head { font-size: 10.5px; font-weight: 700; color: #94a3b8; letter-spacing: 0.6px; padding: 6px 10px 4px; }
    .rail-hint { font-size: 11px; color: #94a3b8; padding: 0 10px 12px; line-height: 1.4; }
    .rail-hint.loading { color: #2563eb; font-weight: 700; }
    .col-item { width: 100%; display: flex; align-items: center; gap: 10px; padding: 10px 12px; background: white; border: 1.5px solid #e8ebf2; border-radius: 10px; cursor: pointer; text-align: left; margin-bottom: 6px; transition: all 0.15s ease; }
    .col-item:hover { border-color: #93c5fd; background: #f8fbff; }
    .col-item.active { border-color: #2563eb; background: #eff6ff; }
    .col-badge { width: 20px; height: 20px; border-radius: 6px; display: flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 800; flex-shrink: 0; }
    .col-badge.sm { width: 16px; height: 16px; font-size: 9px; }
    .col-badge.number { background: #dbeafe; color: #2563eb; }
    .col-badge.string { background: #f1f5f9; color: #64748b; }
    .col-badge.date { background: #dcfce7; color: #059669; }
    .col-name { flex: 1; font-size: 13px; font-weight: 600; color: #0f172a; }
    .col-name small { display: block; color: #94a3b8; font-size: 10.5px; font-weight: 600; margin-top: 2px; text-transform: uppercase; }
    .type-badge { display: inline-flex; align-items: center; border: 1px solid #e2e8f0; border-radius: 999px; padding: 1px 5px; margin-right: 5px; background: #f8fafc; color: #64748b; font-size: 9px; font-weight: 900; }
    .col-actions { display: flex; gap: 4px; flex-wrap: wrap; justify-content: flex-end; }
    .role-pill { border: 1px solid #dbeafe; color: #2563eb; background: #f8fbff; border-radius: 999px; padding: 4px 7px; font-size: 10px; font-weight: 700; line-height: 1; cursor: pointer; }
    .role-pill.active { background: #2563eb; border-color: #2563eb; color: white; }
    .role-pill.disabled { opacity: 0.4; cursor: not-allowed; }
    .rail.mini .rail-head, .rail.mini .rail-hint, .rail.mini .col-name, .rail.mini .col-actions { display: none; }
    .rail.mini .col-item { justify-content: center; padding: 10px 0; }

    .rail-resizer { width: 7px; flex-shrink: 0; cursor: col-resize; background: transparent; display: flex; align-items: center; justify-content: center; transition: background 0.15s ease; }
    .rail-resizer:hover, .builder.dragging .rail-resizer { background: #e8ebf2; }
    .rail-resizer .grip { width: 2px; height: 32px; background: #cbd5e1; border-radius: 2px; }
    .rail-resizer:hover .grip { background: #2563eb; }
    .field-search { width: 100%; margin: 0 0 10px; }
    .rail-group { display: flex; justify-content: space-between; align-items: center; padding: 8px 10px; margin-top: 6px; font-size: 11px; font-weight: 800; color: #64748b; cursor: pointer; text-transform: uppercase; letter-spacing: 0.35px; }
    .rail-group b { color: #94a3b8; font-size: 11px; }
    .rail-group-help { color: #94a3b8; font-size: 11px; line-height: 1.35; padding: 0 10px 8px; }

    .center { flex: 1 1 auto; min-width: 0; min-height: 0; padding: 24px; overflow-y: auto; overflow-x: hidden; }
    .section-card { background: white; border: 1px solid #e8ebf2; border-radius: 14px; padding: 16px; margin-bottom: 16px; }
    .dataset-card { display: grid; grid-template-columns: 1.25fr repeat(5, minmax(0, 1fr)) 1.1fr; gap: 12px; }
    .section-intro { border-right: 1px solid #eef1f6; padding-right: 12px; }
    .section-intro p, .section-helper, .card-helper { margin: 0; color: #64748b; font-size: 12px; line-height: 1.45; }
    .section-helper { margin: -4px 0 14px; }
    .card-helper { margin: -6px 0 12px; }
    .dataset-card div { min-width: 0; }
    .dataset-card span { display: block; color: #94a3b8; font-size: 10.5px; font-weight: 800; text-transform: uppercase; margin-bottom: 5px; }
    .dataset-card b { display: block; color: #0f172a; font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .dataset-card select { width: 100%; }
    .table-select { min-width: 0; }
    .guidance-card { border: 1px solid #bfdbfe; background: #eff6ff; border-radius: 12px; padding: 14px 16px; margin-bottom: 16px; }
    .guidance-card span { display: block; color: #2563eb; font-size: 10.5px; font-weight: 900; letter-spacing: 0.45px; margin-bottom: 4px; }
    .guidance-card b { display: block; color: #0f172a; font-size: 15px; margin-bottom: 3px; }
    .guidance-card p { margin: 0; color: #475569; font-size: 12.5px; line-height: 1.45; }
    .canvas-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin-bottom: 16px; }
    .canvas-widget.wide { grid-column: 1 / -1; }
    .canvas-widget { border-radius: 12px; min-width: 0; }
    .canvas-widget.drag-target { outline: 2px dashed #93c5fd; outline-offset: 4px; }
    .widget-actions { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 6px; }
    .widget-actions button { border: 1px solid #dbe3ef; background: white; color: #64748b; border-radius: 7px; padding: 5px 8px; font-size: 11px; font-weight: 700; cursor: pointer; }
    .widget-actions button:hover { color: #2563eb; border-color: #bfdbfe; }
    .widget-actions button.danger:hover { color: #dc2626; border-color: #fecaca; background: #fef2f2; }
    .canvas-divider { display: flex; align-items: center; gap: 12px; margin: 8px 0 20px; font-size: 12px; color: #94a3b8; font-weight: 600; }
    .canvas-divider::before, .canvas-divider::after { content: ''; flex: 1; height: 1px; background: #e8ebf2; }

    .stepper { display: flex; align-items: center; gap: 8px; margin-bottom: 24px; flex-wrap: wrap; }
    .stp { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; color: #94a3b8; }
    .stp-num { width: 24px; height: 24px; border-radius: 50%; background: #e2e8f0; color: #94a3b8; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 700; }
    .stp.active { color: #2563eb; } .stp.active .stp-num { background: #2563eb; color: white; }
    .stp.done { color: #059669; } .stp.done .stp-num { background: #059669; color: white; }

    .step-panel { background: white; border: 1px solid #e8ebf2; border-radius: 14px; padding: 26px; min-width: 0; }
    .field-inspector { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 10px; border: 1px solid #eef1f6; background: #fbfcfe; border-radius: 10px; padding: 12px; margin-bottom: 16px; align-items: center; }
    .field-inspector span { display: block; font-size: 10px; font-weight: 800; color: #94a3b8; text-transform: uppercase; margin-bottom: 4px; }
    .field-inspector b { display: block; color: #0f172a; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .sel-head { display: flex; align-items: baseline; gap: 12px; margin-bottom: 12px; }
    .sel-head h2 { margin: 0; font-size: 17px; font-weight: 800; color: #0f172a; }
    .sig { font-size: 12px; color: #2563eb; font-weight: 600; background: #eff6ff; padding: 3px 10px; border-radius: 20px; }
    .sig.error { color: #b91c1c; background: #fef2f2; }
    .query-story { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; border: 1px solid #dbeafe; background: #f8fbff; border-radius: 12px; padding: 10px; margin-bottom: 16px; }
    .story-line { min-width: 0; border-right: 1px solid #dbeafe; padding-right: 8px; }
    .story-line:last-child { border-right: none; }
    .story-line span { display: block; font-size: 10px; font-weight: 800; color: #2563eb; text-transform: uppercase; letter-spacing: 0.35px; margin-bottom: 4px; }
    .story-line b { display: block; color: #0f172a; font-size: 12px; line-height: 1.35; overflow: hidden; text-overflow: ellipsis; }
    .chips { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 22px; min-height: 34px; align-items: center; }
    .chips.compact { margin-bottom: 0; min-height: 30px; }
    .chip { display: inline-flex; align-items: center; gap: 7px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 6px 8px 6px 8px; font-size: 13px; font-weight: 600; color: #0f172a; }
    .measure-chip { margin-right: auto; }
    .chip-x { background: none; border: none; color: #94a3b8; cursor: pointer; font-size: 11px; padding: 0 2px; }
    .chip-x:hover { color: #ef4444; }
    .chips-empty { font-size: 13px; color: #94a3b8; }

    .query-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin-bottom: 16px; }
    .query-grid.lower { align-items: stretch; }
    .query-card { border: 1px solid #eef1f6; border-radius: 10px; background: #fbfcfe; padding: 14px; min-width: 0; }
    .drop-zone { transition: border-color 0.15s ease, background 0.15s ease; }
    .drop-zone:hover { border-color: #bfdbfe; background: #f8fbff; }
    .measure-row, .filter-row, .sort-row { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
    .join-select { max-width: 72px; flex: 0 0 72px !important; }
    select, input { border: 1px solid #dbe3ef; border-radius: 8px; background: white; color: #0f172a; font-size: 12px; padding: 7px 9px; min-width: 0; }
    .filter-row select, .filter-row input { flex: 1; }
    .filter-chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
    .filter-chip { display: inline-flex; align-items: center; border: 1px solid #bfdbfe; background: #eff6ff; color: #1d4ed8; border-radius: 999px; padding: 5px 8px; font-size: 11px; font-weight: 800; }
    .sort-row select { flex: 1; }
    .limit-input { width: 72px; }
    .mini-btn { border: 1px solid #dbe3ef; background: white; color: #64748b; border-radius: 8px; padding: 7px 10px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .mini-btn:hover { color: #2563eb; border-color: #bfdbfe; }
    .mini-btn.add { margin-top: 4px; }
    .mini-btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .sql-preview { margin: 10px 0 0; border-radius: 8px; background: #0f172a; color: #dbeafe; padding: 12px; font-size: 11px; line-height: 1.5; overflow: auto; white-space: pre-wrap; }
    .query-actions { display: flex; align-items: center; gap: 10px; margin-bottom: 18px; }
    .view-query { background: #0f172a; color: white; border: none; border-radius: 9px; padding: 8px 16px; font-size: 13px; font-weight: 700; cursor: pointer; }
    .view-query:disabled, .view-query.disabled { opacity: 0.45; cursor: not-allowed; }
    .view-query.secondary { background: #2563eb; }
    .sig.saved { color: #059669; background: #ecfdf5; }
    .result-fields { margin-bottom: 18px; }
    .bi-issues { display: grid; gap: 8px; margin: -4px 0 18px; }
    .bi-issue { border: 1px solid #e2e8f0; border-left-width: 4px; border-radius: 9px; padding: 9px 11px; background: #fbfcfe; }
    .bi-issue.error { border-left-color: #ef4444; background: #fff7f7; }
    .bi-issue.warning { border-left-color: #f59e0b; background: #fffbeb; }
    .bi-issue.info { border-left-color: #2563eb; background: #eff6ff; }
    .bi-issue b { display: block; font-size: 10px; color: #64748b; margin-bottom: 3px; }
    .bi-issue span { display: block; font-size: 12.5px; font-weight: 700; color: #0f172a; }
    .bi-issue small { display: block; margin-top: 3px; font-size: 11.5px; color: #64748b; line-height: 1.35; }

    .section-label { font-size: 10.5px; font-weight: 700; color: #94a3b8; letter-spacing: 0.5px; margin-bottom: 12px; }
    .compat-panel { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 8px; margin-bottom: 14px; }
    .compat-row { display: flex; justify-content: space-between; gap: 10px; border: 1px solid #e8ebf2; border-radius: 9px; padding: 8px 10px; background: white; }
    .compat-row span { color: #0f172a; font-size: 12px; font-weight: 800; }
    .compat-row b { font-size: 11.5px; font-weight: 800; text-align: right; line-height: 1.3; }
    .compat-row.ok { border-color: #bbf7d0; background: #f0fdf4; }
    .compat-row.ok b { color: #059669; }
    .compat-row.no b { color: #b45309; }
    .recommendations { display: flex; gap: 8px; flex-wrap: wrap; margin: -4px 0 14px; }
    .recommendations button { border: 1px solid #bfdbfe; background: #eff6ff; color: #1d4ed8; border-radius: 999px; padding: 7px 11px; font-size: 11.5px; font-weight: 800; cursor: pointer; }
    .recommendations button.active { background: #2563eb; color: white; }
    .recommendations span { display: inline; font-weight: 600; opacity: 0.8; }
    .viz-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; margin-bottom: 24px; }
    .viz-card { background: white; border: 1.5px solid #e8ebf2; border-radius: 12px; padding: 16px 12px; display: flex; flex-direction: column; align-items: center; gap: 6px; cursor: pointer; text-align: center; transition: all 0.15s ease; }
    .viz-card:hover { border-color: #2563eb; box-shadow: 0 6px 18px rgba(37,99,235,0.1); }
    .viz-card.active { border-color: #2563eb; background: #eff6ff; }
    .viz-card.disabled { opacity: 0.5; cursor: not-allowed; background: #fafbfc; box-shadow: none; border-color: #eef1f6; }
    .viz-card.disabled:hover { border-color: #eef1f6; }
    .vc-ic { color: #2563eb; display: flex; }
    .viz-card.disabled .vc-ic { color: #cbd5e1; }
    .vc-ic svg { width: 26px; height: 26px; }
    .vc-label { font-size: 12px; font-weight: 700; color: #0f172a; }
    .vc-desc { font-size: 11px; color: #64748b; line-height: 1.3; }
    .vc-req { font-size: 10.5px; color: #94a3b8; line-height: 1.3; }
    .vc-req.bad { color: #f59e0b; }

    .preview { border: 1px solid #eef1f6; border-radius: 10px; background: #fbfcfe; min-height: 300px; padding: 18px; min-width: 0; overflow: hidden; }
    .preview-split { width: 100%; min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr) minmax(260px, 0.85fr); gap: 18px; align-items: stretch; }
    .preview-meta { grid-column: 1 / -1; background: #0f172a; color: #dbeafe; border-radius: 10px; padding: 12px; }
    .preview-meta span { display: block; font-size: 10.5px; font-weight: 800; color: #93c5fd; text-transform: uppercase; margin-bottom: 6px; }
    .preview-meta pre { margin: 0 0 8px; white-space: pre-wrap; font-size: 11px; line-height: 1.45; }
    .preview-meta b { color: white; font-size: 12px; }
    .preview-section-title { width: 100%; font-size: 10.5px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.35px; margin-bottom: 8px; }
    .preview-card { border: 1px solid #eef1f6; background: white; border-radius: 10px; padding: 12px; min-height: 220px; }
    .chart-pane { min-width: 0; min-height: 0; display: flex; flex-direction: column; align-items: stretch; justify-content: center; }
    .ph { text-align: center; color: #94a3b8; }
    .ph.compact { display: flex; align-items: center; justify-content: center; height: 160px; }
    .ph svg { margin-bottom: 12px; }
    .ph p { margin: 0; font-size: 13px; } .ph b { color: #2563eb; }
    .chart-wrap { width: 100%; min-width: 0; height: 320px; min-height: 240px; position: relative; }
    .chart-wrap canvas { display: block; max-width: 100%; max-height: 100%; }
    .kpi-preview { text-align: center; }
    .kpi-big { font-size: 52px; font-weight: 800; color: #0f172a; letter-spacing: -1px; }
    .kpi-cap { font-size: 13px; color: #94a3b8; margin-top: 4px; text-transform: capitalize; }
    .kpi-context { font-size: 12px; color: #64748b; font-weight: 700; margin-top: 12px; }
    .table-preview { width: 100%; min-width: 0; max-height: 360px; overflow: auto; }
    .table-preview table { width: 100%; min-width: max-content; border-collapse: collapse; }
    .table-preview th { text-align: left; padding: 10px 12px; font-size: 11px; font-weight: 800; color: #475569; text-transform: uppercase; border-bottom: 1px solid #eef1f6; white-space: nowrap; position: sticky; top: 0; background: white; z-index: 1; max-width: 180px; overflow: hidden; text-overflow: ellipsis; }
    .table-preview td { padding: 10px 12px; font-size: 13px; color: #334155; border-bottom: 1px solid #f4f6fb; white-space: nowrap; max-width: 240px; overflow: hidden; text-overflow: ellipsis; }
    .table-preview td.numeric { text-align: right; font-variant-numeric: tabular-nums; color: #0f172a; }
    .table-preview tbody tr:nth-child(even) { background: #fbfcfe; }

    .right { flex: 0 0 360px; width: 360px; min-height: 0; background: white; border-left: 1px solid #e8ebf2; padding: 18px; overflow-y: auto; overflow-x: hidden; }
    .right app-ai-assistant { display: block; margin: -18px -18px 18px; }
    .right-divider { height: 1px; background: #e8ebf2; margin: 0 -18px 18px; }
    .right-head { font-size: 14px; font-weight: 700; color: #0f172a; margin-bottom: 16px; }
    .prop-field { display: grid; gap: 6px; margin-bottom: 14px; }
    .prop-field span, .check-row span { font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.35px; }
    .prop-field input { width: 100%; }
    .check-row { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
    .check-row input { width: auto; }
    .axis-fields { border: 1px solid #eef1f6; background: #fbfcfe; border-radius: 10px; padding: 10px; margin-bottom: 16px; }
    .right-hint { text-align: center; color: #94a3b8; padding: 24px 8px; }
    .right-hint svg { margin-bottom: 10px; }
    .right-hint p { font-size: 12.5px; line-height: 1.5; margin: 0; }
    .section-title { font-size: 10.5px; font-weight: 700; color: #94a3b8; letter-spacing: 0.5px; margin-bottom: 12px; }
    .palette { display: flex; gap: 10px; margin-bottom: 24px; flex-wrap: wrap; }
    .sw { width: 26px; height: 26px; border-radius: 7px; cursor: pointer; border: 2px solid transparent; transition: all 0.15s ease; }
    .sw.sel { border-color: #0f172a; transform: scale(1.1); }
    .legend-seg { display: flex; background: #f1f5f9; border-radius: 9px; padding: 3px; }
    .legend-seg button { flex: 1; border: none; background: none; padding: 7px; font-size: 12px; font-weight: 600; color: #64748b; border-radius: 7px; cursor: pointer; }
    .legend-seg button.active { background: white; color: #0f172a; box-shadow: 0 1px 2px rgba(0,0,0,0.08); }

    @media (max-width: 1200px) {
      .rail { width: 190px; }
      .right { flex-basis: 300px; width: 300px; }
      .query-grid, .preview-split, .dataset-card, .field-inspector { grid-template-columns: 1fr; }
      .section-intro { border-right: none; border-bottom: 1px solid #eef1f6; padding: 0 0 10px; }
      .query-story { grid-template-columns: 1fr; }
      .story-line { border-right: none; border-bottom: 1px solid #dbeafe; padding: 0 0 8px; }
      .story-line:last-child { border-bottom: none; padding-bottom: 0; }
      .measure-row, .filter-row, .sort-row { flex-wrap: wrap; align-items: stretch; }
      .filter-row select, .filter-row input, .measure-row select, .sort-row select { flex: 1 1 150px; }
      .query-actions { flex-wrap: wrap; }
    }
    @media (max-width: 900px) {
      .builder { height: auto; min-height: 100%; overflow: visible; }
      .toolbar, .tb-left, .tb-right { flex-wrap: wrap; }
      .toolbar { align-items: flex-start; }
      .body { display: block; overflow: visible; }
      .rail { width: auto !important; max-width: none; max-height: 42vh; overflow-y: auto; border-right: none; border-bottom: 1px solid #e8ebf2; }
      .rail.mini .rail-head, .rail.mini .rail-hint, .rail.mini .col-name, .rail.mini .col-actions { display: revert; }
      .rail.mini .col-item { justify-content: flex-start; padding: 10px 12px; }
      .rail-resizer { display: none; }
      .center { overflow: visible; padding: 16px; }
      .right { width: auto; max-height: none; overflow: visible; border-left: none; border-top: 1px solid #e8ebf2; }
      .right app-ai-assistant { margin: -18px -18px 18px; }
      .canvas-grid, .viz-grid { grid-template-columns: 1fr; }
      .step-panel { padding: 16px; }
    }
    @media (max-width: 560px) {
      .toolbar { padding: 10px 12px; }
      .add-widget, .view-data, .tb-text, .tb-save, .view-query, .mini-btn { width: 100%; justify-content: center; }
      .tb-left, .tb-right, .query-actions { width: 100%; }
      .divider { display: none; }
      .col-item, .chip, .measure-row, .filter-row, .sort-row { align-items: stretch; }
      .col-actions, .role-pill, .filter-row select, .filter-row input, .measure-row select, .sort-row select, .limit-input { width: 100%; }
      .dataset-card { padding: 12px; }
      .preview { padding: 12px; }
      .chart-wrap { height: 260px; }
    }
  `]
})
export class DashboardBuilderComponent implements OnInit {
  selectedCols: BuilderColumn[] = [];
  selectedViz: string | null = null;
  vizCards: VizCard[];
  availableColumns: BuilderColumn[] = [];
  uploadedTable: DataTable | null = null;
  selectedTableIndex = 0;
  fieldSearch = '';
  selectedField: BuilderColumn | null = null;
  expandedGroups = new Set<string>(['suggested', 'dimensions', 'measures', 'dates']);
  builderLoading = false;
  fieldGroupList: FieldGroup[] = [];
  queryStoryRows: { label: string; value: string }[] = [];
  compatibilityRowList: CompatibilityRow[] = [];
  compatibilityByKey: Partial<Record<string, CompatibilityResult>> = {};
  filterChipList: string[] = [];
  queryFieldNameList: string[] = [];
  sqlPreviewText = '';
  showSqlQuery = false;
  showPreviewPanel = false;
  previewGuidanceText = '';
  canRunCurrentQuery = false;
  canAddWidget = false;
  dashboardWidgetCount = 0;
  addWidgetTitle = 'Save current chart to the dashboard page';
  nextStepTitle = 'Load a dataset';
  nextStepDetail = 'The builder will show available fields after a dataset is loaded.';

  aggregations: Aggregation[] = this.aggregationRules.allAggregations;
  filterOperators: FilterOperator[] = ['=', '!=', '>', '>=', '<', '<=', 'contains', 'startsWith', 'endsWith', 'between', 'in', 'notIn', 'isNull', 'isNotNull'];
  queryModel: QueryModel = { table: '', dimensions: [], measures: [], filters: [], sort: null, limit: 12 };
  resultSet: QueryResultSet = { columns: [], rows: [], sql: '', executionTimeMs: 0 };
  resultStale = false;
  saving = false;
  saveMessage = '';
  queryError = '';
  dashboardName = '';
  widgetTitle = '';
  showLegend = true;
  showAxisTitles = true;
  xAxisTitle = '';
  yAxisTitle = '';
  builderIssues: BuilderIssue[] = [];
  chartRecommendations: ChartRecommendation[] = [];
  sortField = '';
  sortDirection: SortDirection = 'asc';

  selPalette = 0;
  legendPos = 'Bottom';
  palette = ['#2563eb', '#64748b', '#cbd5e1', '#1e293b', '#93c5fd'];

  committedWidgets: WidgetSpec[] = [];
  editingWidgetId: number | null = null;
  private widgetSeq = 0;
  private draggedField: BuilderColumn | null = null;
  private fieldStats = new Map<string, FieldStats>();
  draggedWidgetIndex: number | null = null;
  trackWidget = (_: number, w: WidgetSpec) => w.id;
  trackFieldGroup = (_: number, group: { key: string }) => group.key;
  trackField = (_: number, field: BuilderColumn) => field.path ?? field.name;

  previewKpi = 0;
  kpiPreviewLabel = '';
  kpiPreviewCaption = '';
  previewColumns: string[] = [];
  previewRows: (string | number)[][] = [];

  railWidth = 240;
  dragging = false;
  private dragStartX = 0;
  private dragStartW = 0;
  private lastWidth = 240;

  private _canvas?: HTMLCanvasElement;
  private chart?: Chart;

  @ViewChild('previewCanvas') set canvasRef(ref: ElementRef<HTMLCanvasElement> | undefined) {
    this._canvas = ref?.nativeElement;
    if (this._canvas) setTimeout(() => this.renderChart(), 0);
  }

  constructor(
    public compat: ChartCompatibilityService,
    private sanitizer: DomSanitizer,
    public upload: UploadService,
    private workspace: DashboardWorkspaceService,
    private router: Router,
    private aggregationRules: AggregationValidationService,
    private compatibilityRules: BuilderCompatibilityService,
    private sqlGenerator: SqlGeneratorService,
    private queryRunner: QueryExecutionService,
    private builderValidation: BuilderValidationService,
    private chartRecommender: ChartRecommendationService,
    private chartDataTransform: ChartDataTransformService
  ) {
    this.vizCards = compat.vizTypes.map(v => ({ ...v, iconSafe: this.sanitizer.bypassSecurityTrustHtml(v.icon) }));
    this.refreshCachedViewState();
  }

  async ngOnInit(): Promise<void> {
    await this.loadBackendTable();
    this.committedWidgets = this.workspace.getDraftWidgets();
    this.widgetSeq = this.committedWidgets.reduce((max, widget) => Math.max(max, widget.id), 0);
  }

  private async loadBackendTable(): Promise<void> {
    this.builderLoading = true;
    try {
      await this.withTimeout(this.upload.ensureDatasetLoaded(), 12000, 'Dataset loading timed out. Use View Uploaded Data to reload or upload another dataset.');
      this.uploadedTable = this.upload.hasData ? this.upload.tables[0] : null;
      this.availableColumns = this.uploadedTable ? this.columnsFromUploadedTable(this.uploadedTable) : [];
      this.rebuildFieldStats();
      this.queryModel.table = this.uploadedTable?.name ?? '';
      this.selectedField = this.availableColumns[0] ?? null;
      this.startOver(false);
    } catch (error) {
      this.queryError = error instanceof Error ? error.message : 'Dataset loading failed.';
      this.refreshBuilderState();
    } finally {
      this.builderLoading = false;
    }
  }

  private withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error(message)), timeoutMs);
      promise.then(value => {
        window.clearTimeout(timer);
        resolve(value);
      }).catch(error => {
        window.clearTimeout(timer);
        reject(error);
      });
    });
  }

  private initializeStarterQuery(): void {
    const dimensions = this.availableColumns
      .filter(field => this.canBeDimension(field))
      .sort((a, b) => this.starterFieldScore(a) - this.starterFieldScore(b));
    const dimension = dimensions[0] ?? null;
    const measure = this.availableColumns.find(field => this.canBeMeasure(field) && field.type === 'number')
      ?? this.availableColumns.find(field => this.canBeMeasure(field) && field.name !== dimension?.name)
      ?? dimension;

    if (!measure && !dimension) {
      this.refreshBuilderState();
      return;
    }

    this.queryModel = {
      table: this.uploadedTable?.name ?? '',
      dimensions: dimension ? [dimension] : [],
      measures: measure ? [this.createMeasure(measure)] : [],
      filters: [],
      sort: null,
      limit: 12
    };
    this.selectedField = dimension ?? measure ?? this.availableColumns[0] ?? null;
    this.syncSelectedColumns();
    this.syncWidgetProperties();
    this.refreshBuilderState();
    this.selectedViz = this.defaultVisualization();
    this.syncWidgetProperties();
    if (this.canRunQuery()) {
      this.runQuery();
    }
  }

  private starterFieldScore(field: BuilderColumn): number {
    const distinct = this.distinctValues(field);
    const cardinalityScore = distinct > 0 && distinct <= 12 ? 0 : distinct > 12 && distinct <= 30 ? 20 : 40;
    const typeScore = field.type === 'boolean' ? 10 : field.type === 'date' ? 15 : 0;
    return cardinalityScore + typeScore + this.displayName(field).length / 100;
  }

  private defaultVisualization(): string | null {
    const preferred = this.queryModel.dimensions.length ? ['bar', 'pie', 'hbar', 'line', 'table'] : ['kpi', 'table'];
    return preferred.find(key => this.allowed(key)) ?? this.vizCards.find(viz => this.allowed(viz.key))?.key ?? null;
  }

  private columnsFromUploadedTable(table: DataTable): BuilderColumn[] {
    const tableFields = table.columns.map((name, index) => {
      const metadata = this.upload.datasetFields.find(field => (field.fieldPath || field.fieldName) === name || field.fieldName === name);
      const uploadedType = metadata ? this.typeFromMetadata(metadata) : this.inferUploadedType(table, index);
      return { name, path: metadata?.fieldPath || name, index, uploadedType, nullable: metadata?.isNullable, isObject: metadata?.isObject, isArray: metadata?.isArray, type: uploadedType };
    });
    const tableNames = new Set(table.columns);
    const metadataOnly = this.upload.datasetFields
      .filter(field => !tableNames.has(field.fieldPath || field.fieldName))
      .map(field => {
        const type = this.typeFromMetadata(field);
        return { name: field.fieldPath || field.fieldName, path: field.fieldPath || field.fieldName, uploadedType: type, nullable: field.isNullable, isObject: field.isObject, isArray: field.isArray, type };
      });
    const discoveredFields: BuilderColumn[] = [...tableFields, ...metadataOnly];
    return discoveredFields
      .concat(this.virtualMeasures(discoveredFields))
      .sort((a, b) => this.fieldRank(a) - this.fieldRank(b) || this.displayName(a).localeCompare(this.displayName(b)));
  }

  private virtualMeasures(fields: BuilderColumn[]): BuilderColumn[] {
    const hasUsefulNumericField = fields.some(field => field.type === 'number' && this.columnValues(field).some(value => this.toNumber(value as string | number) !== null));
    const rowCountMeasure: BuilderColumn = { name: 'Row Count', path: '__rowCount', type: 'number', uploadedType: 'number', isVirtual: true, virtualKind: 'rowCount', defaultAggregation: 'count' };
    if (hasUsefulNumericField) return [rowCountMeasure];
    return [
      rowCountMeasure,
      { name: '__distinctRecordCount', path: '__distinctRecordCount', type: 'number', uploadedType: 'number', isVirtual: true, virtualKind: 'distinctRecordCount', defaultAggregation: 'sum' },
      { name: '__recordPercentage', path: '__recordPercentage', type: 'number', uploadedType: 'number', isVirtual: true, virtualKind: 'recordPercentage', defaultAggregation: 'sum' }
    ];
  }

  private typeFromMetadata(field: { dataType: string; isObject?: boolean; isArray?: boolean }): UploadedFieldType {
    if (field.isArray) return 'array';
    if (field.isObject) return 'object';
    const dataType = field.dataType?.toUpperCase() ?? '';
    if (['NUMBER', 'INT', 'INTEGER', 'FLOAT', 'DOUBLE', 'LONG', 'DECIMAL', 'BIGDECIMAL', 'SHORT'].includes(dataType)) return 'number';
    if (['DATE', 'DATETIME', 'TIMESTAMP', 'TIME'].includes(dataType)) return 'date';
    if (dataType === 'BOOLEAN') return 'boolean';
    return 'string';
  }

  private inferUploadedType(table: DataTable, index: number): UploadedFieldType {
    const declared = table.types[index];
    if (declared === 'num' || declared === 'money') return 'number';
    if (declared === 'date') return 'date';

    const values = table.rows.map(row => row[index]).filter(value => value !== '' && value !== null && value !== undefined);
    if (!values.length) return 'string';
    if (values.every(value => this.isBooleanLike(value))) return 'boolean';
    if (values.every(value => this.toNumber(value) !== null)) return 'number';
    if (values.every(value => !isNaN(Date.parse(String(value))))) return 'date';
    return 'string';
  }

  private meta(viz: string): ChartMeta {
    const m: Record<string, ChartMeta> = {
      bar: { t: 'bar', axis: 'x', fill: false, multi: false, radial: false },
      hbar: { t: 'bar', axis: 'y', fill: false, multi: false, radial: false },
      stacked: { t: 'bar', axis: 'x', fill: false, multi: false, radial: false },
      line: { t: 'line', axis: 'x', fill: false, multi: false, radial: false },
      area: { t: 'line', axis: 'x', fill: true, multi: false, radial: false },
      pie: { t: 'pie', axis: 'x', fill: false, multi: true, radial: false },
      donut: { t: 'doughnut', axis: 'x', fill: false, multi: true, radial: false },
      radar: { t: 'radar', axis: 'x', fill: true, multi: false, radial: true },
      polar: { t: 'polarArea', axis: 'x', fill: false, multi: true, radial: true },
      scatter: { t: 'scatter', axis: 'x', fill: false, multi: false, radial: false }
    };
    return m[viz];
  }

  // ---- selection ----
  glyph(t: string): string { return t === 'number' ? '#' : t === 'date' ? '◷' : t === 'boolean' ? 'T' : t === 'array' ? '[]' : t === 'object' ? '{}' : 'A'; }
  displayName(field: BuilderField | BuilderColumn): string {
    const raw = field.name || field.path || '';
    const lastSegment = raw.split(/[.\[\]/]+/).filter(Boolean).pop() ?? raw;
    return lastSegment
      .replace(/[_-]+/g, ' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .map(part => FRIENDLY_ACRONYMS.has(part.toLowerCase()) ? part.toUpperCase() : part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
      .join(' ');
  }
  isSelected(c: BuilderColumn): boolean { return this.isDimension(c) || this.isMeasure(c); }
  isDimension(c: BuilderColumn): boolean { return this.queryModel.dimensions.some(s => s.name === c.name); }
  isMeasure(c: BuilderColumn): boolean { return this.queryModel.measures.some(m => m.column.name === c.name); }
  hasColumns(): boolean { return this.queryColumns().length > 0; }
  allowed(key: string): boolean { return this.compatibility(key).allowed; }
  isChartViz(key: string | null): boolean { return !!key && key !== 'kpi' && key !== 'table'; }

  signatureText(): string {
    const cols = this.queryColumns();
    const s = {
      str: cols.filter(c => c.type === 'string' || c.type === 'boolean').length,
      date: cols.filter(c => c.type === 'date').length,
      num: cols.filter(c => c.type === 'number').length
    };
    const parts: string[] = [];
    if (s.str) parts.push(`${s.str} categor${s.str > 1 ? 'ies' : 'y'}`);
    if (s.date) parts.push(`${s.date} date`);
    if (s.num) parts.push(`${s.num} number${s.num > 1 ? 's' : ''}`);
    return parts.join(' · ');
  }

  datasetName(): string { return this.upload.datasetDetails?.name || this.upload.fileName || this.uploadedTable?.name || 'Uploaded dataset'; }

  switchTable(index: number) {
    this.selectedTableIndex = index;
    this.uploadedTable = this.upload.tables[index] ?? null;
    this.availableColumns = this.uploadedTable ? this.columnsFromUploadedTable(this.uploadedTable) : [];
    this.rebuildFieldStats();
    this.selectedField = this.availableColumns[0] ?? null;
    this.refreshCachedViewState();
    this.startOver();
  }

  private buildFieldGroups(): FieldGroup[] {
    const fields = this.filteredFields();
    const technicalFields = fields.filter(field => this.isAdvancedField(field));
    const dimensionFields = fields.filter(field => this.isAnalysisDimension(field));
    const businessMeasures = fields.filter(field => this.isAnalysisMeasure(field));
    const dateFields = fields.filter(field => this.isDateField(field));
    const suggestedFields = fields
      .filter(field => !this.isAdvancedField(field) && (this.isAnalysisDimension(field) || this.isAnalysisMeasure(field) || this.isDateField(field)))
      .sort((a, b) => this.fieldRank(a) - this.fieldRank(b))
      .slice(0, 12);
    return [
      { key: 'suggested', label: 'Suggested Fields', helper: 'Highest ranked fields based on cardinality, data type, samples, and null percentage.', fields: suggestedFields },
      { key: 'dimensions', label: 'Business Dimensions', helper: 'Business categories used for By groups and chart labels.', fields: dimensionFields },
      { key: 'measures', label: 'Business Measures', helper: 'Business values used for Analyze calculations.', fields: businessMeasures },
      { key: 'dates', label: 'Dates', helper: 'Date, time, timestamp, ISO date string, and epoch timestamp fields.', fields: dateFields },
      { key: 'advanced', label: 'Technical Fields', helper: 'Internal identifiers, paths, hashes, metadata-only, and high-cardinality fields. Hidden by default.', fields: technicalFields }
    ];
  }

  private buildQueryStory(): { label: string; value: string }[] {
    return [
      { label: 'Analyze', value: this.measurePhrase() },
      { label: 'By', value: this.dimensionPhrase() },
      { label: 'Where', value: this.filterPhrase() },
      { label: 'Sort', value: this.sortPhrase() },
      { label: 'Limit', value: `${this.queryModel.limit || 0} rows` }
    ];
  }

  private buildCompatibilityRows(): CompatibilityRow[] {
    return this.vizCards.map(viz => {
      const result = this.compatibilityByKey[viz.key] ?? this.compatibility(viz.key);
      return { label: viz.label, allowed: result.allowed, reason: result.reason };
    });
  }

  selectedVizLabel(): string {
    return this.vizCards.find(viz => viz.key === this.selectedViz)?.label ?? 'Visualization';
  }

  private measurePhrase(): string {
    if (!this.queryModel.measures.length) return 'Select a numeric or countable measure';
    return this.queryModel.measures.map(measure => measure.alias).join(', ');
  }

  private dimensionPhrase(): string {
    if (!this.queryModel.dimensions.length) return 'No dimensions selected';
    return this.queryModel.dimensions.map(field => this.displayName(field)).join(', ');
  }

  private filterPhrase(): string {
    if (!this.queryModel.filters.length) return 'No filters';
    return this.queryModel.filters.map((filter, index) => `${index === 0 ? '' : filter.join + ' '}${this.filterPhraseFor(filter)}`).join(' ');
  }

  private filterPhraseFor(filter: QueryFilter): string {
    const value = this.filterNeedsValue(filter) ? ` ${filter.value || '...'}` : '';
    const valueTo = this.filterNeedsRange(filter) ? ` and ${filter.valueTo || '...'}` : '';
    return `${this.displayName(filter.column)} ${this.operatorLabel(filter.operator)}${value}${valueTo}`;
  }

  private sortPhrase(): string {
    return this.queryModel.sort ? `${this.queryModel.sort.field} ${this.queryModel.sort.direction.toUpperCase()}` : 'Not sorted';
  }

  private filteredFields(): BuilderColumn[] {
    const query = this.fieldSearch.trim().toLowerCase();
    const fields = this.availableColumns;
    return query ? fields.filter(field => this.fieldSearchText(field).includes(query)) : fields;
  }

  private fieldSearchText(field: BuilderColumn): string {
    return `${field.name} ${field.path ?? ''} ${this.displayName(field)} ${this.sampleValues(field).join(' ')}`.toLowerCase();
  }

  onFieldSearchChange() { this.refreshCachedViewState(); }
  toggleGroup(key: string) { this.expandedGroups.has(key) ? this.expandedGroups.delete(key) : this.expandedGroups.add(key); }
  selectField(field: BuilderColumn) { this.selectedField = field; }
  canBeDimension(field: BuilderColumn): boolean { return this.isAnalysisDimension(field) || this.isDateField(field); }
  canBeMeasure(field: BuilderColumn): boolean { return this.isAnalysisMeasure(field); }
  suggestedRole(field: BuilderColumn): string {
    if (field.type === 'number') return 'Measure';
    if (field.type === 'date') return 'Date';
    if (field.type === 'object') return 'Object';
    if (field.type === 'array') return 'Array';
    return 'Dimension';
  }
  canAutoAdd(field: BuilderColumn): boolean { return this.canBeDimension(field) || this.canBeMeasure(field); }

  fieldSubtitle(field: BuilderColumn): string {
    const sample = this.sampleValues(field)[0];
    const role = this.isAdvancedField(field) ? 'Technical' : this.isAnalysisMeasure(field) && field.type !== 'number' ? 'Countable' : this.suggestedRole(field);
    return `${role} · ${field.type}${sample ? ' · e.g. ' + sample : ''}`;
  }

  fieldSummary(field: BuilderColumn): string {
    const sample = this.sampleValues(field)[0];
    if (sample) return `Sample: ${sample}`;
    if (!this.hasRuntimeValues(field)) return 'Metadata only';
    if (this.isAdvancedField(field)) return 'Technical metadata';
    if (this.isAnalysisMeasure(field)) return field.type === 'number' ? 'Business metric' : 'Countable business field';
    if (this.isDateField(field)) return 'Business date';
    return 'Business category';
  }

  private isNeverChartField(field: BuilderColumn): boolean {
    return this.isAdvancedField(field);
  }

  private isAdvancedField(field: BuilderColumn): boolean {
    if (field.isVirtual) return false;
    if (field.type === 'object' || field.type === 'array') return true;
    if (!this.hasRuntimeValues(field)) return true;
    const name = `${field.path ?? ''}.${field.name}`.replace(/^\./, '');
    const stats = this.statsFor(field);
    const values = this.sampleValues(field);
    if (TECHNICAL_FIELD_PATTERNS.some(pattern => pattern.test(name) || pattern.test(field.name))) return true;
    if (values.some(value => this.isIdentifierLike(value))) return true;
    if ((field.type === 'string' || field.type === 'number') && stats.distinctValues > 50 && stats.distinctValues >= this.runtimeRowCount() * 0.8) return true;
    return false;
  }

  private isAnalysisDimension(field: BuilderColumn): boolean {
    if (field.isVirtual || this.isAdvancedField(field) || this.isDateField(field)) return false;
    if (field.type === 'boolean') return true;
    if (field.type !== 'string') return false;
    const stats = this.statsFor(field);
    const rowCount = Math.max(1, this.runtimeRowCount());
    return stats.distinctValues > 0 && stats.distinctValues <= Math.max(30, rowCount * 0.5);
  }

  private isAnalysisMeasure(field: BuilderColumn): boolean {
    if (field.isVirtual) return true;
    if (!this.hasRuntimeValues(field) || this.isAdvancedField(field) || this.isDateField(field)) return false;
    return field.type === 'number' && !this.looksLikeEpochTimestamp(field);
  }

  private isDateField(field: BuilderColumn): boolean {
    if (field.isVirtual || this.isAdvancedField(field)) return false;
    if (field.type === 'date') return true;
    const values = this.sampleValues(field);
    if (!values.length) return false;
    if (field.type === 'string' && values.every(value => this.isIsoDateLike(value))) return true;
    return field.type === 'number' && this.looksLikeEpochTimestamp(field);
  }

  private hasRuntimeValues(field: BuilderColumn): boolean {
    if (field.isVirtual) return true;
    return this.columnValues(field).some(value => value !== '' && value !== null && value !== undefined);
  }

  private isIdentifierLike(value: string): boolean {
    const text = String(value ?? '').trim();
    if (!text) return false;
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(text)) return true;
    if (/^[0-9a-f]{24,}$/i.test(text)) return true;
    if (/^[A-Za-z0-9_-]{28,}$/.test(text) && /\d/.test(text)) return true;
    return false;
  }

  private isIsoDateLike(value: string): boolean {
    const text = String(value ?? '').trim();
    return /^\d{4}-\d{2}-\d{2}([T\s].*)?$/.test(text) && !Number.isNaN(Date.parse(text));
  }

  private looksLikeEpochTimestamp(field: BuilderColumn): boolean {
    const values = this.columnValues(field).map(value => this.toNumber(value)).filter((value): value is number => value !== null);
    if (!values.length) return false;
    return values.every(value => (value >= 946684800 && value <= 4102444800) || (value >= 946684800000 && value <= 4102444800000));
  }

  private fieldRank(field: BuilderColumn): number {
    const stats = this.statsFor(field);
    const nullRate = this.nullRate(field);
    let score = 100;
    if (this.isAdvancedField(field)) score -= 80;
    if (this.isAnalysisDimension(field)) score += 30;
    if (this.isAnalysisMeasure(field)) score += 25;
    if (this.isDateField(field)) score += 18;
    if (field.isVirtual) score += 12;
    if (stats.distinctValues > 1 && stats.distinctValues <= 30) score += 20;
    if (nullRate < 0.1) score += 15;
    if (nullRate > 0.5) score -= 25;
    return -score;
  }

  autoAddField(field: BuilderColumn) {
    this.selectedField = field;
    if (!this.canAutoAdd(field)) return;
    field.type === 'number' ? this.addFieldAs(field, 'measure') : this.addFieldAs(field, 'dimension');
  }

  startFieldDrag(field: BuilderColumn) { this.draggedField = field; }

  allowFieldDrop(event: DragEvent, role: 'dimension' | 'measure') {
    if (!this.draggedField) return;
    const allowed = role === 'measure' ? this.canBeMeasure(this.draggedField) : this.canBeDimension(this.draggedField);
    if (allowed) event.preventDefault();
  }

  dropField(role: 'dimension' | 'measure') {
    if (!this.draggedField) return;
    this.addFieldAs(this.draggedField, role);
    this.draggedField = null;
  }

  nullPercentage(field: BuilderColumn): string {
    return this.statsFor(field).nullPercentage;
  }

  distinctValues(field: BuilderColumn): number {
    return this.statsFor(field).distinctValues;
  }

  sampleValues(field: BuilderColumn): string[] {
    return this.statsFor(field).sampleValues;
  }

  compatibleCharts(field: BuilderColumn): string[] { return this.compatibilityRules.compatibleCharts(field); }

  isAggregationValid(field: BuilderColumn, aggregation: Aggregation): boolean { return this.aggregationRules.isValid(field, aggregation); }
  aggregationOptions(field: BuilderColumn): Aggregation[] { return this.aggregationRules.validAggregations(field); }
  aggregationLabel(aggregation: Aggregation): string { return aggregation === 'countDistinct' ? 'COUNT DISTINCT' : aggregation.toUpperCase(); }
  operatorLabel(operator: FilterOperator): string {
    const labels: Record<FilterOperator, string> = {
      '=': '=', '!=': '!=', '>': '>', '>=': '>=', '<': '<', '<=': '<=', contains: 'Contains', startsWith: 'Starts With', endsWith: 'Ends With', between: 'Between', in: 'IN', notIn: 'NOT IN', isNull: 'IS NULL', isNotNull: 'IS NOT NULL'
    };
    return labels[operator];
  }
  filterNeedsValue(filter: QueryFilter): boolean { return !['isNull', 'isNotNull'].includes(filter.operator); }
  filterNeedsRange(filter: QueryFilter): boolean { return filter.operator === 'between'; }
  filterChips(): string[] { return this.queryModel.filters.map(filter => this.filterPhraseFor(filter)); }
  availableFilterOperators(field: BuilderColumn): FilterOperator[] {
    const equality: FilterOperator[] = ['=', '!=', 'isNull', 'isNotNull'];
    if (field.type === 'number' || field.type === 'date') return ['=', '!=', '>', '>=', '<', '<=', 'between', 'in', 'notIn', 'isNull', 'isNotNull'];
    if (field.type === 'string') return ['=', '!=', 'contains', 'startsWith', 'endsWith', 'in', 'notIn', 'isNull', 'isNotNull'];
    if (field.type === 'boolean') return equality;
    return ['isNull', 'isNotNull'];
  }

  toggleDimension(c: BuilderColumn) {
    if (this.isDimension(c)) {
      this.queryModel.dimensions = this.queryModel.dimensions.filter(s => s.name !== c.name);
    } else {
      this.queryModel.measures = this.queryModel.measures.filter(m => m.column.name !== c.name);
      this.queryModel.dimensions = [...this.queryModel.dimensions, c];
    }
    this.markQueryDirty();
  }

  toggleMeasure(c: BuilderColumn) {
    if (!this.canBeMeasure(c)) return;
    if (this.isMeasure(c)) {
      this.queryModel.measures = this.queryModel.measures.filter(m => m.column.name !== c.name);
    } else {
      this.queryModel.dimensions = this.queryModel.dimensions.filter(s => s.name !== c.name);
      this.queryModel.measures = [...this.queryModel.measures, this.createMeasure(c)];
    }
    this.markQueryDirty();
  }

  addFieldAs(field: BuilderColumn, role: 'dimension' | 'measure') {
    this.selectedField = field;
    if (role === 'dimension') {
      if (!this.canBeDimension(field) || this.isDimension(field)) return;
      this.queryModel.measures = this.queryModel.measures.filter(measure => measure.column.name !== field.name);
      this.queryModel.dimensions = [...this.queryModel.dimensions, field];
    } else {
      if (!this.canBeMeasure(field) || this.isMeasure(field)) return;
      this.queryModel.dimensions = this.queryModel.dimensions.filter(dimension => dimension.name !== field.name);
      this.queryModel.measures = [...this.queryModel.measures, this.createMeasure(field)];
    }
    this.markQueryDirty();
  }

  updateMeasureAlias(measure: QueryMeasure) {
    measure.alias = this.measureAlias(measure.column.name, measure.aggregation);
    this.markQueryDirty();
  }

  pickViz(key: string) {
    this.selectedViz = key;
    this.queryError = this.allowed(key) ? '' : this.compatibilityReason(key);
    this.showPreviewPanel = true;
    this.syncWidgetProperties(false);
    this.refreshBuilderState();
    if (this.canRunQuery() && (!this.resultSet.columns.length || this.resultStale)) {
      this.runQuery();
      return;
    }
    if (this.resultSet.columns.length) this.refreshPreview();
  }

  applyAiIntent(intent: UserIntent) {
    const dimension = this.findColumnByIntentName(intent.dimension, field => this.canBeDimension(field));
    const metric = this.findColumnByIntentName(intent.metric, field => this.canBeMeasure(field));
    const chartType = intent.chartType === 'auto' ? null : intent.chartType;

    this.queryModel.dimensions = dimension ? [dimension] : [];
    this.queryModel.measures = metric ? [this.createMeasure(metric)] : [];
    if (this.queryModel.measures[0] && this.aggregationRules.isValid(this.queryModel.measures[0].column, intent.aggregation)) {
      this.queryModel.measures[0].aggregation = intent.aggregation;
      this.updateMeasureAlias(this.queryModel.measures[0]);
    }

    this.selectedViz = chartType;
    this.showPreviewPanel = true;
    this.markQueryDirty();
    if (chartType) this.pickViz(chartType);
  }

  addFilter() {
    const defaultColumn = this.queryModel.dimensions[0]
      ?? this.selectedField
      ?? this.availableColumns.find(field => this.canBeDimension(field))
      ?? this.availableColumns[0];
    if (!defaultColumn) {
      this.queryError = 'Select a dataset field before adding a filter.';
      return;
    }
    this.queryModel.filters = [...this.queryModel.filters, { column: defaultColumn, operator: 'isNotNull', value: '', join: 'AND' }];
    this.markQueryDirty();
  }

  removeFilter(index: number) {
    this.queryModel.filters = this.queryModel.filters.filter((_, i) => i !== index);
    this.markQueryDirty();
  }

  setSortField(field: string) {
    this.sortField = field;
    this.queryModel.sort = field ? { field, direction: this.sortDirection } : null;
    this.markQueryDirty();
  }

  setSortDirection(direction: SortDirection) {
    this.sortDirection = direction;
    if (this.queryModel.sort) this.queryModel.sort = { ...this.queryModel.sort, direction };
    this.markQueryDirty();
  }

  markQueryDirty() {
    this.syncSelectedColumns();
    this.resultStale = true;
    this.queryError = '';
    this.refreshBuilderState();
    if (!this.selectedViz) this.selectedViz = this.defaultVisualization();
    this.syncWidgetProperties(false);
    if (this.canRunQuery()) {
      this.runQuery();
    } else {
      this.resultSet = { columns: [], rows: [], sql: '', executionTimeMs: 0 };
      this.previewKpi = 0;
      this.previewColumns = [];
      this.previewRows = [];
      this.destroyChart();
      this.refreshCachedViewState();
    }
  }

  canRunQuery(): boolean {
    return this.queryColumns().length > 0 && this.queryModel.limit > 0 && !this.hasBlockingQueryIssues();
  }

  queryFieldNames(): string[] {
    return [...this.queryModel.dimensions.map(c => c.name), ...this.queryModel.measures.map(m => m.alias)];
  }

  compatibilityReason(key: string): string {
    return this.compatibility(key).reason;
  }

  sqlPreview(): string {
    return this.sqlGenerator.generate(this.queryModel);
  }

  runQuery() {
    this.refreshBuilderState();
    if (!this.canRunQuery()) {
      this.queryError = this.previewGuidance();
      return;
    }
    try {
      const rows = this.sourceRows();
      this.resultSet = this.queryRunner.execute(this.queryModel, rows);
      this.previewColumns = this.resultSet.columns;
      this.previewRows = this.resultSet.rows;
      this.resultStale = false;
      this.queryError = '';
      this.refreshBuilderState();
      if (this.selectedViz) this.refreshPreview();
      this.refreshCachedViewState();
    } catch (error) {
      this.queryError = error instanceof Error ? error.message : 'Query preview failed.';
      this.refreshBuilderState();
      this.refreshCachedViewState();
    }
  }

  canAddCurrentWidget(): boolean {
    return !!this.selectedViz && this.resultSet.columns.length > 0 && !this.resultStale && this.allowed(this.selectedViz) && !this.builderValidation.hasBlockingIssues(this.builderIssues);
  }

  addWidgetGuidance(): string {
    if (!this.canRunQuery()) return this.previewGuidance();
    if (!this.resultSet.columns.length || this.resultStale) return 'Preview the latest query before saving a widget.';
    if (!this.selectedViz) return 'Select a visualization before saving a widget.';
    if (!this.allowed(this.selectedViz)) return this.compatibilityReason(this.selectedViz);
    const blocking = this.builderIssues.find(issue => issue.severity === 'error');
    return blocking?.message ?? 'Name the widget or save it to the dashboard page.';
  }

  previewGuidance(): string {
    if (!this.queryColumns().length) return 'Click a Dimension, Measure, or Date field to build a query.';
    if (!Number.isFinite(this.queryModel.limit) || this.queryModel.limit < 1) return 'Set a result limit of at least 1 before previewing.';
    const blocking = this.builderIssues.find(issue => issue.severity === 'error' && issue.area !== 'visualization' && issue.area !== 'state' && issue.area !== 'save');
    return blocking?.message ?? 'Resolve query blockers before preview.';
  }

  refreshPreview() {
    this.destroyChart();
    if (!this.selectedViz || !this.allowed(this.selectedViz) || !this.resultSet.columns.length) return;
    if (this.selectedViz === 'kpi') {
      const spec = this.specFor();
      this.previewKpi = spec.kpiTotal ?? 0;
      this.kpiPreviewLabel = spec.kpiLabel ?? '';
      this.kpiPreviewCaption = spec.kpiCaption ?? '';
      return;
    }
    if (this.selectedViz === 'table') { const s = this.specFor(); this.previewColumns = s.tableColumns ?? []; this.previewRows = s.tableRows ?? []; return; }
    if (this._canvas) setTimeout(() => this.renderChart(), 0);
  }

  startOver(useStarter = false) {
    this.queryModel = { table: this.uploadedTable?.name ?? '', dimensions: [], measures: [], filters: [], sort: null, limit: 12 };
    this.selectedCols = []; this.selectedViz = null; this.resultSet = { columns: [], rows: [], sql: '', executionTimeMs: 0 }; this.resultStale = false;
    this.sortField = ''; this.sortDirection = 'asc';
    this.previewKpi = 0; this.kpiPreviewLabel = ''; this.kpiPreviewCaption = ''; this.previewColumns = []; this.previewRows = [];
    this.widgetTitle = ''; this.showLegend = true; this.showAxisTitles = true; this.xAxisTitle = ''; this.yAxisTitle = ''; this.legendPos = 'Bottom';
    this.showSqlQuery = false; this.showPreviewPanel = false;
    this.destroyChart();
    this.queryError = '';
    this.editingWidgetId = null;
    if (useStarter) {
      this.initializeStarterQuery();
    } else {
      this.syncSelectedColumns();
      this.refreshBuilderState();
    }
  }

  beginNewWidget() {
    this.saveMessage = '';
    this.startOver(false);
  }

  togglePreviewPanel() {
    if (this.showPreviewPanel) {
      this.showPreviewPanel = false;
      return;
    }
    this.showPreviewPanel = true;
    if (this.canRunQuery() && (!this.resultSet.columns.length || this.resultStale)) {
      this.runQuery();
      return;
    }
    if (this.selectedViz && this.resultSet.columns.length) {
      this.refreshPreview();
    }
  }

  addWidget() {
    if (!this.canAddCurrentWidget() && this.canRunQuery()) {
      this.runQuery();
    }
    if (!this.canAddCurrentWidget()) {
      this.queryError = this.addWidgetGuidance();
      this.refreshBuilderState();
      return;
    }
    if (this.canAddCurrentWidget()) {
      const spec = this.specFor();
      spec.id = this.editingWidgetId ?? ++this.widgetSeq;
      spec.queryModel = this.cloneQueryModel();
      spec.sql = this.resultSet.sql;
      spec.executionTimeMs = this.resultSet.executionTimeMs;
      spec.rowCount = this.resultSet.rows.length;
      const existing = this.editingWidgetId ? this.committedWidgets.find(widget => widget.id === this.editingWidgetId) : null;
      spec.layout = existing?.layout ?? { x: (this.committedWidgets.length % 2) * 6, y: Math.floor(this.committedWidgets.length / 2), width: 6, height: 4 };
      this.committedWidgets = existing
        ? this.committedWidgets.map(widget => widget.id === spec.id ? spec : widget)
        : [...this.committedWidgets, spec];
      this.workspace.setDraftWidgets(this.committedWidgets);
      this.saveMessage = this.editingWidgetId ? 'Widget updated on the dashboard page.' : 'Widget added to the dashboard page.';
    }
    this.startOver(false);
  }
  removeWidget(id: number) {
    this.committedWidgets = this.committedWidgets.filter(w => w.id !== id);
    this.workspace.setDraftWidgets(this.committedWidgets);
  }

  dashboardWidgets(): WidgetSpec[] {
    const widgets = [...this.committedWidgets];
    if (this.canAddCurrentWidget()) {
      const current = this.specFor();
      current.id = 0;
      current.queryModel = this.cloneQueryModel();
      widgets.push(current);
    }
    return widgets;
  }

  openPreview() {
    const widgets = this.dashboardWidgets();
    if (!widgets.length) return;
    this.workspace.setDraftWidgets(widgets);
    this.router.navigate(['/preview']);
  }

  openDashboardPage() {
    if (!this.committedWidgets.length) return;
    this.workspace.setDraftWidgets(this.committedWidgets);
    this.router.navigate(['/dashboards']);
  }

  async saveDashboard() {
    const datasetId = this.upload.selectedDatasetId;
    const widgets = this.dashboardWidgets();
    if (!datasetId || !widgets.length) return;

    this.saving = true;
    this.saveMessage = '';
    try {
      const name = this.dashboardName.trim() || `${this.upload.fileName || 'Uploaded'} Dashboard`;
      const saved = await this.workspace.saveDashboard(datasetId, name, widgets);
      this.committedWidgets = this.workspace.widgetsFromSavedDashboard(saved);
      this.widgetSeq = this.committedWidgets.reduce((max, widget) => Math.max(max, widget.id), 0);
      this.startOver();
      this.saveMessage = `Saved dashboard #${saved.dashboardId}`;
    } catch (error) {
      this.saveMessage = '';
      this.queryError = error instanceof Error ? error.message : 'Dashboard save failed.';
    } finally {
      this.saving = false;
      this.refreshBuilderState();
    }
  }

  moveWidget(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= this.committedWidgets.length) return;
    const widgets = [...this.committedWidgets];
    [widgets[index], widgets[target]] = [widgets[target], widgets[index]];
    this.committedWidgets = widgets;
    this.workspace.setDraftWidgets(this.committedWidgets);
  }

  startWidgetDrag(index: number) {
    this.draggedWidgetIndex = index;
  }

  allowWidgetDrop(event: DragEvent) {
    if (this.draggedWidgetIndex !== null) event.preventDefault();
  }

  dropWidget(targetIndex: number) {
    if (this.draggedWidgetIndex === null || this.draggedWidgetIndex === targetIndex) return;
    const widgets = [...this.committedWidgets];
    const [dragged] = widgets.splice(this.draggedWidgetIndex, 1);
    widgets.splice(targetIndex, 0, dragged);
    this.committedWidgets = widgets;
    this.draggedWidgetIndex = null;
    this.workspace.setDraftWidgets(this.committedWidgets);
  }

  resizeWidget(widget: WidgetSpec) {
    widget.layout = { ...(widget.layout ?? { x: 0, y: 0, width: 6, height: 4 }), width: widget.layout?.width === 12 ? 6 : 12 };
    this.workspace.setDraftWidgets(this.committedWidgets);
  }

  editWidget(widget: WidgetSpec) {
    if (!widget.queryModel) return;
    const query = this.cloneStoredQuery(widget.queryModel as QueryModel);
    const tableIndex = this.upload.tables.findIndex(table => table.name === query.table);
    if (tableIndex >= 0 && tableIndex !== this.selectedTableIndex) {
      this.selectedTableIndex = tableIndex;
      this.uploadedTable = this.upload.tables[tableIndex] ?? null;
      this.availableColumns = this.uploadedTable ? this.columnsFromUploadedTable(this.uploadedTable) : [];
    }
    this.editingWidgetId = widget.id;
    this.queryModel = query;
    this.selectedViz = widget.viz;
    this.sortField = query.sort?.field ?? '';
    this.sortDirection = query.sort?.direction ?? 'asc';
    this.selPalette = Math.max(0, this.palette.indexOf(widget.primary));
    this.legendPos = widget.legendPosition ?? 'Bottom';
    this.widgetTitle = widget.title;
    this.showLegend = widget.showLegend;
    this.showAxisTitles = !!widget.showAxisTitles;
    this.xAxisTitle = widget.xAxisTitle ?? '';
    this.yAxisTitle = widget.yAxisTitle ?? '';
    this.syncSelectedColumns();
    this.runQuery();
    if (this.selectedViz) this.refreshPreview();
  }

  renameWidget(widget: WidgetSpec) {
    const title = window.prompt('Widget title', widget.title || 'Untitled widget');
    if (!title) return;
    widget.title = title;
    this.workspace.setDraftWidgets(this.committedWidgets);
  }

  duplicateWidget(widget: WidgetSpec) {
    const copy = JSON.parse(JSON.stringify(widget)) as WidgetSpec;
    copy.id = ++this.widgetSeq;
    copy.title = `${widget.title} Copy`;
    this.committedWidgets = [...this.committedWidgets, copy];
    this.workspace.setDraftWidgets(this.committedWidgets);
  }

  refreshWidget(widget: WidgetSpec) {
    if (widget.queryModel) {
      const query = widget.queryModel as QueryModel;
      const result = this.queryRunner.execute(query, this.sourceRows());
      const refreshed = this.specFromQueryResult(widget.viz, query, result, widget);
      this.committedWidgets = this.committedWidgets.map(existing => existing.id === widget.id ? refreshed : existing);
    }
    this.workspace.setDraftWidgets(this.committedWidgets);
  }

  changeWidgetChart(widget: WidgetSpec) {
    this.editWidget(widget);
    this.saveMessage = 'Choose a compatible visualization, then click Update Widget.';
  }

  exportWidget(widget: WidgetSpec) {
    const blob = new Blob([JSON.stringify(widget, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${(widget.title || 'dashboard-widget').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase()}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    this.saveMessage = 'Widget configuration exported.';
  }

  setPalette(i: number) { this.selPalette = i; if (this.isChartViz(this.selectedViz)) setTimeout(() => this.renderChart(), 0); }
  setLegend(p: string) { this.legendPos = p; if (this.isChartViz(this.selectedViz)) setTimeout(() => this.renderChart(), 0); }

  private findColumnByIntentName(name: string, predicate: (field: BuilderColumn) => boolean): BuilderColumn | null {
    const normalized = this.normalizeIntentName(name);
    if (!normalized) return null;
    return this.availableColumns.find(field => predicate(field) && this.normalizeIntentName(field.name) === normalized)
      ?? this.availableColumns.find(field => predicate(field) && this.normalizeIntentName(field.path ?? '') === normalized)
      ?? this.availableColumns.find(field => predicate(field) && (this.normalizeIntentName(field.name).includes(normalized) || this.normalizeIntentName(field.path ?? '').includes(normalized)))
      ?? null;
  }

  private normalizeIntentName(value: string): string {
    return String(value ?? '').trim().toLowerCase().replace(/[\s_.-]+/g, '');
  }

  // ---- resizable rail ----
  startDrag(e: MouseEvent) { this.dragging = true; this.dragStartX = e.clientX; this.dragStartW = this.railWidth; e.preventDefault(); }
  @HostListener('document:mousemove', ['$event'])
  onDrag(e: MouseEvent) { if (!this.dragging) return; this.railWidth = Math.min(400, Math.max(70, this.dragStartW + (e.clientX - this.dragStartX))); }
  @HostListener('document:mouseup')
  stopDrag() { if (this.dragging && this.railWidth > 150) this.lastWidth = this.railWidth; this.dragging = false; }
  toggleRail() { this.railWidth = this.railWidth < 150 ? this.lastWidth : 76; }

  private createMeasure(column: BuilderColumn): QueryMeasure {
    const aggregation = column.defaultAggregation ?? this.aggregationRules.defaultAggregation(column);
    return { column, aggregation, alias: this.measureAlias(column.name, aggregation) };
  }

  private measureAlias(name: string, aggregation: Aggregation): string {
    return `${this.aggregationLabel(aggregation)} ${this.displayName({ name, type: 'string' })}`;
  }

  private queryColumns(): BuilderColumn[] {
    return [...this.queryModel.dimensions, ...this.queryModel.measures.map(m => m.column)];
  }

  private syncSelectedColumns() {
    this.selectedCols = this.queryColumns();
  }

  private cloneQueryModel(): QueryModel {
    return {
      table: this.queryModel.table,
      dimensions: [...this.queryModel.dimensions],
      measures: this.queryModel.measures.map(m => ({ ...m })),
      filters: this.queryModel.filters.map(f => ({ ...f })),
      sort: this.queryModel.sort ? { ...this.queryModel.sort } : null,
      limit: this.queryModel.limit
    };
  }

  private cloneStoredQuery(query: QueryModel): QueryModel {
    return {
      table: query.table,
      dimensions: query.dimensions.map(field => ({ ...field })),
      measures: query.measures.map(measure => ({ ...measure, column: { ...measure.column } })),
      filters: query.filters.map(filter => ({ ...filter, column: { ...filter.column } })),
      sort: query.sort ? { ...query.sort } : null,
      limit: query.limit
    };
  }

  private compatibility(key: string): CompatibilityResult {
    return this.compatibilityRules.evaluate(key, this.queryModel);
  }

  private refreshBuilderState() {
    this.builderIssues = this.builderValidation.validate(this.queryModel, {
      hasDataset: this.upload.hasData,
      hasRuntimeRows: !!this.uploadedTable?.rows?.length,
      availableFields: this.availableColumns,
      result: this.resultSet,
      selectedViz: this.selectedViz,
      resultStale: this.resultStale,
      committedWidgetCount: this.committedWidgets.length,
      distinctValues: field => this.distinctValues(field as BuilderColumn)
    });
    this.chartRecommendations = this.chartRecommender.recommend(this.queryModel, this.vizCards, this.resultSet);
    this.refreshCachedViewState();
  }

  private refreshCachedViewState() {
    this.compatibilityByKey = this.vizCards.reduce((out, viz) => ({ ...out, [viz.key]: this.compatibility(viz.key) }), {} as Partial<Record<string, CompatibilityResult>>);
    this.fieldGroupList = this.buildFieldGroups();
    this.queryStoryRows = this.buildQueryStory();
    this.compatibilityRowList = this.buildCompatibilityRows();
    this.filterChipList = this.queryModel.filters.map(filter => this.filterPhraseFor(filter));
    this.queryFieldNameList = [...this.queryModel.dimensions.map(c => c.name), ...this.queryModel.measures.map(m => m.alias)];
    this.sqlPreviewText = this.sqlGenerator.generate(this.queryModel);
    this.canRunCurrentQuery = this.canRunQuery();
    this.canAddWidget = this.canAddCurrentWidget();
    this.dashboardWidgetCount = this.committedWidgets.length + (this.canAddWidget ? 1 : 0);
    this.previewGuidanceText = this.previewGuidance();
    this.addWidgetTitle = this.canAddWidget ? 'Save current chart to the dashboard page' : this.addWidgetGuidance();
    const nextStep = this.buildNextStep();
    this.nextStepTitle = nextStep.title;
    this.nextStepDetail = nextStep.detail;
  }

  private buildNextStep(): { title: string; detail: string } {
    if (this.builderLoading) return { title: 'Loading dataset', detail: 'Fields and preview data are being prepared.' };
    if (!this.upload.hasData) return { title: '1. Select Dataset', detail: 'Use View Uploaded Data to load data before building widgets.' };
    if (!this.queryModel.table) return { title: '2. Select Table', detail: 'Choose the table that contains the fields for this widget.' };
    if (!this.queryModel.dimensions.length) return { title: '3. Choose Dimensions', detail: 'Choose one category, date, or boolean field from the uploaded dataset.' };
    if (!this.queryModel.measures.length) return { title: '4. Choose Measures', detail: 'Select one Measure so the builder can calculate a value.' };
    if (this.queryModel.measures.some(measure => !measure.aggregation)) return { title: '5. Select Aggregation', detail: 'Add an Aggregation for every selected Measure.' };
    if (!this.canRunCurrentQuery) return { title: '6. Apply Filters', detail: this.previewGuidanceText };
    if (!this.selectedViz) return { title: '7. Select Visualization', detail: 'Choose a chart card. Incompatible cards explain what is missing.' };
    if (!this.resultSet.columns.length || this.resultStale) return { title: '8. Preview', detail: 'Review Preview Data and Chart Preview. Use View SQL Query only when needed.' };
    if (!this.canAddWidget) return { title: '9. Save Widget', detail: this.addWidgetTitle };
    if (!this.committedWidgets.length) return { title: '9. Save Widget', detail: 'Save this preview to create the first dashboard widget.' };
    return { title: '10. Dashboard Page', detail: `${this.committedWidgets.length} widget${this.committedWidgets.length === 1 ? '' : 's'} saved. Save this widget or continue editing.` };
  }

  private hasBlockingQueryIssues(): boolean {
    return this.builderIssues.some(issue => issue.severity === 'error' && issue.area !== 'visualization' && issue.area !== 'state' && issue.area !== 'save');
  }

  private sourceRows(): QueryRow[] {
    if (this.uploadedTable) {
      return this.uploadedTable.rows.map((row, rowIndex) => {
        const base = this.uploadedTable!.columns.reduce((out, name, index) => ({ ...out, [name]: row[index] ?? '' }), {} as QueryRow);
        return this.availableColumns.reduce((out, field) => {
          const value = field.isVirtual ? this.virtualFieldValue(field, rowIndex) : field.index !== undefined ? row[field.index] : this.resolveFieldValue(this.upload.datasetRows[rowIndex] ?? {}, field);
          return this.assignFieldValue(out, field, value);
        }, base);
      });
    }
    return [];
  }

  private columnValues(field: BuilderColumn): unknown[] {
    if (field.isVirtual) return Array.from({ length: this.runtimeRowCount() }, (_, index) => this.virtualFieldValue(field, index));
    if (this.uploadedTable && field.index !== undefined) return this.uploadedTable.rows.map(row => row[field.index!]);
    if (this.upload.datasetRows.length) return this.upload.datasetRows.map(row => this.resolveFieldValue(row, field));
    return [];
  }

  private virtualFieldValue(field: BuilderColumn, rowIndex: number): number {
    const total = Math.max(1, this.runtimeRowCount());
    if (field.virtualKind === 'recordPercentage') return 100 / total;
    if (field.virtualKind === 'distinctRecordCount') return 1;
    return 1;
  }

  private assignFieldValue(row: QueryRow, field: BuilderColumn, value: unknown): QueryRow {
    const cell = this.toQueryCell(value);
    return {
      ...row,
      [field.name]: cell,
      ...(field.path ? { [field.path]: cell } : {})
    };
  }

  private resolveFieldValue(row: Record<string, unknown>, field: BuilderColumn): unknown {
    const names = [field.path, field.name].filter((name): name is string => !!name);
    for (const name of names) {
      if (Object.prototype.hasOwnProperty.call(row, name)) return row[name];
      const resolved = this.resolvePathValue(row, name.split('.').filter(Boolean));
      if (resolved !== undefined && resolved !== '') return resolved;
    }
    return '';
  }

  private resolvePathValue(value: unknown, parts: string[]): unknown {
    if (!parts.length) return value;
    if (Array.isArray(value)) {
      const values = value.map(item => this.resolvePathValue(item, parts)).filter(item => item !== '' && item !== null && item !== undefined);
      return values.length ? values.join(', ') : '';
    }
    if (!value || typeof value !== 'object') return '';
    const [head, ...tail] = parts;
    return this.resolvePathValue((value as Record<string, unknown>)[head], tail);
  }

  private toQueryCell(value: unknown): string | number {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (value === null || value === undefined) return '';
    if (Array.isArray(value)) return value.map(item => this.toQueryCell(item)).join(', ');
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
  }

  private rebuildFieldStats(): void {
    this.fieldStats.clear();
    this.availableColumns.forEach(field => {
      const values = this.columnValues(field);
      const present = values.filter(value => value !== '' && value !== null && value !== undefined);
      const missing = values.length - present.length;
      this.fieldStats.set(this.fieldKey(field), {
        nullPercentage: values.length ? `${((missing / values.length) * 100).toFixed(1)}%` : '0%',
        nullCount: missing,
        distinctValues: new Set(present.map(String)).size,
        sampleValues: Array.from(new Set(present.map(String))).slice(0, 5)
      });
    });
  }

  private statsFor(field: BuilderColumn): FieldStats {
    return this.fieldStats.get(this.fieldKey(field)) ?? { nullPercentage: '0%', nullCount: 0, distinctValues: 0, sampleValues: [] };
  }

  private runtimeRowCount(): number {
    return this.uploadedTable?.rows.length || this.upload.datasetRows.length || 0;
  }

  private nullRate(field: BuilderColumn): number {
    const total = Math.max(1, this.columnValues(field).length);
    return this.statsFor(field).nullCount / total;
  }

  private fieldKey(field: BuilderColumn): string {
    return field.path ?? field.name;
  }

  // ---- data shaping ----
  private dimCols(): BuilderColumn[] { return this.queryModel.dimensions; }
  private measureCols(): BuilderColumn[] { return this.queryModel.measures.map(m => m.column); }
  measureNames(): string[] { return this.queryModel.measures.map(m => m.alias); }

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

  private toNumber(value: unknown): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    const cleaned = String(value ?? '').replace(/[$,%\s,]/g, '');
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }

  private isBooleanLike(value: string | number): boolean {
    return /^(true|false|yes|no|0|1)$/i.test(String(value).trim());
  }

  private specFor(): WidgetSpec {
    const viz = this.selectedViz!;
    const primary = this.palette[this.selPalette];
    const dims = this.dimCols();
    const meas = this.queryModel.measures;
    const base: WidgetSpec = {
      id: 0, viz, title: this.widgetTitle.trim(), chartType: null, labels: [], datasets: [],
      primary, fill: false, multiColor: false, radial: false, indexAxis: 'x', showLegend: this.showLegend,
      legendPosition: this.legendPos, datasetName: this.datasetName(), chartLabel: this.selectedVizLabel(),
      showAxisTitles: this.showAxisTitles, xAxisTitle: this.xAxisTitle, yAxisTitle: this.yAxisTitle
    };

    if (viz === 'kpi') {
      return this.kpiSpec(base, meas[0]);
    }

    if (viz === 'table') {
      return this.tableSpec(base);
    }

    const mt = this.meta(viz);

    if (viz === 'scatter') {
      return this.scatterSpec(base, meas);
    }

    return this.chartSpec(base, viz, mt, dims, meas);
  }

  private specFromQueryResult(viz: string, query: QueryModel, result: QueryResultSet, existing: WidgetSpec): WidgetSpec {
    const base: WidgetSpec = {
      ...existing,
      viz,
      labels: [],
      datasets: [],
      points: undefined,
      tableColumns: undefined,
      tableRows: undefined,
      kpiTotal: undefined,
      kpiLabel: undefined,
      kpiCaption: undefined,
      sql: result.sql,
      rowCount: result.rows.length,
      executionTimeMs: result.executionTimeMs,
      queryModel: query,
      datasetName: existing.datasetName ?? this.datasetName(),
      chartLabel: this.vizCards.find(card => card.key === viz)?.label ?? viz
    };
    if (viz === 'kpi') {
      const measure = query.measures[0];
      const valueIndex = result.columns.indexOf(measure.alias);
      return { ...base, title: existing.title || this.kpiTitle(measure), chartType: null, kpiTotal: valueIndex >= 0 ? this.toNumber(result.rows[0]?.[valueIndex]) ?? 0 : 0, kpiLabel: this.kpiTitle(measure), kpiCaption: this.kpiCaption(measure) };
    }
    if (viz === 'table') {
      return { ...base, title: existing.title || 'Query results', chartType: null, tableColumns: result.columns, tableRows: result.rows };
    }
    if (viz === 'scatter') {
      const xIndex = result.columns.indexOf(query.measures[0].alias);
      const yIndex = result.columns.indexOf(query.measures[1].alias);
      const points = this.chartDataTransform.toScatterRows(result.rows, String(xIndex), String(yIndex));
      return { ...base, chartType: 'scatter', points, title: existing.title || `${query.measures[1].alias} vs ${query.measures[0].alias}`, datasets: [{ label: `${query.measures[1].alias} vs ${query.measures[0].alias}`, data: [] }] };
    }
    const mt = this.meta(viz);
    const dim = query.dimensions[0];
    const labelIndex = result.columns.indexOf(dim.name);
    const chartMeasures = mt.multi ? [query.measures[0]] : query.measures;
    const valueKeys = chartMeasures.map(measure => String(result.columns.indexOf(measure.alias)));
    const matrix = this.chartDataTransform.toSeriesMatrix(result.rows, String(labelIndex), valueKeys);
    const datasets = chartMeasures.map((measure, index) => ({ label: measure.alias, data: matrix.valuesByKey[valueKeys[index]] ?? [] }));
    const ranked = this.orderSeries(viz, matrix.labels, datasets, dim.type === 'date');
    return {
      ...base,
      chartType: mt.t,
      title: existing.title || `${query.measures.map(measure => measure.alias).join(', ')} by ${dim.name}`,
      labels: ranked.labels,
      datasets: ranked.datasets,
      fill: mt.fill,
      multiColor: mt.multi,
      radial: mt.radial,
      indexAxis: mt.axis,
      stacked: viz === 'stacked',
      showLegend: mt.multi || datasets.length > 1
    };
  }

  private kpiSpec(base: WidgetSpec, measure: QueryMeasure): WidgetSpec {
    const valueIndex = this.resultSet.columns.indexOf(measure.alias);
    const kpiTotal = valueIndex >= 0 ? this.toNumber(this.resultSet.rows[0]?.[valueIndex]) ?? 0 : 0;
    return { ...base, title: base.title || this.kpiTitle(measure), kpiTotal, kpiLabel: this.kpiTitle(measure), kpiCaption: this.kpiCaption(measure) };
  }

  private kpiTitle(measure: QueryMeasure): string {
    return `${this.aggregationLabel(measure.aggregation)} ${this.displayName(measure.column)}`;
  }

  private kpiCaption(measure: QueryMeasure): string {
    return `Single KPI from ${this.datasetName()}`;
  }

  private tableSpec(base: WidgetSpec): WidgetSpec {
    return { ...base, title: base.title || 'Query results', tableColumns: this.resultSet.columns, tableRows: this.resultSet.rows };
  }

  private scatterSpec(base: WidgetSpec, meas: QueryMeasure[]): WidgetSpec {
    const xIndex = this.resultColumnIndex(meas[0].alias);
    const yIndex = this.resultColumnIndex(meas[1].alias);
    const points = this.chartDataTransform.toScatterRows(this.resultSet.rows, String(xIndex), String(yIndex));
    const title = `${meas[1].alias} vs ${meas[0].alias}`;
    return { ...base, chartType: 'scatter', title: base.title || title, points, datasets: [{ label: title, data: [] }], xAxisTitle: meas[0].alias, yAxisTitle: meas[1].alias };
  }

  private chartSpec(base: WidgetSpec, viz: string, mt: ChartMeta, dims: BuilderColumn[], meas: QueryMeasure[]): WidgetSpec {
    const dim = dims[0];
    const labelIndex = this.resultColumnIndex(dim.name, dim.path);
    const chartMeasures = mt.multi ? [meas[0]] : meas;
    const valueKeys = chartMeasures.map(measure => String(this.resultColumnIndex(measure.alias)));
    const matrix = this.chartDataTransform.toSeriesMatrix(this.resultSet.rows, String(labelIndex), valueKeys);
    const datasets: Series[] = chartMeasures.map((measure, index) => ({ label: measure.alias, data: matrix.valuesByKey[valueKeys[index]] ?? [] }));
    const ranked = this.orderSeries(viz, matrix.labels, datasets, dim.type === 'date');
    return {
      ...base, chartType: mt.t, title: base.title || `${meas.map(m => m.alias).join(', ')} by ${dim.name}`,
      labels: ranked.labels, datasets: ranked.datasets, fill: mt.fill, multiColor: mt.multi, radial: mt.radial, indexAxis: mt.axis,
      stacked: viz === 'stacked'
    };
  }

  private orderSeries(viz: string, labels: string[], datasets: Series[], dateDimension = false): { labels: string[]; datasets: Series[] } {
    if (!datasets.length) return { labels, datasets };
    const shouldRank = ['hbar', 'stacked'].includes(viz) && !dateDimension;
    const shouldShapePie = viz === 'pie' || viz === 'donut' || viz === 'polar';
    const shouldShapeRadar = viz === 'radar' && !dateDimension;
    const shouldSortDate = ['line', 'area'].includes(viz) && dateDimension;
    if (shouldShapePie) return this.shapePieSeries(labels, datasets);
    if (shouldShapeRadar) return this.shapeRadarSeries(labels, datasets);
    if (!shouldRank && !shouldSortDate) return { labels, datasets };

    const order = labels
      .map((label, index) => ({
        label,
        index,
        sortValue: shouldSortDate
          ? Date.parse(label)
          : viz === 'stacked'
            ? datasets.reduce((total, dataset) => total + (dataset.data[index] ?? 0), 0)
            : datasets[0]?.data[index] ?? 0
      }))
      .sort((left, right) => shouldSortDate ? left.sortValue - right.sortValue : right.sortValue - left.sortValue);

    return {
      labels: order.map(item => item.label),
      datasets: datasets.map(dataset => ({
        ...dataset,
        data: order.map(item => dataset.data[item.index] ?? 0)
      }))
    };
  }

  private shapePieSeries(labels: string[], datasets: Series[]): { labels: string[]; datasets: Series[] } {
    const dataset = datasets[0];
    if (!dataset) return { labels, datasets };
    const slices = labels
      .map((label, index) => ({ label, value: dataset.data[index] ?? 0 }))
      .filter(slice => slice.value > 0)
      .sort((left, right) => right.value - left.value);
    const visible = slices.slice(0, 6);
    const otherTotal = slices.slice(6).reduce((total, slice) => total + slice.value, 0);
    const shaped = otherTotal > 0 ? [...visible, { label: 'Other', value: otherTotal }] : visible;
    return {
      labels: shaped.map(slice => slice.label),
      datasets: [{ ...dataset, data: shaped.map(slice => slice.value) }]
    };
  }

  private shapeRadarSeries(labels: string[], datasets: Series[]): { labels: string[]; datasets: Series[] } {
    const order = labels
      .map((label, index) => ({
        label,
        index,
        total: datasets.reduce((sum, dataset) => sum + Math.max(0, dataset.data[index] ?? 0), 0)
      }))
      .filter(item => item.total > 0)
      .sort((left, right) => right.total - left.total)
      .slice(0, 8);

    return {
      labels: order.map(item => item.label),
      datasets: datasets.map(dataset => ({
        ...dataset,
        data: order.map(item => dataset.data[item.index] ?? 0)
      }))
    };
  }

  private resultColumnIndex(...names: (string | undefined)[]): number {
    const index = names
      .filter((name): name is string => !!name)
      .map(name => this.resultSet.columns.indexOf(name))
      .find(candidate => candidate >= 0);
    return index ?? -1;
  }

  private syncWidgetProperties(resetTitle = true) {
    if (resetTitle) this.widgetTitle = this.suggestedWidgetTitle();
    this.showLegend = this.selectedViz ? this.shouldShowLegend(this.selectedViz) : true;
    const dimension = this.queryModel.dimensions[0];
    const measure = this.queryModel.measures[0];
    this.xAxisTitle = dimension ? this.displayName(dimension) : measure ? this.displayName(measure.column) : '';
    this.yAxisTitle = measure ? measure.alias : '';
  }

  private suggestedWidgetTitle(): string {
    if (!this.selectedViz) return '';
    if (this.selectedViz === 'kpi') return this.measureNames()[0] ?? 'KPI';
    if (this.selectedViz === 'table') return 'Query results';
    const dimension = this.queryModel.dimensions[0]?.name;
    const measures = this.measureNames().join(', ');
    return dimension && measures ? `${measures} by ${this.displayName(this.queryModel.dimensions[0])}` : measures || (dimension ? this.displayName(this.queryModel.dimensions[0]) : '');
  }

  private shouldShowLegend(viz: string): boolean {
    if (viz === 'table' || viz === 'kpi') return false;
    const meta = this.meta(viz);
    return meta.multi || this.queryModel.measures.length > 1;
  }

  private destroyChart() { if (this.chart) { this.chart.destroy(); this.chart = undefined; } }

  private renderChart() {
    if (!this._canvas || !this.isChartViz(this.selectedViz) || !this.allowed(this.selectedViz!)) return;
    this.destroyChart();
    const cfg = buildChartConfig(this.specFor(), false);
    this.chart = new Chart(this._canvas.getContext('2d')!, cfg);
  }
}

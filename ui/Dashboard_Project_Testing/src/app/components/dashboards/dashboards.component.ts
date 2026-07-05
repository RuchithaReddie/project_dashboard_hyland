import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DashboardWorkspaceService } from '../../services/dashboard-workspace.service';
import { UploadService } from '../../services/upload.service';
import { WidgetSpec, WidgetTileComponent } from '../dashboard-builder/widget-tile.component';

@Component({
  selector: 'app-dashboards',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, WidgetTileComponent],
  template: `
    <div class="page">
      <div class="head">
        <div>
          <h1>My Dashboard</h1>
          <p>{{ widgets.length ? widgetSummary : 'Your dashboard is empty. Add widgets from the Dashboard Builder.' }}</p>
        </div>
        <div class="head-actions">
          <input class="dashboard-name" [(ngModel)]="dashboardName" placeholder="Dashboard name" aria-label="Dashboard name" />
          <button class="btn ghost" routerLink="/builder">Add Widget</button>
          <button class="btn primary" (click)="saveDashboard()" [disabled]="saving || !widgets.length">
            {{ saving ? 'Saving...' : 'Save Dashboard' }}
          </button>
        </div>
      </div>

      <div class="status success" *ngIf="saveMessage">{{ saveMessage }}</div>
      <div class="status error" *ngIf="errorMessage">{{ errorMessage }}</div>

      <div class="empty" *ngIf="!widgets.length">
        <h3>No widgets yet</h3>
        <p>Open the builder, preview a chart, then click Save Widget. Saved widgets will appear here.</p>
        <button class="btn primary" routerLink="/builder">Open Dashboard Builder</button>
      </div>

      <div class="grid" *ngIf="widgets.length">
        <div class="dash-widget" *ngFor="let widget of widgets; trackBy: trackWidget">
          <div class="widget-toolbar">
            <span>{{ widget.title }}</span>
            <button type="button" class="remove-widget" (click)="removeWidget(widget.id)">Remove</button>
          </div>
          <app-widget-tile [spec]="widget" (remove)="removeWidget(widget.id)"></app-widget-tile>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .page { padding: 28px 32px; max-width: 1300px; margin: 0 auto; }
    .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 18px; margin-bottom: 18px; }
    .head h1 { margin: 0 0 6px; font-size: 26px; font-weight: 800; color: #0f172a; letter-spacing: -0.5px; }
    .head p { margin: 0; font-size: 14px; color: #64748b; }
    .head-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: flex-end; }
    .dashboard-name { width: 210px; border: 1px solid #dbe3ef; border-radius: 9px; padding: 9px 11px; font-size: 13px; color: #0f172a; }
    .btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 10px 16px; border-radius: 9px; font-size: 13px; font-weight: 700; cursor: pointer; border: 1px solid transparent; }
    .btn.primary { background: #2563eb; color: white; }
    .btn.primary:hover { background: #1d4ed8; }
    .btn.ghost { background: white; color: #475569; border-color: #dbe3ef; }
    .btn.ghost:hover { color: #2563eb; border-color: #bfdbfe; }
    .btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .status { border-radius: 10px; padding: 11px 13px; margin-bottom: 16px; font-size: 13px; font-weight: 700; }
    .status.success { background: #ecfdf5; color: #047857; border: 1px solid #bbf7d0; }
    .status.error { background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; }
    .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; }
    .dash-widget { min-width: 0; }
    .widget-toolbar { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 8px; }
    .widget-toolbar span { min-width: 0; color: #0f172a; font-size: 13px; font-weight: 800; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .remove-widget { border: 1px solid #fecaca; background: #fff; color: #dc2626; border-radius: 8px; padding: 6px 10px; font-size: 12px; font-weight: 700; cursor: pointer; }
    .remove-widget:hover { background: #fef2f2; }
    .empty { background: white; border: 1px solid #e8ebf2; border-radius: 12px; padding: 44px 28px; text-align: center; color: #64748b; }
    .empty h3 { margin: 0 0 8px; color: #0f172a; font-size: 20px; }
    .empty p { margin: 0 auto 18px; max-width: 520px; font-size: 14px; line-height: 1.5; }

    @media (max-width: 1000px) {
      .head { flex-direction: column; }
      .head-actions { width: 100%; justify-content: flex-start; }
      .grid { grid-template-columns: 1fr; }
    }

    @media (max-width: 560px) {
      .page { padding: 18px 16px; }
      .head-actions, .dashboard-name, .btn { width: 100%; }
    }
  `]
})
export class DashboardsComponent implements OnInit {
  widgets: WidgetSpec[] = [];
  dashboardName = '';
  saving = false;
  saveMessage = '';
  errorMessage = '';
  trackWidget = (_: number, widget: WidgetSpec) => widget.id;

  get widgetSummary(): string {
    return `${this.widgets.length} widget${this.widgets.length === 1 ? '' : 's'} ready to save`;
  }

  constructor(private workspace: DashboardWorkspaceService, private upload: UploadService) {}

  ngOnInit(): void {
    this.widgets = this.workspace.getDraftWidgets();
    const savedDashboard = this.workspace.getSavedDashboard();
    this.dashboardName = savedDashboard?.dashboardName ?? `${this.upload.fileName || 'New'} Dashboard`;
  }

  removeWidget(id: number): void {
    this.widgets = this.widgets.filter(widget => widget.id !== id);
    this.workspace.setDraftWidgets(this.widgets);
  }

  async saveDashboard(): Promise<void> {
    const datasetId = this.upload.selectedDatasetId;
    if (!this.widgets.length) {
      this.errorMessage = 'Add at least one widget before saving the dashboard.';
      return;
    }
    if (!datasetId) {
      this.errorMessage = 'Select or upload a dataset before saving the dashboard.';
      return;
    }

    this.saving = true;
    this.saveMessage = '';
    this.errorMessage = '';
    try {
      const name = this.dashboardName.trim() || `${this.upload.fileName || 'Uploaded'} Dashboard`;
      const saved = await this.workspace.saveDashboard(datasetId, name, this.widgets);
      this.widgets = this.workspace.widgetsFromSavedDashboard(saved);
      this.workspace.setDraftWidgets(this.widgets);
      this.dashboardName = saved.dashboardName;
      this.saveMessage = `Saved dashboard #${saved.dashboardId}`;
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'Dashboard save failed.';
    } finally {
      this.saving = false;
    }
  }
}

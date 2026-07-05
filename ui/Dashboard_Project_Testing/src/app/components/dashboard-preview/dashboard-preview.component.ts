import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { DashboardWorkspaceService } from '../../services/dashboard-workspace.service';
import { WidgetTileComponent, WidgetSpec } from '../dashboard-builder/widget-tile.component';

@Component({
  selector: 'app-dashboard-preview',
  standalone: true,
  imports: [CommonModule, RouterLink, WidgetTileComponent],
  template: `
    <div class="dashboard-preview-container">
      <div class="preview-header">
        <div class="header-left">
          <h2>{{ dashboardTitle }}</h2>
          <p>{{ widgets.length }} saved chart{{ widgets.length === 1 ? '' : 's' }} from the current dashboard builder session</p>
        </div>
        <div class="header-right">
          <button class="btn btn-ghost" routerLink="/builder">Back to Builder</button>
          <button class="btn btn-primary" routerLink="/builder">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="12" y1="5" x2="12" y2="19"></line>
              <line x1="5" y1="12" x2="19" y2="12"></line>
            </svg>
            Add Widget
          </button>
        </div>
      </div>

      <div class="empty" *ngIf="!widgets.length">
        <h3>No dashboard widgets yet</h3>
        <p>Build a chart, click View, then Add Widget from the dashboard builder.</p>
        <button class="btn btn-primary" routerLink="/builder">Open Builder</button>
      </div>

      <div class="dashboard-grid" *ngIf="widgets.length">
        <app-widget-tile *ngFor="let widget of widgets; trackBy: trackWidget" [spec]="widget"></app-widget-tile>
      </div>
    </div>
  `,
  styles: [`
    .dashboard-preview-container {
      padding: 40px;
      background: #f8f9fa;
      min-height: 100vh;
    }

    .preview-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 40px;
    }

    .header-left h2 {
      font-size: 32px;
      font-weight: 700;
      margin: 0 0 8px 0;
      color: #111827;
    }

    .header-left p {
      margin: 0;
      color: #6b7280;
      font-size: 14px;
    }

    .header-right {
      display: flex;
      gap: 12px;
    }

    .btn {
      padding: 10px 16px;
      border: none;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.25s ease;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .btn-ghost {
      background: white;
      color: #6b7280;
      border: 1px solid #e5e7eb;
    }

    .btn-ghost:hover {
      border-color: #007bff;
      color: #007bff;
    }

    .btn-primary {
      background: linear-gradient(135deg, #007bff 0%, #0056b3 100%);
      color: white;
    }

    .btn-primary:hover {
      transform: translateY(-1px);
    }

    .dashboard-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 20px;
    }

    .empty {
      background: white;
      border: 1px solid #e8ebf2;
      border-radius: 12px;
      padding: 40px;
      text-align: center;
      color: #64748b;
    }

    .empty h3 {
      margin: 0 0 8px;
      color: #111827;
      font-size: 20px;
    }

    .empty p {
      margin: 0 0 18px;
      font-size: 14px;
    }

    @media (max-width: 1200px) {
      .dashboard-grid {
        grid-template-columns: 1fr;
      }
    }

    @media (max-width: 768px) {
      .dashboard-preview-container {
        padding: 20px;
      }

      .preview-header {
        flex-direction: column;
        gap: 20px;
      }

      .header-right {
        width: 100%;
        flex-wrap: wrap;
      }

    }
  `]
})
export class DashboardPreviewComponent implements OnInit {
  widgets: WidgetSpec[] = [];
  dashboardTitle = 'Dashboard Preview';
  trackWidget = (_: number, widget: WidgetSpec) => widget.id;

  constructor(private workspace: DashboardWorkspaceService) {}

  ngOnInit(): void {
    this.widgets = this.workspace.getDraftWidgets();
    const savedDashboard = this.workspace.getSavedDashboard();
    if (savedDashboard) {
      this.dashboardTitle = savedDashboard.dashboardName;
    }
  }
}

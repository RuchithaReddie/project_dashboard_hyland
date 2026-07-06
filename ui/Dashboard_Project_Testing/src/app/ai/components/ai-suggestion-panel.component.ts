import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { UserIntent } from '../models/user-intent.model';

@Component({
  selector: 'app-ai-suggestion-panel',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="ai-panel" *ngIf="intent">
      <div class="ai-panel__head">
        <div>
          <span class="eyebrow">AI Suggestion</span>
          <h3>Suggested chart intent</h3>
        </div>
        <span class="confidence">{{ confidenceLabel }}</span>
      </div>

      <dl class="intent-grid">
        <div>
          <dt>Dimension</dt>
          <dd>{{ intent.dimension || 'Not detected' }}</dd>
        </div>
        <div>
          <dt>Metric</dt>
          <dd>{{ intent.metric || 'Not detected' }}</dd>
        </div>
        <div>
          <dt>Aggregation</dt>
          <dd>{{ intent.aggregation | uppercase }}</dd>
        </div>
        <div>
          <dt>Chart Type</dt>
          <dd>{{ intent.chartType | uppercase }}</dd>
        </div>
      </dl>

      <button type="button" class="apply-btn" (click)="apply.emit(intent)" [disabled]="!canApply">
        Apply
      </button>
    </section>
  `,
  styles: [`
    .ai-panel { border: 1px solid #dbe3ef; border-radius: 12px; background: #fff; padding: 16px; box-shadow: 0 10px 28px rgba(15, 23, 42, 0.06); }
    .ai-panel__head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
    .eyebrow { display: block; color: #2563eb; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 4px; }
    h3 { margin: 0; color: #0f172a; font-size: 16px; font-weight: 800; }
    .confidence { border: 1px solid #bfdbfe; background: #eff6ff; color: #1d4ed8; border-radius: 999px; padding: 5px 8px; font-size: 11px; font-weight: 800; white-space: nowrap; }
    .intent-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin: 0 0 14px; }
    .intent-grid div { border: 1px solid #eef2f7; border-radius: 10px; padding: 10px; min-width: 0; background: #f8fafc; }
    dt { color: #64748b; font-size: 11px; font-weight: 800; text-transform: uppercase; margin-bottom: 4px; }
    dd { margin: 0; color: #0f172a; font-size: 13px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .apply-btn { width: 100%; border: none; border-radius: 10px; background: #2563eb; color: #fff; padding: 10px 14px; font-size: 13px; font-weight: 800; cursor: pointer; }
    .apply-btn:hover:not(:disabled) { background: #1d4ed8; }
    .apply-btn:disabled { opacity: 0.5; cursor: not-allowed; }
    @media (max-width: 560px) { .intent-grid { grid-template-columns: 1fr; } }
  `]
})
export class AiSuggestionPanelComponent {
  @Input() intent: UserIntent | null = null;
  @Output() apply = new EventEmitter<UserIntent>();

  get confidenceLabel(): string {
    const confidence = this.intent?.confidence ?? 0;
    return `${Math.round(confidence * 100)}% confident`;
  }

  get canApply(): boolean {
    return !!this.intent && !!this.intent.metric && this.intent.chartType !== 'auto';
  }
}
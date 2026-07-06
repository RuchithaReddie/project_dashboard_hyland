import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { BuilderField } from '../../services/dashboard-builder.models';
import { UserIntent } from '../models/user-intent.model';
import { NlqService } from '../services/nlq.service';

@Component({
  selector: 'app-ai-assistant',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <aside class="ai-assistant">
      <header class="assistant-head">
        <span class="eyebrow">AI Assistant</span>
        <h2>Ask for a chart</h2>
      </header>

      <form class="query-form" (ngSubmit)="askAi()">
        <label for="ai-query">User query</label>
        <textarea
          id="ai-query"
          name="aiQuery"
          [(ngModel)]="query"
          rows="4"
          [placeholder]="placeholderText"
        ></textarea>
        <button type="submit" [disabled]="loading || !query.trim()">
          {{ loading ? 'Thinking...' : 'Ask AI' }}
        </button>
      </form>

      <section class="panel-section" *ngIf="intent">
        <div class="section-title">Parsed Intent</div>
        <dl class="intent-list">
          <div><dt>Dimension</dt><dd>{{ intent.dimension || 'Not detected' }}</dd></div>
          <div><dt>Metric</dt><dd>{{ intent.metric || 'Not detected' }}</dd></div>
          <div><dt>Aggregation</dt><dd>{{ intent.aggregation | uppercase }}</dd></div>
          <div><dt>Chart Type</dt><dd>{{ intent.chartType | uppercase }}</dd></div>
          <div><dt>Confidence</dt><dd>{{ intent.confidence | percent:'1.0-0' }}</dd></div>
        </dl>
      </section>

      <section class="panel-section" *ngIf="guidance.length">
        <div class="section-title">What To Click</div>
        <ol class="guidance-list">
          <li *ngFor="let step of guidance">{{ step }}</li>
        </ol>
      </section>

      <button type="button" class="apply-btn" (click)="applyCurrentIntent()" [disabled]="!intent">
        Apply to Chart
      </button>
    </aside>
  `,
  styles: [`
    .ai-assistant { width: 320px; max-width: 100%; border-left: 1px solid #e2e8f0; background: #ffffff; padding: 18px; display: flex; flex-direction: column; gap: 16px; color: #0f172a; }
    .assistant-head { border-bottom: 1px solid #eef2f7; padding-bottom: 12px; }
    .eyebrow { display: block; color: #2563eb; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 4px; }
    h2 { margin: 0; font-size: 18px; font-weight: 800; }
    .query-form { display: flex; flex-direction: column; gap: 10px; }
    label, .section-title { color: #475569; font-size: 12px; font-weight: 800; text-transform: uppercase; }
    textarea { width: 100%; resize: vertical; min-height: 96px; border: 1px solid #dbe3ef; border-radius: 10px; padding: 10px 12px; font-size: 13px; color: #0f172a; outline: none; }
    textarea:focus { border-color: #93c5fd; box-shadow: 0 0 0 3px #dbeafe; }
    button { border: none; border-radius: 10px; padding: 10px 14px; font-size: 13px; font-weight: 800; cursor: pointer; }
    .query-form button, .apply-btn { background: #2563eb; color: #fff; }
    .query-form button:hover:not(:disabled), .apply-btn:hover:not(:disabled) { background: #1d4ed8; }
    button:disabled { opacity: 0.55; cursor: not-allowed; }
    .panel-section { border: 1px solid #eef2f7; border-radius: 12px; background: #f8fafc; padding: 12px; }
    .intent-list { display: grid; gap: 8px; margin: 10px 0 0; }
    .intent-list div { display: grid; grid-template-columns: 100px minmax(0, 1fr); gap: 8px; align-items: baseline; }
    dt { color: #64748b; font-size: 11px; font-weight: 800; }
    dd { margin: 0; color: #0f172a; font-size: 13px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .guidance-list { margin: 10px 0 0; padding-left: 20px; color: #334155; font-size: 13px; line-height: 1.6; }
    .apply-btn { width: 100%; margin-top: auto; }
  `]
})
export class AiAssistantComponent {
  @Input() fields: BuilderField[] = [];
  @Output() applyToChart = new EventEmitter<UserIntent>();

  query = '';
  intent: UserIntent | null = null;
  guidance: string[] = [];
  loading = false;

  constructor(private nlq: NlqService) {}

  get placeholderText(): string {
    const dimension = this.fields.find(field => ['string', 'date', 'boolean'].includes(field.type));
    const metric = this.fields.find(field => field.type === 'number');
    if (dimension && metric) return `Example: show sum ${metric.name} by ${dimension.name} as bar chart`;
    if (dimension) return `Example: show count by ${dimension.name} as bar chart`;
    return 'Example: show count by status as bar chart';
  }

  askAi(): void {
    const text = this.query.trim();
    if (!text) return;

    this.loading = true;
    this.nlq.parseQuery(text, this.fields)
      .pipe(finalize(() => this.loading = false))
      .subscribe(intent => {
        this.intent = intent;
        this.guidance = this.nlq.generateClickGuidance(intent);
      });
  }

  applyCurrentIntent(): void {
    if (!this.intent) return;
    this.applyToChart.emit(this.intent);
  }
}
import { Injectable } from '@angular/core';

export interface ChartPoint {
  x: string;
  y: number;
}

export interface ScatterPoint {
  x: number;
  y: number;
}

export interface ChartSeriesMatrix {
  labels: string[];
  valuesByKey: Record<string, number[]>;
}

type RawRow = Record<string, unknown> | unknown[];

@Injectable({ providedIn: 'root' })
export class ChartDataTransformService {
  toSeriesRows(rawData: RawRow[] | null | undefined, xKey: string, yKey: string): ChartPoint[] {
    if (!Array.isArray(rawData) || !xKey || !yKey) return [];

    return rawData.reduce<ChartPoint[]>((rows, row) => {
      const xValue = this.valueFor(row, xKey);
      const yValue = this.toNumber(this.valueFor(row, yKey));

      if (xValue === null || xValue === undefined || xValue === '' || yValue === null) return rows;

      rows.push({ x: String(xValue), y: yValue });
      return rows;
    }, []);
  }

  toScatterRows(rawData: RawRow[] | null | undefined, xKey: string, yKey: string): ScatterPoint[] {
    if (!Array.isArray(rawData) || !xKey || !yKey) return [];

    return rawData.reduce<ScatterPoint[]>((rows, row) => {
      const xValue = this.toNumber(this.valueFor(row, xKey));
      const yValue = this.toNumber(this.valueFor(row, yKey));

      if (xValue === null || yValue === null) return rows;

      rows.push({ x: xValue, y: yValue });
      return rows;
    }, []);
  }

  toSeriesMatrix(rawData: RawRow[] | null | undefined, xKey: string, yKeys: string[]): ChartSeriesMatrix {
    const initial = yKeys.reduce<Record<string, number[]>>((out, key) => ({ ...out, [key]: [] }), {});
    if (!Array.isArray(rawData) || !xKey || !yKeys.length) return { labels: [], valuesByKey: initial };

    return rawData.reduce<ChartSeriesMatrix>((matrix, row) => {
      const xValue = this.valueFor(row, xKey);
      if (xValue === null || xValue === undefined || xValue === '') return matrix;

      const values = yKeys.map(key => this.toNumber(this.valueFor(row, key)));
      if (values.some(value => value === null)) return matrix;

      matrix.labels.push(String(xValue));
      yKeys.forEach((key, index) => matrix.valuesByKey[key].push(values[index] ?? 0));
      return matrix;
    }, { labels: [], valuesByKey: initial });
  }

  toNumber(value: unknown): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (value === null || value === undefined) return null;
    const cleaned = String(value).replace(/[$,%\s,]/g, '');
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }

  private valueFor(row: RawRow, key: string): unknown {
    if (Array.isArray(row)) {
      const index = Number(key);
      return Number.isInteger(index) ? row[index] : undefined;
    }
    return row[key];
  }
}
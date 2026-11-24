export interface AdjustmentValues { percent: number; amount: number }
export type AdjustmentMode = 'percent' | 'fixed';
export interface AdjustmentControlState { enabled: boolean; remembered: AdjustmentValues }

/** Switching units preserves the monetary adjustment, without adding the two modes. */
export function convertAdjustment(values: AdjustmentValues, mode: AdjustmentMode, basis: number): AdjustmentValues {
  const safe = restoreAdjustment(values, { percent: 0, amount: 0 });
  const base = Number.isFinite(basis) ? Math.max(0, basis) : 0;
  const amount = Math.round((base * safe.percent / 100 + safe.amount) * 100) / 100;
  return mode === 'fixed' ? { percent: 0, amount }
    : { percent: base > 0 ? amount / base * 100 : 0, amount: 0 };
}

export function hasAdjustment(values: AdjustmentValues): boolean {
  return values.percent > 0 || values.amount > 0;
}

/** Remembered zero is an intentional override, so it must not restore a default. */
export function restoreAdjustment(remembered: AdjustmentValues | undefined, defaults: AdjustmentValues): AdjustmentValues {
  const source = remembered ?? defaults;
  const positive = (value: number) => Number.isFinite(value) ? Math.max(0, value) : 0;
  return { percent: positive(source.percent), amount: positive(source.amount) };
}

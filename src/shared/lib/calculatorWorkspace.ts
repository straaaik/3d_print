import type { CalculationDraft, CalculatorFormDraft } from './calculationDraft';
import { calculatorFormSignature } from './calculationDraft';
import type { DetailedCalculationResult } from './formulas';
import type { Filament } from '../types';
import type { FoundationState } from '../types/foundation';
import { isCostAccountingMode } from './costAccounting';

export interface DraftUndo {
  label: string;
  kind: 'delete' | 'reset';
  before: CalculationDraft;
  after: CalculationDraft;
}

/** Restore removed data without throwing away edits made after the destructive action. */
export function undoDraftChange(current: CalculationDraft, undo: DraftUndo): CalculationDraft {
  if (current.user_id !== undo.before.user_id || current.project.id !== undo.after.project.id) return current;
  if (undo.kind === 'reset') {
    const changed = current.items.filter(item => {
      const original = undo.after.items.find(row => row.id === item.id);
      return !original || JSON.stringify(item) !== JSON.stringify(original);
    });
    return { ...structuredClone(undo.before), items: [...structuredClone(undo.before.items), ...structuredClone(changed)],
      activeItemId: changed.some(item => item.id === current.activeItemId) ? current.activeItemId : undo.before.activeItemId };
  }
  const removed = undo.before.items.filter(item => !undo.after.items.some(row => row.id === item.id));
  const items = [...current.items];
  for (const item of removed) {
    if (!items.some(row => row.id === item.id)) {
      items.splice(Math.min(undo.before.items.findIndex(row => row.id === item.id), items.length), 0, structuredClone(item));
    }
  }
  return { ...current, items,
    activeItemId: removed.some(item => item.id === undo.before.activeItemId) ? undo.before.activeItemId : current.activeItemId,
    compareItemIds: [...new Set([...current.compareItemIds, ...undo.before.compareItemIds])].filter(id => items.some(item => item.id === id)).slice(0, 2) };
}

export function moveDraftItem(draft: CalculationDraft, id: string, direction: -1 | 1): CalculationDraft {
  const from = draft.items.findIndex(item => item.id === id), to = from + direction;
  if (from < 0 || to < 0 || to >= draft.items.length) return draft;
  const items = [...draft.items];
  [items[from], items[to]] = [items[to], items[from]];
  return { ...draft, items };
}

/** UI disclosure and price approval itself must not make an approval stale. */
export function calculationPriceBasis(form: CalculatorFormDraft, result: DetailedCalculationResult): string {
  const pricing = { ...form };
  delete pricing.agreedPrice;
  delete pricing.agreedPriceBasis;
  return JSON.stringify([calculatorFormSignature(pricing), result.computedFinalPrice, result.totalBaseCost,
    result.appliedMarkupPercent, result.laborCost, result.defectCost]);
}

export function projectPriceBasis(draft: CalculationDraft, results: { id: string; result: DetailedCalculationResult }[]): string {
  return JSON.stringify([draft.items.map(item => {
    const result = results.find(line => line.id === item.id)?.result;
    return [item.id, result ? calculationPriceBasis(item.form, result) : calculatorFormSignature(item.form), result?.totalFinalPrice];
  }).sort((a, b) => String(a[0]).localeCompare(String(b[0]))), draft.project.discount_percent, draft.project.discount_amount,
  draft.project.urgency_percent, draft.project.urgency_amount]);
}

export function profitabilityTarget(cost: number, margin: number, minimumPrice = 0): { breakEven: number; price: number; profit: number } {
  const safeCost = Number.isFinite(cost) ? Math.max(0, cost) : 0;
  const safeMargin = Number.isFinite(margin) ? Math.max(0, Math.min(95, margin)) : 30;
  const floor = Number.isFinite(minimumPrice) ? Math.max(0, minimumPrice) : 0;
  const price = Math.max(Math.ceil(floor * 100) / 100, 0, Math.ceil((safeCost / (1 - safeMargin / 100) - Number.EPSILON) * 100) / 100);
  return { breakEven: safeCost, price, profit: Math.round((price - safeCost) * 100) / 100 };
}

export interface SpoolOffer { price: number; weight: number; source: 'purchase' | 'legacy' | 'estimate' }
export function calculatorSpoolOffer(filament: Filament, state: FoundationState | null | undefined,
  legacy: Filament[] = []): SpoolOffer {
  const variant = state?.variants.find(row => row.id === filament.id || row.legacy_filament_id === filament.id);
  const latest = variant && state?.purchases.filter(row => row.variant_id === variant.id && row.weight_g > 0)
    .sort((a, b) => b.purchased_at.localeCompare(a.purchased_at) || b.created_at.localeCompare(a.created_at))[0];
  if (latest) return { price: latest.total_price, weight: latest.weight_g, source: 'purchase' };
  const original = legacy.find(row => row.id === filament.id);
  if (original && original.weight_g > 0) return { price: original.price, weight: original.weight_g, source: 'legacy' };
  return { price: filament.price, weight: filament.weight_g, source: variant ? 'estimate' : 'legacy' };
}

export type PricingProfileValues = Pick<CalculatorFormDraft, 'markup' | 'defect' | 'laborMinutes' | 'laborRate'
  | 'isOwnerLabor' | 'laborMode' | 'isLaborPerUnit' | 'customCosts' | 'discountType' | 'discountValue' | 'urgencyType' | 'urgencyValue'
  | 'discountExtraAmount' | 'urgencyExtraAmount'>;
export interface CalculatorProfile { id: string; name: string; values: PricingProfileValues; builtin?: boolean }
const basic: PricingProfileValues = { markup: '', defect: '', laborMinutes: '15', laborRate: '', isOwnerLabor: true,
  isLaborPerUnit: false, customCosts: [], discountType: 'percent', discountValue: '0', urgencyType: 'percent', urgencyValue: '0' };
export const CALCULATOR_PROFILES: CalculatorProfile[] = [
  { id: 'standard', name: 'Обычная печать', builtin: true, values: basic },
  { id: 'prototype', name: 'Прототип', builtin: true, values: { ...basic, markup: '50', defect: '10', laborMinutes: '30' } },
  { id: 'urgent', name: 'Срочный заказ', builtin: true, values: { ...basic, markup: '100', defect: '5', urgencyValue: '25' } },
];
export function profileValues(form: PricingProfileValues): PricingProfileValues {
  const { markup, defect, laborMinutes, laborRate, isOwnerLabor, laborMode, isLaborPerUnit, customCosts,
    discountType, discountValue, urgencyType, urgencyValue, discountExtraAmount = '0', urgencyExtraAmount = '0' } = form;
  return structuredClone({ markup, defect, laborMinutes, laborRate, isOwnerLabor, laborMode, isLaborPerUnit, customCosts,
    discountType, discountValue, urgencyType, urgencyValue, discountExtraAmount, urgencyExtraAmount });
}
export function applyCalculatorProfile(form: CalculatorFormDraft, profile: CalculatorProfile): CalculatorFormDraft {
  return { ...form, ...profileValues(profile.values),
    discountControl: undefined, urgencyControl: undefined };
}
export function validCalculatorProfiles(value: unknown): CalculatorProfile[] {
  if (!Array.isArray(value)) return [];
  return value.filter((row): row is CalculatorProfile => {
    if (!row || typeof row.id !== 'string' || typeof row.name !== 'string' || !row.name.trim() || !row.values) return false;
    const values = row.values;
    return ['markup', 'defect', 'laborMinutes', 'laborRate', 'discountValue', 'urgencyValue'].every(key => typeof values[key] === 'string')
      && typeof values.isOwnerLabor === 'boolean' && typeof values.isLaborPerUnit === 'boolean'
      && (values.laborMode === undefined || isCostAccountingMode(values.laborMode))
      && ['percent', 'fixed'].includes(values.discountType) && ['percent', 'fixed'].includes(values.urgencyType)
      && Array.isArray(values.customCosts) && values.customCosts.every((cost: Record<string, unknown>) => cost
        && typeof cost.id === 'string' && typeof cost.name === 'string' && Number.isFinite(cost.amount) && typeof cost.isEnabled === 'boolean');
  }).map(row => ({ id: row.id, name: row.name, values: profileValues(row.values), builtin: false }));
}

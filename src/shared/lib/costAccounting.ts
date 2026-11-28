import type { CustomCostMode } from '../types';

export const COST_ACCOUNTING_OPTIONS: { value: CustomCostMode; label: string; title: string }[] = [
  { value: 'cost_with_markup', label: 'С наценкой', title: 'Входит в себестоимость и увеличивается на наценку расчёта' },
  { value: 'profit_only', label: 'В прибыль', title: 'Добавляется к цене напрямую и учитывается как прибыль' },
  { value: 'cost_no_markup', label: 'Без наценки', title: 'Входит в себестоимость и добавляется к цене без наценки' },
];

export function isCostAccountingMode(value: unknown): value is CustomCostMode {
  return COST_ACCOUNTING_OPTIONS.some(option => option.value === value);
}

/** Preserve the meaning of older drafts, profiles and product snapshots. */
export function resolveLaborAccountingMode(isOwnerLabor: boolean, mode?: CustomCostMode): CustomCostMode {
  return mode ?? (isOwnerLabor ? 'profit_only' : 'cost_with_markup');
}

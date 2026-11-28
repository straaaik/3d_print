import type { CustomCostItem, CustomCostMode } from '../../shared/types';
import { DEFAULT_COST_CATEGORIES } from '../../shared/lib/costCategories';
import { calculateControlsLab, controlLabSettings, createControlsLabState } from './calculatorControlsDemo';

export type ServiceVariantId = 'native' | 'paper' | 'pills' | 'board' | 'command' | 'bundles';
export type ServiceStage = 'before' | 'finish' | 'dispatch';
export interface ServiceLabState {
  items: CustomCostItem[];
  draft: CustomCostItem | null;
  openId: string | null;
  bundleId: string | null;
  stages: Record<string, ServiceStage>;
}
export const serviceBundles = [
  { id: 'pickup', name: 'Выдача в мастерской', detail: 'Упаковать и передать', services: ['package'] },
  { id: 'shipping', name: 'Готово к отправке', detail: 'Упаковка и доставка', services: ['package', 'delivery'] },
  { id: 'finish', name: 'Полная отделка', detail: 'Покраска, работа и расходники', services: ['painting', 'labor', 'consumables'] },
];
export function createServiceLabState(): ServiceLabState {
  return { items: DEFAULT_COST_CATEGORIES.filter(row => row.id !== 'print').map(row => ({
    id: row.id, name: row.name, amount: row.defaultAmount ?? 0, isEnabled: false,
    isPerUnit: row.isPerUnit ?? false, mode: row.defaultTarget === 'profit' ? 'profit_only' : 'cost_with_markup',
  })), draft: null, openId: null, bundleId: null, stages: {} };
}
export function updateService(state: ServiceLabState, id: string, patch: Partial<CustomCostItem>): ServiceLabState {
  return { ...state, items: state.items.map(row => row.id === id ? { ...row, ...patch, id: row.id } : row) };
}
export function toggleService(state: ServiceLabState, id: string): ServiceLabState {
  const row = state.items.find(item => item.id === id);
  if (!row) return state;
  return { ...updateService(state, id, { isEnabled: !row.isEnabled }), openId: !row.isEnabled ? id : null };
}
export function prepareService(state: ServiceLabState, id: string): ServiceLabState {
  const row = state.items.find(item => item.id === id);
  return row ? { ...state, draft: { ...row, isEnabled: true }, openId: id } : state;
}
export function commitPreparedService(state: ServiceLabState): ServiceLabState {
  if (!state.draft) return state;
  return { ...updateService(state, state.draft.id, state.draft), draft: null, openId: null };
}
export function applyServiceBundle(state: ServiceLabState, id: string): ServiceLabState {
  const bundle = serviceBundles.find(row => row.id === id);
  if (!bundle) return state;
  const same = state.bundleId === id;
  return { ...state, bundleId: same ? null : id, draft: null, openId: null,
    items: state.items.map(row => ({ ...row, isEnabled: !same && bundle.services.includes(row.id) })) };
}
export const serviceModes: CustomCostMode[] = ['cost_no_markup', 'cost_with_markup', 'profit_only'];
export const serviceModeNames: Record<CustomCostMode, string> = {
  cost_no_markup: 'Без наценки', cost_with_markup: 'С наценкой', profit_only: 'В прибыль',
};
export function nextServiceMode(mode: CustomCostMode = 'cost_with_markup'): CustomCostMode {
  return serviceModes[(serviceModes.indexOf(mode) + 1) % serviceModes.length];
}
export function calculateServiceLab(items: CustomCostItem[], quantity: number, markup: number) {
  const state = createControlsLabState();
  state.form.customCosts = items;
  state.form.quantity = String(Math.max(1, Math.trunc(quantity)));
  state.form.markup = String(Math.max(0, markup));
  state.projectCount = 1;
  state.projectDiscount = 0;
  const settings = { ...controlLabSettings, labor_time_minutes: 0, min_order_price: 0 };
  const result = calculateControlsLab(state, settings).result;
  const base = calculateControlsLab({ ...state, form: { ...state.form, customCosts: [] } }, settings).result;
  return { result, base, extraPrice: Math.round((result.totalFinalPrice - base.totalFinalPrice) * 100) / 100,
    extraProfit: Math.round((result.profitTotal - base.profitTotal) * 100) / 100 };
}

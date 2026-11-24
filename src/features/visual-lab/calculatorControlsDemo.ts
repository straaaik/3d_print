import type { CustomCostItem, Filament, Printer, Settings } from '../../shared/types';
import { draftItemInputs, emptyCalculatorForm, type CalculatorFormDraft } from '../../shared/lib/calculationDraft';
import { calculatePrintCost, calculateProjectTotals } from '../../shared/lib/formulas';
import { estimateDemoLines } from './projectReceiptDemo';

export const controlLabMaterials: Filament[] = [
  { id: 'pla', name: 'PLA · Песочный', price: 1800, weight_g: 1000, material_difficulty_id: 'pla_petg' },
  { id: 'asa', name: 'ASA · Графит', price: 2300, weight_g: 1000, material_difficulty_id: 'abs_asa' },
  { id: 'tpu', name: 'TPU · Чёрный', price: 2900, weight_g: 1000, material_difficulty_id: 'tpu_flex' },
  { id: 'pa', name: 'PA-CF · Карбон', price: 5800, weight_g: 1000, material_difficulty_id: 'nylon_cf' },
];
export const controlLabPrinters: Printer[] = [
  { id: 'a1', name: 'Bambu Lab A1', price: 45000, power_w: 120, lifespan_hours: 8000 },
  { id: 'p1s', name: 'Bambu Lab P1S', price: 85000, power_w: 200, lifespan_hours: 8000 },
];
export const controlLabSettings: Settings = {
  currency: 'RUB', electricity_rate: 6, default_printer_id: 'a1', labor_time_minutes: 20,
  labor_rate_per_hour: 600, is_owner_labor_default: true, is_labor_per_unit_default: false,
  default_markup_percent: 100, default_defect_percent: 5, default_discount_percent: 5, default_urgency_percent: 25, enable_material_difficulty: true,
  material_multipliers: { pla_petg: 100, abs_asa: 120, tpu_flex: 140, nylon_cf: 170 },
};
export interface ControlsLabState {
  form: CalculatorFormDraft;
  laborMode: 'settings' | 'custom';
  projectCount: number;
  projectDiscount: number;
  projectDiscountAmount: number;
  projectUrgency: number;
  projectUrgencyAmount: number;
  projectAgreed: number | null;
}
export function createControlsLabState(): ControlsLabState {
  return {
    form: { ...emptyCalculatorForm(), weight: '180', hours: '5', minutes: '30', quantity: '3',
      filamentId: 'pla', printerId: 'a1', customCosts: [
        { id: 'package', name: 'Упаковка', amount: 35, isPerUnit: true, isEnabled: true, mode: 'cost_no_markup' },
        { id: 'modeling', name: '3D-Моделирование', amount: 150, isEnabled: false, mode: 'profit_only' },
      ] },
    laborMode: 'settings', projectCount: 3, projectDiscount: 5, projectDiscountAmount: 0,
    projectUrgency: 0, projectUrgencyAmount: 0, projectAgreed: null,
  };
}

/** Use production formulas; only fixtures and the proposed settings/override UX are local. */
export function calculateControlsLab(state: ControlsLabState, settings: Settings) {
  const form = state.laborMode === 'settings' ? { ...state.form, laborMinutes: '', laborRate: '',
    isOwnerLabor: settings.is_owner_labor_default ?? false,
    isLaborPerUnit: settings.is_labor_per_unit_default ?? false } : state.form;
  const inputs = draftItemInputs(form, controlLabMaterials, controlLabPrinters, settings);
  const result = calculatePrintCost(inputs);
  const count = Math.min(12, Math.max(1, Math.trunc(state.projectCount)));
  const lines = [{ quantity: inputs.quantity, result }, ...estimateDemoLines(count - 1)];
  const totals = calculateProjectTotals({ lines, discountPercent: state.projectDiscount,
    discountAmount: state.projectDiscountAmount, urgencyPercent: state.projectUrgency,
    urgencyAmount: state.projectUrgencyAmount, agreedPrice: state.projectAgreed });
  return { inputs, result, totals, count };
}

export function patchLabService(services: CustomCostItem[], id: string, patch: Partial<CustomCostItem>) {
  return services.map(service => service.id === id ? { ...service, ...patch, id: service.id } : service);
}

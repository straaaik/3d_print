import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateControlsLab, controlLabSettings, createControlsLabState, patchLabService } from '../src/features/visual-lab/calculatorControlsDemo';

test('automatic markup follows the explicit selected material category and configured rates', () => {
  const state = createControlsLabState();
  for (const [id, expected] of [['pla', 100], ['asa', 120], ['tpu', 140], ['pa', 170]] as const) {
    state.form.filamentId = id;
    assert.equal(calculateControlsLab(state, controlLabSettings).result.appliedMarkupPercent, expected);
  }
  state.form.filamentId = 'pla';
  assert.equal(calculateControlsLab(state, { ...controlLabSettings,
    material_multipliers: { pla_petg: 230 } }).result.appliedMarkupPercent, 230);
  assert.equal(calculateControlsLab(state, { ...controlLabSettings,
    enable_material_difficulty: false, default_markup_percent: 70 }).result.appliedMarkupPercent, 70);
});

test('manual zero markup survives material changes; clearing the override resumes automatic pricing', () => {
  const state = createControlsLabState();
  state.form.markup = '0';
  state.form.filamentId = 'pa';
  assert.equal(calculateControlsLab(state, controlLabSettings).result.appliedMarkupPercent, 0);
  state.form.markup = '';
  assert.equal(calculateControlsLab(state, controlLabSettings).result.appliedMarkupPercent, 170);
});

test('settings labor follows time, rate, owner and per-unit changes without manual entry', () => {
  const state = createControlsLabState();
  const changed = { ...controlLabSettings, labor_time_minutes: 30, labor_rate_per_hour: 800,
    is_labor_per_unit_default: true, is_owner_labor_default: false };
  const { inputs, result } = calculateControlsLab(state, changed);
  assert.equal(inputs.laborMinutes, 30);
  assert.equal(inputs.laborRatePerHour, 800);
  assert.equal(inputs.isOwnerLabor, false);
  assert.equal(inputs.isLaborPerUnit, true);
  assert.equal(result.laborCost, 1200);
  assert.equal(state.form.laborMinutes, '', 'Resolving defaults must not pin them into the draft');
});

test('manual labor including zero takes precedence; returning to settings restores inheritance', () => {
  const state = createControlsLabState();
  state.laborMode = 'custom';
  state.form.laborMinutes = '0';
  state.form.laborRate = '900';
  assert.equal(calculateControlsLab(state, controlLabSettings).result.laborCost, 0);
  state.form.laborMinutes = '60';
  assert.equal(calculateControlsLab(state, controlLabSettings).result.laborCost, 900);
  state.laborMode = 'settings';
  assert.equal(calculateControlsLab(state, controlLabSettings).result.laborCost, 200);
});

test('service toggles, batch/unit prices and accounting modes affect the correct totals', () => {
  const state = createControlsLabState();
  state.form.markup = '100';
  state.form.customCosts = [{ id: 'cost', name: 'Service', amount: 25, isPerUnit: true,
    isEnabled: true, mode: 'cost_no_markup' }];
  const unit = calculateControlsLab(state, controlLabSettings).result;
  assert.equal(unit.customCostsTotal, 75);
  state.form.customCosts = patchLabService(state.form.customCosts, 'cost', { isPerUnit: false });
  const batch = calculateControlsLab(state, controlLabSettings).result;
  assert.equal(batch.customCostsTotal, 25);
  state.form.customCosts = patchLabService(state.form.customCosts, 'cost', { mode: 'cost_with_markup' });
  assert.equal(calculateControlsLab(state, controlLabSettings).result.totalFinalPrice, batch.totalFinalPrice + 25);
  state.form.customCosts = patchLabService(state.form.customCosts, 'cost', { mode: 'profit_only' });
  const profit = calculateControlsLab(state, controlLabSettings).result;
  assert.equal(profit.totalBaseCost, batch.totalBaseCost - 25);
  assert.equal(profit.totalFinalPrice, batch.totalFinalPrice);
  state.form.customCosts = patchLabService(state.form.customCosts, 'cost', { isEnabled: false });
  assert.equal(calculateControlsLab(state, controlLabSettings).result.customCostsTotal, 0);
});

test('project adjustments apply once to all line prices; agreed zero does not fall back', () => {
  const state = createControlsLabState();
  state.form.discountValue = '10';
  state.projectDiscount = 20;
  state.projectDiscountAmount = 30;
  state.projectUrgency = 10;
  const { inputs, result, totals } = calculateControlsLab(state, controlLabSettings);
  assert.equal(totals.quantity, inputs.quantity + 6);
  assert.equal(totals.calculatedFinalPrice, Math.round(Math.max(0,
    totals.priceWithUrgency - totals.priceWithUrgency * 0.2 - 30) * 100) / 100);
  assert.equal(calculateControlsLab({ ...state, projectAgreed: 0 }, controlLabSettings).totals.totalFinalPrice, 0);
  assert.equal(calculateControlsLab({ ...state, projectCount: 1, projectDiscount: 0,
    projectDiscountAmount: 0, projectUrgency: 0 }, controlLabSettings).totals.totalFinalPrice, result.totalFinalPrice);
});

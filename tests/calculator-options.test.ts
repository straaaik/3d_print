import test from 'node:test';
import assert from 'node:assert/strict';
import { convertAdjustment, hasAdjustment, restoreAdjustment } from '../src/shared/lib/calculatorOptions';
import { isMissingDiscountColumn, mergeDiscountSetting, writeSettingsWithDiscountFallback } from '../src/shared/lib/discountSettings';
import { calculateControlsLab, controlLabSettings, createControlsLabState } from '../src/features/visual-lab/calculatorControlsDemo';
import { isSettingsDraftEquivalent } from '../src/widgets/SettingsForm/model';
import { round2 } from '../src/shared/lib/formulas';
import { parseDataBackup } from '../src/shared/lib/dataBackup';

test('switching adjustment units preserves monetary effects including small amounts on large bases', () => {
  for (const [basis, amount] of [[1000, 75], [123456.78, 25], [200000, 10.12], [3000000, 1]]) {
    const percent = convertAdjustment({ percent: 0, amount }, 'percent', basis);
    assert.equal(percent.amount, 0);
    assert.deepEqual(convertAdjustment(percent, 'fixed', basis), { percent: 0, amount });
  }
  assert.deepEqual(convertAdjustment({ percent: 10, amount: 50 }, 'fixed', 1000), { percent: 0, amount: 150 });
  assert.deepEqual(convertAdjustment({ percent: 10, amount: 50 }, 'percent', 1000), { percent: 15, amount: 0 });
});

test('discount activation restores the edited value, including an explicit zero', () => {
  const defaults = { percent: 12, amount: 0 };
  assert.deepEqual(restoreAdjustment(undefined, defaults), defaults);
  assert.deepEqual(restoreAdjustment({ percent: 0, amount: 0 }, defaults), { percent: 0, amount: 0 });
  assert.deepEqual(restoreAdjustment({ percent: 7.5, amount: 100 }, defaults), { percent: 7.5, amount: 100 });
  assert.equal(hasAdjustment({ percent: 0, amount: 50 }), true);
  assert.equal(hasAdjustment({ percent: 0, amount: 0 }), false);
});

test('turning a discount off removes it from line and project totals; reactivation applies settings', () => {
  const state = createControlsLabState();
  state.projectCount = 1;
  state.projectDiscount = 0;
  const base = calculateControlsLab(state, controlLabSettings).totals.totalFinalPrice;
  const restored = restoreAdjustment(undefined, { percent: 12, amount: 0 });
  state.form.discountValue = String(restored.percent);
  const item = calculateControlsLab(state, controlLabSettings);
  assert.equal(item.result.totalFinalPrice, round2(base * 0.88));
  state.projectDiscount = 10;
  assert.equal(calculateControlsLab(state, controlLabSettings).totals.totalFinalPrice, round2(item.result.totalFinalPrice * 0.9));
  state.form.discountValue = '0';
  state.projectDiscount = 0;
  assert.equal(calculateControlsLab(state, controlLabSettings).totals.totalFinalPrice, base);
});

test('manually entered batch quantity multiplies services per unit and leaves per-batch services fixed', () => {
  const state = createControlsLabState();
  state.form.quantity = '17';
  state.form.customCosts = [
    { id: 'unit', name: 'Unit', amount: 10, isPerUnit: true, isEnabled: true, mode: 'cost_no_markup' },
    { id: 'batch', name: 'Batch', amount: 50, isPerUnit: false, isEnabled: true, mode: 'cost_no_markup' },
  ];
  assert.equal(calculateControlsLab(state, controlLabSettings).result.customCostsTotal, 220);
  state.form.customCosts[0].isEnabled = false;
  assert.equal(calculateControlsLab(state, controlLabSettings).result.customCostsTotal, 50);
});

test('settings write strips local metadata and uses the server result after migration', async () => {
  const saved = { ...controlLabSettings, default_discount_percent: 7.5 };
  let calls = 0;
  const result = await writeSettingsWithDiscountFallback({ ...saved, discount_local_only: true }, async payload => {
    calls++;
    assert.equal('discount_local_only' in payload, false);
    assert.equal(payload.default_discount_percent, 7.5);
    return { data: saved, error: null };
  });
  assert.equal(calls, 1);
  assert.equal(result.discount_local_only, undefined);
});

test('missing discount column retries the owned legacy payload and reports local-only status', async () => {
  const calls: Record<string, unknown>[] = [];
  const result = await writeSettingsWithDiscountFallback({ ...controlLabSettings, user_id: 'owner', default_discount_percent: 0 }, async payload => {
    calls.push(payload);
    return calls.length === 1 ? { data: null, error: { code: 'PGRST204', message: "Could not find the 'default_discount_percent' column" } }
      : { data: { ...controlLabSettings, default_discount_percent: undefined }, error: null };
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[1].user_id, 'owner');
  assert.equal('default_discount_percent' in calls[1], false);
  assert.equal(result.default_discount_percent, 0);
  assert.equal(result.discount_local_only, true);
});

test('authorization failure and unrelated missing columns never trigger local success', async () => {
  for (const error of [{ code: '42501', message: 'permission denied' },
    { code: 'PGRST204', message: "Missing 'labor_rate_per_hour' column" }]) {
    let calls = 0;
    await assert.rejects(writeSettingsWithDiscountFallback({ ...controlLabSettings }, async () => {
      calls++;
      return { data: null, error };
    }), cause => cause === error);
    assert.equal(calls, 1);
    assert.equal(isMissingDiscountColumn(error), false);
  }
});

test('fallback retry cannot hide a rejected legacy write', async () => {
  const rejection = { code: '42501', message: 'RLS denied' };
  let calls = 0;
  await assert.rejects(writeSettingsWithDiscountFallback({ ...controlLabSettings }, async () => ({
    data: null, error: ++calls === 1 ? { code: '42703', message: 'column default_discount_percent does not exist' } : rejection,
  })), cause => cause === rejection);
});

test('cloud loads preserve a local zero before migration and use the cloud discount after migration', () => {
  const legacy = { ...controlLabSettings, default_discount_percent: undefined };
  const cached = { ...controlLabSettings, default_discount_percent: 0, discount_local_only: true };
  assert.equal(mergeDiscountSetting(legacy, cached).default_discount_percent, 0);
  assert.equal(mergeDiscountSetting(legacy, cached).discount_local_only, true);
  assert.equal(mergeDiscountSetting(controlLabSettings, cached).default_discount_percent, 5);
  assert.equal(mergeDiscountSetting(controlLabSettings, cached).discount_local_only, undefined);
  assert.equal(mergeDiscountSetting(controlLabSettings, cached, true).default_discount_percent, 0,
    'A queued local choice must survive cloud reload until the write is acknowledged');
  assert.equal(mergeDiscountSetting(controlLabSettings, cached, true).discount_local_only, true);
});

test('backup settings keep valid discounts and reject out-of-range or nonfinite values before restore', () => {
  assert.equal(parseDataBackup({ settings: { ...controlLabSettings, default_discount_percent: 0 } }).settings?.default_discount_percent, 0);
  assert.equal(parseDataBackup({ settings: { ...controlLabSettings, default_discount_percent: undefined } }).settings?.default_discount_percent, undefined);
  for (const value of [-1, 101, Number.NaN, Number.POSITIVE_INFINITY, '10']) {
    assert.throws(() => parseDataBackup({ settings: { ...controlLabSettings, default_discount_percent: value } }), /settings/);
  }
});

test('unsaved default discount participates in settings hydration protection', () => {
  const settings = controlLabSettings;
  const draft = { currency: settings.currency, electricityRate: String(settings.electricity_rate), defaultPrinterId: settings.default_printer_id ?? '',
    minOrderPrice: String(settings.min_order_price ?? 300), laborRate: String(settings.labor_rate_per_hour), laborTimeMinutes: String(settings.labor_time_minutes),
    isOwnerLaborDefault: true, isLaborPerUnitDefault: false, defaultMarkup: '100', defaultDefect: '5',
    defaultUrgencyPercent: '25', defaultDiscountPercent: '5', enableMaterialDifficulty: true, materialMultipliers: settings.material_multipliers ?? {} };
  assert.equal(isSettingsDraftEquivalent(draft, settings), true);
  assert.equal(isSettingsDraftEquivalent({ ...draft, defaultDiscountPercent: '0' }, settings), false);
});

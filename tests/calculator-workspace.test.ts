import test from 'node:test';
import assert from 'node:assert/strict';
import { createClientReceiptRows, receiptRowsTotal } from '../src/widgets/Calculator/clientReceiptModel';
import { addDraftItem, createCalculationDraft, emptyCalculatorForm, removeDraftItem, resetCalculationDraft, updateDraftForm } from '../src/shared/lib/calculationDraft';
import { applyCalculatorProfile, CALCULATOR_PROFILES, calculationPriceBasis, calculatorSpoolOffer, moveDraftItem,
  profitabilityTarget, profileValues, projectPriceBasis, undoDraftChange, validCalculatorProfiles } from '../src/shared/lib/calculatorWorkspace';
import { calculatePrintCost } from '../src/shared/lib/formulas';
import { emptyFoundationState } from '../src/shared/lib/foundationStorage';

test('profiles preserve labor accounting and applying a legacy profile clears a newer override', () => {
  const current = { ...emptyCalculatorForm(), laborMode: 'cost_no_markup' as const, isOwnerLabor: false };
  const profile = { id: 'pass-through', name: 'Без наценки', values: profileValues(current) };
  const [loaded] = validCalculatorProfiles(JSON.parse(JSON.stringify([profile])));
  assert.equal(applyCalculatorProfile(emptyCalculatorForm(), loaded).laborMode, 'cost_no_markup');
  const legacy = applyCalculatorProfile(current, CALCULATOR_PROFILES[0]);
  assert.equal(legacy.laborMode, undefined);
  assert.equal(legacy.isOwnerLabor, true);
  assert.deepEqual(validCalculatorProfiles([{ ...profile, values: { ...profile.values, laborMode: 'unknown' } }]), []);
});

test('client receipt preserves agreed totals below service cost, including a free order and fractional cents', () => {
  for (const total of [0, 50, 100, 620, 12.34]) {
    const rows = createClientReceiptRows({ totalFinalPrice: total, discountTotal: 10,
      customCostsBreakdown: [{ id: 'pack', name: 'Упаковка', totalAmount: 100, isPerUnit: false }] }, '3', false);
    assert.equal(receiptRowsTotal(rows), total);
    assert.ok(rows.find(row => row.id === 'production')!.amount >= 0);
  }
});

const form = () => ({ ...emptyCalculatorForm(), weight: '100', markup: '100', defect: '0', laborMinutes: '0' });
const calculate = (patch = {}) => calculatePrintCost({ weightG: 100, hours: 1, minutes: 0, laborMinutes: 0,
  quantity: 1, filament: { id: 'pla', name: 'PLA', weight_g: 1000, price: 1000 }, printer: null, settings: null, ...patch });

test('price approval signatures ignore disclosure, approval itself and item ordering, but detect changed inputs/costs', () => {
  const input = form(), result = calculate();
  const basis = calculationPriceBasis(input, result);
  assert.equal(calculationPriceBasis({ ...input, agreedPrice: '50', agreedPriceBasis: basis,
    discountControl: { enabled: true, remembered: { percent: 0, amount: 0 } } }, result), basis);
  assert.notEqual(calculationPriceBasis({ ...input, quantity: '3' }, result), basis);
  assert.notEqual(calculationPriceBasis(input, calculate({ weightG: 120 })), basis);
  let draft = createCalculationDraft('alice', input);
  draft = addDraftItem(draft);
  const lines = draft.items.map(item => ({ id: item.id, result }));
  assert.equal(projectPriceBasis(draft, lines), projectPriceBasis(moveDraftItem(draft, draft.items[1].id, -1), lines));
});

test('undo deletion restores the original position, comparison and active item while preserving later edits', () => {
  const before = addDraftItem(createCalculationDraft('alice', form()));
  before.compareItemIds = before.items.map(item => item.id);
  const after = removeDraftItem(before, before.activeItemId);
  const edited = updateDraftForm(after, after.activeItemId, { weight: '999' });
  const restored = undoDraftChange(edited, { kind: 'delete', label: 'Удаление', before, after });
  assert.equal(restored.items.length, 2);
  assert.equal(restored.items[0].form.weight, '999');
  assert.equal(restored.activeItemId, before.activeItemId);
  assert.deepEqual(restored.compareItemIds, before.compareItemIds);
  assert.equal(undoDraftChange({ ...edited, user_id: 'bob' }, { kind: 'delete', label: '', before, after }).user_id, 'bob');
});

test('undo reset restores the previous project and retains new work entered after reset', () => {
  const before = createCalculationDraft('alice', form()), after = resetCalculationDraft('alice');
  const record = { kind: 'reset' as const, label: 'Сброс', before, after };
  assert.deepEqual(undoDraftChange(after, record), before);
  const edited = updateDraftForm(after, after.activeItemId, { weight: '25' });
  const restored = undoDraftChange(edited, record);
  assert.equal(restored.project.id, before.project.id);
  assert.equal(restored.items.length, 2);
  assert.equal(restored.items[1].form.weight, '25');
  const withNew = addDraftItem(after);
  const selectedUnchanged = { ...withNew, activeItemId: after.activeItemId };
  const restoredWithNew = undoDraftChange(selectedUnchanged, record);
  assert.ok(restoredWithNew.items.some(item => item.id === restoredWithNew.activeItemId));
});

test('profiles replace only pricing controls and clone services without overwriting batch inputs or agreed amount', () => {
  const original = { ...form(), agreedPrice: '50', filamentId: 'pla', printerId: 'printer' };
  const next = applyCalculatorProfile(original, CALCULATOR_PROFILES[1]);
  assert.equal(next.weight, original.weight);
  assert.equal(next.agreedPrice, '50');
  assert.equal(next.filamentId, 'pla');
  assert.equal(next.markup, '50');
  const profile = { id: 'own', name: 'Свой', values: profileValues(next) };
  assert.equal(validCalculatorProfiles([profile, { id: 'broken' }]).length, 1);
  assert.deepEqual(profile.values, profileValues(next));
});

test('profitability uses margin on revenue, rounds up to cents and bounds unsafe target margins', () => {
  assert.deepEqual(profitabilityTarget(100, 50), { breakEven: 100, price: 200, profit: 100 });
  assert.equal(profitabilityTarget(100, 30).price, 142.86);
  assert.equal(profitabilityTarget(100, 30, 200).price, 200);
  assert.equal(profitabilityTarget(0, 30).price, 0);
  assert.ok(Number.isFinite(profitabilityTarget(100, 100).price));
});

test('profiles preserve mixed legacy conditions and ignore fields outside pricing even in stored data', () => {
  const input = { ...form(), discountValue: '5', discountExtraAmount: '20' };
  const profile = { id: 'legacy', name: 'Смешанный', values: { ...profileValues(input), weight: '999', filamentId: 'foreign' } };
  const [validated] = validCalculatorProfiles([profile]);
  const next = applyCalculatorProfile(input, validated);
  assert.equal(next.weight, '100');
  assert.equal(next.filamentId, '');
  assert.equal(next.discountExtraAmount, '20');
  assert.ok(!('weight' in validated.values));
});

test('spool display uses the latest purchase without changing the average cost used by formulas', () => {
  const state = emptyFoundationState('alice');
  state.variants = [{ id: 'variant', user_id: 'alice', created_at: '', legacy_filament_id: 'pla', material_line_id: null,
    name: 'PLA', color: '', stock_g: 100, average_cost_per_g: 2, revision: 0 }];
  state.purchases = [{ id: 'purchase', user_id: 'alice', created_at: '2026-10-24', purchased_at: '2026-10-24',
    variant_id: 'variant', event_key: 'purchase', weight_g: 500, total_price: 1000 }];
  const filament = { id: 'pla', name: 'PLA', price: 2000, weight_g: 1000 };
  assert.deepEqual(calculatorSpoolOffer(filament, state), { price: 1000, weight: 500, source: 'purchase' });
  assert.equal(filament.price / filament.weight_g, 2);
  state.purchases = [];
  assert.equal(calculatorSpoolOffer(filament, state).source, 'estimate');
});

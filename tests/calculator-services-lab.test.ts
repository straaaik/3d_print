import test from 'node:test';
import assert from 'node:assert/strict';
import { applyServiceBundle, calculateServiceLab, commitPreparedService, createServiceLabState,
  nextServiceMode, prepareService, toggleService, updateService } from '../src/features/visual-lab/calculatorServicesDemo';

test('service toggles preserve edited prices and accounting while excluding disabled services', () => {
  let state = createServiceLabState();
  state = updateService(state, 'package', { amount: 12.5, isPerUnit: true, mode: 'cost_no_markup' });
  state = toggleService(state, 'package');
  assert.equal(calculateServiceLab(state.items, 3, 100).extraPrice, 37.5);
  state = toggleService(state, 'package');
  assert.equal(calculateServiceLab(state.items, 3, 100).extraPrice, 0);
  state = toggleService(state, 'package');
  assert.equal(state.items.find(row => row.id === 'package')?.amount, 12.5);
  assert.equal(calculateServiceLab(state.items, 3, 100).extraPrice, 37.5);
});

test('a prepared service cannot change the quote before confirmation, and explicit zero is valid', () => {
  let state = prepareService(createServiceLabState(), 'package');
  state = { ...state, draft: { ...state.draft!, amount: 70, mode: 'profit_only' } };
  assert.equal(calculateServiceLab(state.items, 3, 100).extraPrice, 0);
  state = commitPreparedService(state);
  assert.equal(calculateServiceLab(state.items, 3, 100).extraPrice, 70);
  assert.equal(calculateServiceLab(state.items, 3, 100).extraProfit, 70);
  state = prepareService(state, 'package');
  state = { ...state, draft: { ...state.draft!, amount: 0 } };
  assert.equal(calculateServiceLab(state.items, 3, 100).extraPrice, 70);
  state = commitPreparedService(state);
  assert.equal(state.items.find(row => row.id === 'package')?.isEnabled, true);
  assert.equal(calculateServiceLab(state.items, 3, 100).extraPrice, 0);
});

test('cancelling a draft does not mutate the previously confirmed service', () => {
  let state = toggleService(createServiceLabState(), 'package');
  const original = state.items.find(row => row.id === 'package')!;
  state = prepareService(state, 'package');
  state.draft = { ...state.draft!, amount: 999, isPerUnit: true };
  state = { ...state, draft: null };
  assert.deepEqual(state.items.find(row => row.id === 'package'), original);
});

test('bundles replace service selection and toggling a bundle off preserves custom pricing', () => {
  let state = updateService(createServiceLabState(), 'package', { amount: 42 });
  state = applyServiceBundle(state, 'shipping');
  assert.deepEqual(state.items.filter(row => row.isEnabled).map(row => row.id).sort(), ['delivery', 'package']);
  assert.equal(state.items.find(row => row.id === 'package')?.amount, 42);
  state = applyServiceBundle(state, 'finish');
  assert.deepEqual(state.items.filter(row => row.isEnabled).map(row => row.id).sort(), ['consumables', 'labor', 'painting']);
  state = applyServiceBundle(state, 'finish');
  assert.equal(state.items.some(row => row.isEnabled), false);
  assert.equal(state.bundleId, null);
});

test('one accounting button cycles every supported mode and each mode has the intended financial effect', () => {
  const state = createServiceLabState();
  const item = { ...state.items[0], amount: 100, isEnabled: true, isPerUnit: false };
  assert.equal(nextServiceMode('cost_with_markup'), 'profit_only');
  assert.equal(nextServiceMode('profit_only'), 'cost_no_markup');
  assert.equal(nextServiceMode('cost_no_markup'), 'cost_with_markup');
  const cost = calculateServiceLab([{ ...item, mode: 'cost_no_markup' }], 3, 80);
  const markup = calculateServiceLab([{ ...item, mode: 'cost_with_markup' }], 3, 80);
  const profit = calculateServiceLab([{ ...item, mode: 'profit_only' }], 3, 80);
  assert.equal(cost.extraPrice, 100);
  assert.equal(cost.extraProfit, 0);
  assert.equal(markup.extraPrice, 180);
  assert.equal(markup.extraProfit, 80);
  assert.equal(profit.extraPrice, 100);
  assert.equal(profit.extraProfit, 100);
});

test('every experiment starts from independent service values', () => {
  const first = createServiceLabState(), second = createServiceLabState();
  first.items[0].amount = 1234;
  first.items[0].isEnabled = true;
  assert.equal(second.items[0].amount, 100);
  assert.equal(second.items[0].isEnabled, false);
});

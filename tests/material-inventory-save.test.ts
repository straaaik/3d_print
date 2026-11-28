import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import ts from 'typescript';
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { createInventoryRepository } from '../src/shared/api/inventoryRepository';
import { detectMaterialDifficulty } from '../src/shared/lib/materialDifficulty';
import type { FilamentModalSaveParams } from '../src/widgets/FilamentList/FilamentModal';
import { buildFilamentCatalog } from '../src/widgets/FilamentList/filamentCatalog';
import { emptyFoundationState } from '../src/shared/lib/foundationStorage';
import { defaultFilamentLineView, getFilamentLineMaterials, getFilamentLineSummary, getFilamentTypeOptions } from '../src/widgets/FilamentList/filamentLineModel';

function fixture() {
  const values = new Map<string, string>();
  const repository = createInventoryRepository({ ownerId: 'alice',
    storage: { getItem: key => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value); } },
    lock: async (_name, callback) => callback(),
  });
  const refs: { current: unknown }[] = [];
  let refIndex = 0;
  let failAfterKind: string | null = null;
  const commands: { id: string; kind: string }[] = [];
  const execute = async (command: Parameters<typeof repository.execute>[0]) => {
    commands.push(command);
    const result = await repository.execute(command);
    if (failAfterKind === command.kind) { failAfterKind = null; throw new Error('lost response'); }
    return result;
  };
  const mocks: Record<string, unknown> = {
    react: { ...React, useEffect: () => undefined, useState: (value: unknown) => [value, () => undefined],
      useRef: (value: unknown) => { const index = refIndex++; return refs[index] ?? (refs[index] = { current: value }); } },
    'motion/react': { motion: new Proxy({}, { get: (_target, key) => `motion.${String(key)}` }), useReducedMotion: () => true },
    '../../entities/model/DataProvider': { useData: () => ({ settings: {} }) },
    '../../entities/model/InventoryProvider': { useInventory: () => ({ ...repository.inspect(), execute, reload: async () => undefined }) },
    '../../shared/lib/format': { formatCurrency: String, formatDate: String },
    '../../shared/lib/materialDifficulty': { detectMaterialDifficulty },
    './FilamentModal': { FilamentModal: 'FilamentModal' },
    './filamentCatalog': { buildFilamentCatalog },
    './filamentLineModel': { defaultFilamentLineView },
  };
  const code = ts.transpileModule(readFileSync(resolve('src/widgets/FilamentList/MaterialInventory.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const loaded = { exports: {} as { MaterialInventory: () => unknown } };
  new Function('require', 'module', 'exports', code)((id: string) => mocks[id] ?? (
    id === 'react/jsx-runtime' ? jsxRuntime : new Proxy({}, { get: (_target, key) => String(key) })
  ), loaded, loaded.exports);
  const findSave = (node: unknown): ((params: FilamentModalSaveParams) => Promise<void>) | null => {
    if (Array.isArray(node)) { for (const child of node) { const result = findSave(child); if (result) return result; } }
    if (!node || typeof node !== 'object' || !('props' in node)) return null;
    const element = node as { type: unknown; props: { children?: unknown; onSave?: (params: FilamentModalSaveParams) => Promise<void> } };
    return element.type === 'FilamentModal' ? element.props.onSave! : findSave(element.props.children);
  };
  return { repository, commands, newSession: () => { refs.length = 0; }, failAfter: (kind: string) => { failAfterKind = kind; },
    save: (params: FilamentModalSaveParams) => { refIndex = 0; return findSave(loaded.exports.MaterialInventory())!(params); } };
}

const params: FilamentModalSaveParams = { manufacturerName: 'New brand', materialTypeName: 'PETG',
  name: 'Black', color: '#111111', initialWeightG: 1000, initialPrice: 1200 };

function lineOverviewFixture() {
  const state = emptyFoundationState('alice');
  const owned = { user_id: 'alice', created_at: '2026-10-01T00:00:00Z' };
  state.manufacturers = [{ ...owned, id: 'maker', name: 'Bambu Lab' }, { ...owned, id: 'other', name: 'Other' }];
  state.materialTypes = ['PLA', 'PETG', 'ABS'].map((name, index) => ({ ...owned, id: `t${index}`, name, difficulty_id: null }));
  state.materialLines = [0, 1, 2, 3, 4].map(index => ({ ...owned, id: `l${index}`, name: `Line ${index}`, manufacturer_id: index === 4 ? 'other' : 'maker', material_type_id: index < 3 ? `t${index}` : null }));
  state.variants = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Outside'].map((name, index) => ({ ...owned, id: `v${index}`, name, color: ['#ffffff', '#FFFFFF', '#111111', '#999999', '#999999'][index],
    created_at: `2026-10-0${index + 1}T00:00:00Z`, material_line_id: `l${index}`, legacy_filament_id: null,
    stock_g: [1000, 0, 500, 100, 90000][index], average_cost_per_g: [1, 3, 2, 5, 9][index], revision: 0 }));
  state.purchases = [
    { ...owned, id: 'p1', variant_id: 'v0', weight_g: 1200, total_price: 1200, purchased_at: '2026-10-01T00:00:00Z', event_key: 'p1' },
    { ...owned, id: 'p2', variant_id: 'v2', weight_g: 600, total_price: 1200, purchased_at: '2026-10-02T00:00:00Z', event_key: 'p2' },
    { ...owned, id: 'p3', variant_id: 'v4', weight_g: 90000, total_price: 90000, purchased_at: '2026-10-18T00:00:00Z', event_key: 'p3' },
  ];
  state.filamentMovements = [1200, -200, -100, 100, -900].map((delta, index) => ({ ...owned, id: `move${index}`, variant_id: ['v0', 'v0', 'v2', 'v3', 'v4'][index],
    event_key: `move${index}`, source: 'manual_adjustment', source_id: `move${index}`, delta_g: delta, unit_cost_per_g: 1, balance_after_g: 0 }));
  state.deficits = [{ ...owned, id: 'd1', variant_id: 'v1', grams: 50, event_key: 'd1', source_id: 'd1' },
    { ...owned, id: 'd2', variant_id: 'v4', grams: 999, event_key: 'd2', source_id: 'd2' }];
  return { state, line: buildFilamentCatalog(state.variants, state.materialLines, state.manufacturers, state.materialTypes)[0] };
}

test('line statistics use only that line and weight average cost by remaining stock', () => {
  const { state, line } = lineOverviewFixture();
  assert.deepEqual(getFilamentLineSummary(line, state), {
    count: 4, typeCount: 3, colorCount: 3, inStockCount: 3, emptyCount: 1,
    stockG: 1600, stockValue: 2500, averageCostPerG: 1.5625,
    purchaseCount: 2, purchasedG: 1800, purchasedValue: 2400, lastPurchaseAt: '2026-10-02T00:00:00Z',
    usedG: 300, movementCount: 4, deficitG: 50,
  });
});

test('line material filters combine configured plastic type, availability and case-insensitive search', () => {
  const { state, line } = lineOverviewFixture();
  const ids = (view: Partial<typeof defaultFilamentLineView>) => getFilamentLineMaterials(line, state.variants, { ...defaultFilamentLineView, ...view }).map(material => material.id);
  assert.deepEqual(ids({ material: 'pEtG', availability: 'empty', query: ' BETA ' }), ['v1']);
  assert.deepEqual(ids({ material: 'pla', query: 'Beta' }), []);
  assert.deepEqual(ids({ material: '' }), ['v3']);
  assert.deepEqual(ids({ availability: 'available', sort: 'stock-desc' }), ['v0', 'v2', 'v3']);
  assert.deepEqual(ids({ query: '#111111' }), ['v2']);
});

test('line sorting supports name, stock, cost, type and newest without mutating inventory', () => {
  const { state, line } = lineOverviewFixture();
  const before = JSON.stringify({ state, line });
  const ids = (sort: typeof defaultFilamentLineView.sort) => getFilamentLineMaterials(line, state.variants, { ...defaultFilamentLineView, sort }).map(material => material.id);
  assert.deepEqual(ids('name-asc'), ['v0', 'v1', 'v3', 'v2']);
  assert.deepEqual(ids('name-desc'), ['v2', 'v3', 'v1', 'v0']);
  assert.deepEqual(ids('stock-desc'), ['v0', 'v2', 'v3', 'v1']);
  assert.deepEqual(ids('stock-asc'), ['v1', 'v3', 'v2', 'v0']);
  assert.deepEqual(ids('cost-asc'), ['v0', 'v2', 'v1', 'v3']);
  assert.deepEqual(ids('cost-desc'), ['v3', 'v1', 'v2', 'v0']);
  assert.deepEqual(ids('newest'), ['v3', 'v2', 'v1', 'v0']);
  assert.deepEqual(ids('material'), ['v3', 'v2', 'v1', 'v0']);
  assert.equal(JSON.stringify({ state, line }), before);
});

test('type controls merge case variants, retain custom types and expose missing assignments', () => {
  const { line } = lineOverviewFixture();
  const materials = [...line.materials, { ...line.materials[0], id: 'extra', material: ' pla ' }, { ...line.materials[0], id: 'custom', material: 'PETG-CF' }];
  assert.deepEqual(getFilamentTypeOptions(materials).map(type => [type.value, type.count]), [['abs', 1], ['petg', 1], ['petg-cf', 1], ['pla', 2], ['', 1]]);
});

test('a line with no stock or purchases has finite zero-cost statistics', () => {
  const { state, line } = lineOverviewFixture();
  const emptyLine = { ...line, materials: [line.materials[1]] };
  const summary = getFilamentLineSummary(emptyLine, state);
  assert.equal(summary.stockG, 0);
  assert.equal(summary.averageCostPerG, 0);
  assert.equal(summary.purchaseCount, 0);
  assert.equal(summary.lastPurchaseAt, null);
});

test('catalog groups accounting lines by manufacturer without changing variants or stock', () => {
  const state = emptyFoundationState('alice');
  const owned = { user_id: 'alice', created_at: '2026-10-18T00:00:00Z' };
  state.manufacturers = [{ ...owned, id: 'm1', name: 'Bambu Lab' }, { ...owned, id: 'm2', name: 'Bambu Lab' }];
  state.materialTypes = [{ ...owned, id: 't1', name: 'PLA', difficulty_id: null }, { ...owned, id: 't2', name: 'PETG', difficulty_id: null }];
  state.materialLines = [{ ...owned, id: 'l1', name: 'Bambu PLA', manufacturer_id: 'm1', material_type_id: 't1' },
    { ...owned, id: 'l2', name: 'Bambu PETG', manufacturer_id: 'm1', material_type_id: 't2' },
    { ...owned, id: 'l3', name: 'Other PLA', manufacturer_id: 'm2', material_type_id: 't1' }];
  state.variants = ['l1', 'l2', 'l3'].map((line, index) => ({ ...owned, id: `v${index}`, name: `Spool ${index}`, color: '#112233', stock_g: 10.25 + index,
    material_line_id: line, legacy_filament_id: null, average_cost_per_g: 1, revision: 0 }));
  const before = JSON.stringify(state);
  const catalog = buildFilamentCatalog(state.variants, state.materialLines, state.manufacturers, state.materialTypes);
  assert.equal(catalog.length, 2);
  assert.deepEqual(catalog[0].materials.map(item => item.id), ['v0', 'v1']);
  assert.deepEqual(catalog[0].materials.map(item => item.material), ['PLA', 'PETG']);
  assert.equal(catalog[0].stock, 21.5);
  assert.equal(JSON.stringify(state), before);
});

test('catalog keeps unassigned and missing manufacturer materials reachable', () => {
  const owned = { user_id: 'alice', created_at: '2026-10-18T00:00:00Z' };
  const variants = [null, 'missing', 'orphan'].map((line, index) => ({ ...owned, id: `v${index}`, name: `Spool ${index}`, color: '#112233', stock_g: index,
    material_line_id: line, legacy_filament_id: null, average_cost_per_g: 1, revision: 0 }));
  const catalog = buildFilamentCatalog(variants, [{ ...owned, id: 'orphan', name: 'Custom line', manufacturer_id: 'missing', material_type_id: null }], [], []);
  assert.deepEqual(catalog.map(item => [item.name, item.materials.length]), [['Без линейки', 2], ['Custom line', 1]]);
  assert.deepEqual(catalog.flatMap(item => item.materials.map(material => material.id)), ['v0', 'v1', 'v2']);
});

test('real inventory save creates missing directories and optional purchase in fallback with distinct IDs', async () => {
  const f = fixture();
  await f.save(params);
  const state = f.repository.inspect().state;
  assert.equal(state.manufacturers.length, 1);
  assert.equal(state.materialTypes.length, 1);
  assert.equal(state.materialLines.length, 1);
  assert.equal(state.variants.length, 1);
  assert.equal(state.variants[0].stock_g, 1000);
  assert.equal(state.purchases.length, 1);
  assert.equal(new Set(f.commands.map(command => command.id)).size, 5);
});

test('save without initial purchase does not add stock or purchase', async () => {
  const f = fixture();
  await f.save({ ...params, initialPrice: null });
  assert.equal(f.repository.inspect().state.variants[0].stock_g, 0);
  assert.equal(f.repository.inspect().state.purchases.length, 0);
});

test('edit can create a new directory while preserving the existing stock', async () => {
  const f = fixture();
  await f.save(params);
  const id = f.repository.inspect().state.variants[0].id;
  await f.save({ ...params, variantId: id, manufacturerName: 'Second brand' });
  const state = f.repository.inspect().state;
  assert.equal(state.manufacturers.length, 2);
  assert.equal(state.variants.length, 1);
  assert.equal(state.variants[0].stock_g, 1000);
  assert.equal(state.purchases.length, 1);
});

for (const kind of ['saveManufacturer', 'saveVariant', 'purchase']) {
  test(`retry after ${kind} lost response reuses the same command and does not duplicate partial creation`, async () => {
    const f = fixture();
    f.failAfter(kind);
    await assert.rejects(f.save(params), /lost response/);
    const failed = f.commands.at(-1)!;
    await f.save(params);
    const state = f.repository.inspect().state;
    assert.equal(state.manufacturers.length, 1);
    assert.equal(state.materialTypes.length, 1);
    assert.equal(state.materialLines.length, 1);
    assert.equal(state.variants.length, 1);
    assert.equal(state.purchases.length, 1);
    assert.equal(state.variants[0].stock_g, 1000);
    assert.equal(f.commands.filter(command => command.id === failed.id).length, 2);
  });
}

test('changing name after a partial save updates the same variant without repeating the initial purchase', async () => {
  const f = fixture();
  f.failAfter('purchase');
  await assert.rejects(f.save(params), /lost response/);
  await f.save({ ...params, name: 'Corrected name' });
  const state = f.repository.inspect().state;
  assert.equal(state.variants.length, 1);
  assert.equal(state.variants[0].name, 'Corrected name');
  assert.equal(state.variants[0].stock_g, 1000);
  assert.equal(state.purchases.length, 1);
});

test('saving with existing directories uses distinct variant and purchase commands', async () => {
  const f = fixture();
  await f.save(params);
  const before = f.commands.length;
  f.newSession();
  await f.save({ ...params, name: 'Second spool' });
  assert.equal(f.commands.length - before, 2);
  assert.notEqual(f.commands[before].id, f.commands[before + 1].id);
  assert.equal(f.repository.inspect().state.materialLines.length, 1);
  assert.equal(f.repository.inspect().state.variants.length, 2);
  assert.equal(f.repository.inspect().state.purchases.length, 2);
});

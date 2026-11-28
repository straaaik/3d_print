import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePrintCost, calculateProjectTotals, calculateAssemblyTotals, type CalculateCostParams } from '../src/shared/lib/formulas';
import { createProjectCatalogPlan, saveProjectCatalogPlan, type ProjectCatalogProgress } from '../src/shared/lib/projectCatalog';

function fixture() {
  const input: CalculateCostParams = { weightG: 150, hours: 3, minutes: 0, laborMinutes: 10,
    laborRatePerHour: 600, isLaborPerUnit: true, isOwnerLabor: false, quantity: 3, markupPercent: 100, defectPercent: 0,
    filament: { id: 'pla', name: 'PLA', price: 1000, weight_g: 1000 }, printer: null, settings: null,
    customCostItems: [
      { id: 'packing', name: 'Упаковка', amount: 9, mode: 'cost_no_markup', isEnabled: true },
      { id: 'fee', name: 'Услуга', amount: 5, mode: 'profit_only', isPerUnit: true, isEnabled: true },
    ] };
  const lines = [input, { ...structuredClone(input), quantity: 2, weightG: 100, hours: 2 }].map((inputs, index) => ({
    id: `line-${index}`, name: `Деталь ${index + 1}`, quantity: inputs.quantity, inputs, result: calculatePrintCost(inputs),
  }));
  return { lines, totals: calculateProjectTotals({ lines }) };
}

test('project products retain full batch snapshots and create no physical stock', () => {
  const { lines, totals } = fixture();
  const original = structuredClone(lines);
  const plan = createProjectCatalogPlan('products', 'Проект', lines, totals);
  for (const [index, product] of plan.products.entries()) {
    assert.equal(product.quantity, lines[index].quantity);
    assert.equal(product.weight_g, lines[index].inputs.weightG);
    assert.equal(product.base_cost, lines[index].result.totalBaseCost);
    assert.equal(product.final_price, lines[index].result.totalFinalPrice);
    assert.deepEqual(product.calculation_snapshot!.inputs, lines[index].inputs);
    assert.equal(product.stock_quantity, 0);
  }
  plan.products[0].calculation_snapshot!.inputs.customCostItems![0].amount = 100;
  assert.deepEqual(lines, original);
});

test('project agreement zero is retained for every product with unchanged costs', () => {
  const { lines } = fixture();
  const plan = createProjectCatalogPlan('collection', 'Коллекция', lines, calculateProjectTotals({ lines, agreedPrice: 0 }));
  for (const [index, product] of plan.products.entries()) {
    assert.equal(product.final_price, 0);
    assert.equal(product.agreed_price, 0);
    assert.equal(product.calculation_snapshot!.result.totalFinalPrice, 0);
    assert.equal(product.base_cost, lines[index].result.totalBaseCost);
  }
});

test('project price allocation retains exact cents, including zero-priced calculations', () => {
  const { lines } = fixture();
  for (const total of [0.01, 123.45, 10000]) {
    const plan = createProjectCatalogPlan('products', 'Проект', lines, calculateProjectTotals({ lines, agreedPrice: total }));
    assert.equal(plan.products.reduce((sum, item) => sum + Math.round(item.final_price * 100), 0), Math.round(total * 100));
  }
  const free = lines.map(line => ({ ...line, inputs: { ...line.inputs, agreedPrice: 0 }, result: calculatePrintCost({ ...line.inputs, agreedPrice: 0 }) }));
  const plan = createProjectCatalogPlan('products', 'Проект', free, calculateProjectTotals({ lines: free, agreedPrice: 0.05 }));
  assert.deepEqual(plan.products.map(product => product.final_price), [0.03, 0.02]);
});

test('project assembly preserves quantities, unit resources, labor and service modes without multiplying batches twice', () => {
  const { lines } = fixture();
  const totals = calculateProjectTotals({ lines, discountAmount: 25 });
  const plan = createProjectCatalogPlan('assembly', 'Контроллер', lines, totals);
  const parts = plan.assembly.assembly_parts!;
  assert.equal(plan.assembly.name, 'Контроллер');
  assert.equal(plan.assembly.quantity, 1);
  assert.equal(plan.assembly.stock_quantity, 0);
  assert.equal(parts.reduce((sum, part) => sum + part.weight_g * part.quantity, 0), 250);
  assert.equal(parts.reduce((sum, part) => sum + part.hours * part.quantity, 0), 5);
  for (const [index, part] of parts.entries()) {
    assert.equal(part.quantity, lines[index].quantity);
    const normalized = part as typeof part & { labor_minutes: number; is_labor_per_unit: boolean; custom_cost_items: { amount: number }[] };
    assert.equal(normalized.labor_minutes, 10);
    assert.equal(normalized.is_labor_per_unit, false);
    assert.equal(normalized.custom_cost_items[0].amount, 9 / part.quantity);
    assert.equal(normalized.custom_cost_items[1].amount, 5);
  }
  const assembled = calculateAssemblyTotals(parts, [], 0, 600, false, []);
  assert.equal(assembled.grandBaseCost, totals.totalBaseCost);
  assert.equal(assembled.grandFinalPrice, totals.totalFinalPrice);
});

test('retry resumes partial collection creation without duplicating collection or products', async () => {
  const { lines, totals } = fixture();
  const plan = createProjectCatalogPlan('collection', 'Контроллер', lines, totals);
  const progress: ProjectCatalogProgress = { products: [] };
  let collections = 0, attempts = 0;
  const saved: typeof plan.products = [];
  const writer = {
    addCollection: async (collection: { name: string }) => ({ ...collection, id: `collection-${++collections}` }),
    addProduct: async (product: typeof plan.products[number]) => {
      attempts++;
      if (attempts === 2) throw new Error('Unavailable');
      saved.push(product);
      return { ...product, id: `product-${saved.length}` };
    },
  };
  await assert.rejects(saveProjectCatalogPlan(plan, writer, progress), /Unavailable/);
  assert.equal(progress.products.length, 1);
  await saveProjectCatalogPlan(plan, writer, progress);
  assert.equal(collections, 1);
  assert.equal(saved.length, 2);
  assert.equal(progress.products.length, 2);
  assert.ok(saved.every(product => product.collection_id === 'collection-1' && product.collection_name === 'Контроллер'));
});

test('assembly save creates only one catalog entry and a single project product inherits the project name', async () => {
  const { lines, totals } = fixture();
  const plan = createProjectCatalogPlan('assembly', 'Проект', lines, totals);
  let writes = 0;
  const progress: ProjectCatalogProgress = { products: [] };
  const writer = { addProduct: async (product: typeof plan.assembly) => ({ ...product, id: String(++writes) }),
    addCollection: async () => { throw new Error('Unexpected collection'); } };
  await saveProjectCatalogPlan(plan, writer, progress);
  await saveProjectCatalogPlan(plan, writer, progress);
  assert.equal(writes, 1);
  assert.equal(progress.products[0].type, 'assembly');
  assert.equal(createProjectCatalogPlan('products', 'Корпус', [lines[0]], calculateProjectTotals({ lines: [lines[0]] })).products[0].name, 'Корпус');
});

test('project catalog preparation rejects missing snapshots and invalid batch quantities', () => {
  const { lines, totals } = fixture();
  assert.throws(() => createProjectCatalogPlan('products', '', lines, totals));
  assert.throws(() => createProjectCatalogPlan('products', 'Проект', [{ ...lines[0], quantity: 0 }], totals));
  assert.throws(() => createProjectCatalogPlan('products', 'Проект', [{ ...lines[0], inputs: undefined }], totals));
  assert.throws(() => createProjectCatalogPlan('products', 'Проект', lines, { ...totals, totalFinalPrice: NaN }));
});

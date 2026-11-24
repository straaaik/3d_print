import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReceiptPaperTicket, ReceiptStack } from '../src/widgets/Calculator/ReceiptStack';
import { ComparisonStage, toggleComparisonReceipt } from '../src/widgets/Calculator/ComparisonStage';
import { ProjectSummaryReceipt } from '../src/widgets/Calculator/ProjectSummaryReceipt';
import { addDraftItem, createCalculationDraft, draftItemInputs, emptyCalculatorForm, resetCalculationDraft, setDraftComparison, updateDraftForm } from '../src/shared/lib/calculationDraft';
import { calculatePrintCost, calculateProjectTotals } from '../src/shared/lib/formulas';
import { CalculationReceipt } from '../src/shared/ui/CalculationReceipt';
import { samplePaperPoint } from '../src/shared/ui/PaperTurn/geometry';
import { ReceiptAgreedPrice } from '../src/shared/ui/ReceiptAgreedPrice';

test('receipt price controls preserve an explicit free price and expose separate project and item actions', () => {
  const item = renderToStaticMarkup(<ReceiptAgreedPrice scope="item" agreedPrice={0} calculatedPrice={1200}
    onChange={() => {}} />);
  const project = renderToStaticMarkup(<ReceiptAgreedPrice scope="project" agreedPrice={null} calculatedPrice={2400}
    onChange={() => {}} disabled />);
  assert.match(item, /aria-label="Изменить согласованную цену расчёта"/);
  assert.match(item, /По расчёту:/);
  assert.match(item, /aria-expanded="false"/);
  assert.match(project, /aria-label="Согласовать цену проекта"/);
  assert.match(project, /disabled=""/);
  assert.doesNotMatch(project, /Изменить согласованную цену проекта/);
});

test('a production receipt exposes the agreed-price editor only when changes are supported', () => {
  const item = { id: 'editable', name: 'Корпус' };
  const inputs = { weightG: 0, hours: 0, minutes: 0, laborMinutes: 0, quantity: 1,
    filament: null, printer: null, settings: null };
  const line = { ...item, quantity: 1, result: calculatePrintCost(inputs), inputs };
  const editable = renderToStaticMarkup(<ReceiptPaperTicket item={item} line={line} onAgreedPriceChange={() => {}} />);
  const comparison = renderToStaticMarkup(<ReceiptPaperTicket item={item} line={line} />);
  const project = renderToStaticMarkup(<ProjectSummaryReceipt projectName="Проект" lines={[line]}
    totals={calculateProjectTotals({ lines: [line] })} onAddItem={() => {}} onAgreedPriceChange={() => {}} />);
  assert.match(editable, /aria-label="Согласовать цену расчёта"/);
  assert.match(project, /aria-label="Согласовать цену проекта"/);
  assert.doesNotMatch(comparison, /Согласовать цену|Применить цену/);
});

type Lines = { id: string; name: string; quantity: number; result: ReturnType<typeof calculatePrintCost> }[];
function renderWorkspace(draft: ReturnType<typeof createCalculationDraft>, lines: Lines, totals: ReturnType<typeof calculateProjectTotals>) {
  const noop = () => {};
  return [
    renderToStaticMarkup(<ProjectSummaryReceipt projectName={draft.project.name} lines={lines} totals={totals} onAddItem={noop}
      activeItemId={draft.activeItemId} onSelectItem={noop} onNameChange={noop} onAgreedPriceChange={noop} />),
    renderToStaticMarkup(<ReceiptStack draft={draft} lines={lines} onUpdate={noop}
      renderActive={() => <article>активный расчёт</article>} />),
    renderToStaticMarkup(<ComparisonStage draft={draft} lines={lines} onUpdate={noop} />),
  ].join('');
}

test('receipt book renders every numbered spine and no comparison controls', () => {
  let serial = 0;
  const id = () => `item-${++serial}`;
  let draft = createCalculationDraft('alice', emptyCalculatorForm(), id);
  for (let index = 1; index < 10; index++) draft = addDraftItem(draft, id);
  draft = setDraftComparison(draft, draft.items.slice(0, 2).map(item => item.id));
  const result = calculatePrintCost({ weightG: 0, hours: 0, minutes: 0, laborMinutes: 0,
    quantity: 1, filament: null, printer: null, settings: null });
  const lines = draft.items.map(item => ({ id: item.id, name: item.name, quantity: 1, result }));
  const html = renderToStaticMarkup(<ReceiptStack draft={draft} lines={lines} onUpdate={() => {}}
    hideToolbar renderActive={({ item }) => <article>{item?.name}</article>} />);
  assert.equal((html.match(/aria-label="Открыть расчёт/g) ?? []).length, 10);
  assert.equal((html.match(/aria-current="true"/g) ?? []).length, 1);
  assert.match(html, /Корешки расчётов/);
  assert.doesNotMatch(html, /Сравнить расчёт|role="checkbox"/);
  assert.equal((html.match(/data-receipt-sheet=/g) ?? []).length, 10);
  assert.equal((html.match(/rotate\(90deg\)/g) ?? []).length, 10, 'Every narrow spine carries its own vertical title');
  assert.equal((html.match(/color-mix\(in srgb/g) ?? []).length, 1, 'Only the selected receipt spine is darker');
});

test('a single receipt has no spine rail or paper backings', () => {
  const draft = createCalculationDraft('alice', emptyCalculatorForm(), () => 'single');
  const html = renderToStaticMarkup(<ReceiptStack draft={draft} lines={[]} onUpdate={() => {}}
    hideToolbar renderActive={() => <article>Чек</article>} />);
  assert.doesNotMatch(html, /Корешки расчётов|data-receipt-backing/);
  assert.equal((html.match(/data-receipt-sheet=/g) ?? []).length, 1);
});

test('external project navigation keeps all receipt leaves without rendering tabs or reserving their width', () => {
  let serial = 0;
  let draft = createCalculationDraft('alice', emptyCalculatorForm(), () => `external-${++serial}`);
  draft = addDraftItem(draft, () => `external-${++serial}`);
  const html = renderToStaticMarkup(<ReceiptStack draft={draft} lines={[]} onUpdate={() => {}}
    hideToolbar showTabs={false} renderActive={({ item }) => <article>{item?.name}</article>} />);
  assert.equal((html.match(/data-receipt-sheet=/g) ?? []).length, 2);
  assert.doesNotMatch(html, /Корешки расчётов|data-receipt-tab=|aria-label="Открыть расчёт/);
  assert.match(html, /--receipt-tab-width:0px/);
  assert.match(html, new RegExp(`data-active-receipt="${draft.activeItemId}"`));
});

test('the dark project receipt exposes the current calculation and preserves zero project prices separately from line prices', () => {
  const inputs = { weightG: 120, hours: 2, minutes: 30, laborMinutes: 0, quantity: 3,
    filament: null, printer: null, settings: null, agreedPrice: 900 };
  const result = calculatePrintCost(inputs);
  const lines = [{ id: 'one', name: 'Корпус', quantity: 3, inputs, result },
    { id: 'two', name: 'Крышка', quantity: 3, inputs, result }];
  const html = renderToStaticMarkup(<ProjectSummaryReceipt projectName="Корпуса"
    lines={lines} totals={calculateProjectTotals({ lines, agreedPrice: 0 })} activeItemId="two"
    onSelectItem={() => {}} onAddItem={() => {}} onCreate={() => {}} />);
  assert.equal((html.match(/aria-label="Открыть расчёт /g) ?? []).length, 2);
  assert.equal((html.match(/aria-current="true"/g) ?? []).length, 1);
  assert.match(html, /aria-current="true" aria-controls="receipt-sheet-two"/);
  assert.match(html, /KUMO CRM · PRODUCTION/);
  assert.match(html, /Себестоимость|себестоимость/);
  assert.match(html, /Наценка и прибыль/);
  assert.match(html, /Итого к оплате/);
  assert.match(html, /Согласованная цена/);
  const text = html.replace(/<[^>]+>/g, '');
  assert.match(text, /Согласованная цена0,00/);
  assert.match(text, /Итого к оплате0,00/);
  assert.match(html, /за весь проект/);
  assert.match(html, /240 г/);
  assert.match(html, /5\.00 ч/);
  assert.doesNotMatch(html, /720 г|15\.00 ч/);
  assert.match(html, /aria-label="Добавить деталь"/);
  assert.match(html, /aria-label="Новая коллекция"/);
  assert.match(html, /aria-label="Новая сборка"/);
  assert.doesNotMatch(html, /Открыть смету|открыть смету|В товары|aria-haspopup="dialog"/);
});

test('each receipt owns its matching paper tab in the same leaf', () => {
  let serial = 0;
  let draft = createCalculationDraft('alice', emptyCalculatorForm(), () => `leaf-${++serial}`);
  draft = addDraftItem(draft, () => `leaf-${++serial}`);
  const html = renderToStaticMarkup(<ReceiptStack draft={draft} lines={[]} onUpdate={() => {}}
    hideToolbar renderActive={({ item }) => <article>{item?.name}</article>} />);
  for (const item of draft.items) {
    const start = html.indexOf(`data-receipt-leaf="${item.id}"`);
    assert.ok(start >= 0, 'A tab must be part of its own leaf, not a separate navigation rail');
    const next = html.indexOf('data-receipt-leaf=', start + 1);
    const leaf = html.slice(start, next < 0 ? undefined : next);
    assert.match(leaf, new RegExp(`data-receipt-sheet="${item.id}"`));
    assert.match(leaf, new RegExp(`data-receipt-tab="${item.id}"`));
    assert.match(leaf, /data-receipt-paper-extension/, 'Every leaf continues under the shared action footer');
  }
});

test('project receipt exposes actions for each calculation and protects the last calculation', () => {
  const result = calculatePrintCost({ weightG: 0, hours: 0, minutes: 0, laborMinutes: 0,
    quantity: 1, filament: null, printer: null, settings: null });
  const lines = [{ id: 'body', name: 'Корпус', quantity: 1, result },
    { id: 'lid', name: 'Крышка', quantity: 1, result }];
  const render = (items: typeof lines) => renderToStaticMarkup(<ProjectSummaryReceipt projectName="Проект"
    lines={items} totals={calculateProjectTotals({ lines: items })} onAddItem={() => {}}
    onCopyItem={() => {}} onDeleteItem={() => {}} />);
  const single = render(lines.slice(0, 1));
  const multiple = render(lines);
  assert.match(multiple, /aria-label="Добавить расчёт в проект"/);
  assert.match(multiple, /aria-label="Копировать расчёт 1: Корпус"/);
  assert.match(multiple, /aria-label="Копировать расчёт 2: Крышка"/);
  const deleteButtons = (html: string) => (html.match(/<button\b[^>]*>/g) ?? [])
    .filter(button => button.includes('aria-label="Удалить расчёт'));
  assert.equal(deleteButtons(multiple).length, 2);
  assert.ok(deleteButtons(multiple).every(button => !button.includes('disabled=""')));
  assert.match(deleteButtons(single)[0], /disabled=""/);
});

test('the receipt book extends all paper backings under a single shared action footer', () => {
  let serial = 0;
  const id = () => `full-leaf-${++serial}`;
  let draft = createCalculationDraft('alice', emptyCalculatorForm(), id);
  for (let index = 1; index < 8; index++) draft = addDraftItem(draft, id);
  const html = renderToStaticMarkup(<ReceiptStack draft={draft} lines={[]} onUpdate={() => {}} hideToolbar
    renderActive={({ item }) => <article>{item?.name}</article>} actions={<button>Оформить заказ</button>} />);
  assert.equal((html.match(/data-receipt-paper-extension/g) ?? []).length, 8);
  assert.equal((html.match(/data-receipt-footer/g) ?? []).length, 1);
  assert.equal((html.match(/Оформить заказ/g) ?? []).length, 1, 'Actions remain usable once, outside the moving leaves');
});

test('paper notches cut the sheet contour instead of painting black circles over tabs', () => {
  const result = calculatePrintCost({ weightG: 0, hours: 0, minutes: 0, laborMinutes: 0,
    quantity: 1, filament: null, printer: null, settings: null });
  const html = renderToStaticMarkup(<ReceiptPaperTicket item={{ id: 'paper', name: 'Деталь' }}
    line={{ id: 'paper', name: 'Деталь', quantity: 1, result }} />);
  assert.match(html, /data-paper-surface/);
  assert.match(html, /clip-path/);
  assert.match(html, /data-paper-perforation/);
  assert.doesNotMatch(html, /rounded-full bg-\[#0a0a0a\]/);
});

test('a turning paper stays anchored, bends in depth, and finishes with its reverse side visible', () => {
  const width = 360;
  assert.deepEqual(samplePaperPoint(0, 0.5, width, 0), { x: 0, z: 0 });
  assert.equal(samplePaperPoint(width, 0.5, width, 0).x, width);
  const reverse = samplePaperPoint(width, 0.5, width, 1);
  assert.ok(Math.abs(reverse.x + width) < 0.001);
  assert.ok(Math.abs(reverse.z) < 0.001);
  const middle = samplePaperPoint(width / 2, 0.5, width, 0.5);
  const edge = samplePaperPoint(width, 0.5, width, 0.5);
  assert.ok(middle.z > 100 && edge.z > 250, 'Paper lifts off the desk instead of rotating as a flat rectangle');
  assert.ok(middle.x > edge.x + 25, 'The middle and edge have different tangents: the paper is actually curved');
  let length = 0;
  let previous = samplePaperPoint(0, 0.5, width, 0.5);
  for (let step = 1; step <= 100; step++) {
    const point = samplePaperPoint(width * step / 100, 0.5, width, 0.5);
    length += Math.hypot(point.x - previous.x, point.z - previous.z);
    previous = point;
  }
  assert.ok(Math.abs(length - width) < 0.02, 'Bending must preserve the paper length');
});

test('comparison presents two original paper receipts and explains different quantities using unit prices', () => {
  let serial = 0;
  let draft = createCalculationDraft('alice', emptyCalculatorForm(), () => `compare-${++serial}`);
  draft = updateDraftForm(draft, draft.activeItemId, { quantity: '2', agreedPrice: '200' });
  draft = addDraftItem(draft, () => `compare-${++serial}`);
  draft = updateDraftForm(draft, draft.activeItemId, { quantity: '1', agreedPrice: '150' });
  draft = setDraftComparison(draft, draft.items.map(item => item.id));
  const lines = draft.items.map(item => ({ id: item.id, name: item.name,
    quantity: Number(item.form.quantity), inputs: draftItemInputs(item.form, [], [], null),
    result: calculatePrintCost(draftItemInputs(item.form, [], [], null)) }));
  const html = renderToStaticMarkup(<ComparisonStage draft={draft} lines={lines} onUpdate={() => {}} />);
  assert.equal((html.match(/data-receipt-paper/g) ?? []).length, 2, 'Both estimates keep the original receipt design');
  assert.match(html, /Краткое сравнение/);
  assert.match(html, /Тираж различается/);
  assert.match(html, /за штуку/);
  assert.match(html, /50,00/);
  assert.doesNotMatch(html, /<table|cockpit-form-modal/);
});

test('comparison waits for a second receipt and offers every project item as a selectable paper', () => {
  let serial = 0;
  let draft = createCalculationDraft('alice', emptyCalculatorForm(), () => `choice-${++serial}`);
  draft = addDraftItem(draft, () => `choice-${++serial}`);
  draft = addDraftItem(draft, () => `choice-${++serial}`);
  draft = setDraftComparison(draft, [draft.items[0].id]);
  const html = renderToStaticMarkup(<ComparisonStage draft={draft} lines={[]} onUpdate={() => {}} />);
  assert.equal((html.match(/aria-pressed=/g) ?? []).length, 3);
  assert.match(html, /Выберите второй чек/);
  assert.doesNotMatch(html, /data-receipt-paper/);
});

test('comparison selection replaces only the right receipt and never changes the active form', () => {
  let serial = 0;
  let draft = createCalculationDraft('alice', emptyCalculatorForm(), () => `select-${++serial}`);
  draft = addDraftItem(draft, () => `select-${++serial}`);
  draft = addDraftItem(draft, () => `select-${++serial}`);
  const originalItems = draft.items;
  const active = draft.activeItemId;
  const [first, second, third] = draft.items;
  draft = toggleComparisonReceipt(draft, first.id);
  draft = toggleComparisonReceipt(draft, second.id);
  draft = toggleComparisonReceipt(draft, third.id);
  assert.deepEqual(draft.compareItemIds, [first.id, third.id]);
  assert.equal(draft.activeItemId, active);
  assert.equal(draft.items, originalItems);
  assert.equal(toggleComparisonReceipt(draft, 'missing'), draft);
  draft = toggleComparisonReceipt(draft, first.id);
  assert.deepEqual(draft.compareItemIds, [third.id]);
});

test('calculator ticket preserves minimum price and agreed adjustment through shared receipt', () => {
  const inputs = { weightG: 100, hours: 0, minutes: 0, laborMinutes: 0, quantity: 1,
    markupPercent: 0, defectPercent: 0,
    filament: { id: 'material', name: 'PLA', weight_g: 1000, price: 1000 }, printer: null,
    settings: { min_order_price: 200, currency: '₽', electricity_rate: 0, default_printer_id: null,
      labor_rate_per_hour: 0, labor_time_minutes: 0, default_markup_percent: 0, default_defect_percent: 0 }, agreedPrice: 500 };
  const result = calculatePrintCost(inputs);
  const item = { id: 'item', name: 'Деталь' };
  const line = { id: item.id, name: item.name, quantity: 1, result, inputs };
  const render = (price: number) => renderToStaticMarkup(<ReceiptPaperTicket item={item}
    line={{ ...line, result: calculatePrintCost({ ...inputs, agreedPrice: price }) }} />);
  const html = render(500);
  assert.equal(result.computedFinalPrice, 200);
  assert.match(html, /Минимальная цена/);
  assert.match(html, /Корректировка цены/);
  assert.match(html, /Согласованная цена/);
  assert.doesNotMatch(html, /Доплата за минимум/);
  assert.match(render(0), /Цена ниже себестоимости/);
  assert.doesNotMatch(render(0), /\+[−-]/, 'A loss must have one negative sign, not a positive prefix followed by minus');
});

test('comparison and aggregate receipt reflect edits and an explicit zero agreed price', () => {
  let serial = 0;
  let draft = createCalculationDraft('alice', emptyCalculatorForm(), () => `live-${++serial}`);
  draft = updateDraftForm(draft, draft.activeItemId, { customCosts: [
    { id: 'cost', name: 'Упаковка', isEnabled: true, mode: 'cost_no_markup', amount: 123.45, isPerUnit: true },
  ] });
  draft = addDraftItem(draft, () => `live-${++serial}`);
  draft = setDraftComparison(draft, draft.items.map(item => item.id));
  const render = () => {
    const lines = draft.items.map(item => ({ id: item.id, name: item.name,
      quantity: Number(item.form.quantity), result: calculatePrintCost(draftItemInputs(item.form, [], [], null)) }));
    const totals = calculateProjectTotals({ lines, agreedPrice: draft.project.agreed_price });
    return {
      controls: renderWorkspace(draft, lines, totals),
      receipt: renderToStaticMarkup(<CalculationReceipt kind="project" lines={lines} result={totals} />), totals,
    };
  };
  const before = render();
  draft = updateDraftForm(draft, draft.items[0].id, { quantity: '2' });
  draft.project.agreed_price = 0;
  const after = render();
  assert.notEqual(before.controls, after.controls);
  assert.equal(after.totals.totalBaseCost, 246.9);
  assert.equal(after.totals.totalFinalPrice, 0);
  assert.match(after.controls, /Цена ниже себестоимости/);
  assert.match(after.receipt, /Корректировка цены/);
  assert.match(after.receipt, /Цена ниже себестоимости/);
});

test('resetting calculator resets all details, project name, parameters, and comparison back to a single fresh calculation', () => {
  let serial = 0;
  let draft = createCalculationDraft('alice', emptyCalculatorForm(), () => `item-${++serial}`);
  draft.project.name = 'Кастомный сложный проект';
  draft.project.agreed_price = 5000;
  draft = addDraftItem(draft, () => `item-${++serial}`);
  draft = addDraftItem(draft, () => `item-${++serial}`);
  draft = setDraftComparison(draft, [draft.items[0].id, draft.items[1].id]);
  assert.equal(draft.items.length, 3);
  assert.equal(draft.compareItemIds.length, 2);
  assert.equal(draft.project.name, 'Кастомный сложный проект');

  // Perform full reset
  const resetDraft = resetCalculationDraft(draft.user_id, () => `fresh-${++serial}`);
  assert.equal(resetDraft.items.length, 1, 'Only 1 fresh detail remains after reset');
  assert.equal(resetDraft.items[0].name, 'Расчёт 1');
  assert.equal(resetDraft.compareItemIds.length, 0, 'Comparison is cleared');
  assert.equal(resetDraft.project.name, 'Новый проект');
  assert.equal(resetDraft.project.agreed_price, null);
  assert.equal(resetDraft.project.discount_amount, 0);
  assert.equal(resetDraft.project.urgency_amount, 0);
  const reset = resetDraft.items[0].form;
  for (const key of ['weight', 'days', 'hours', 'minutes', 'laborMinutes', 'laborRate', 'markup', 'defect', 'discountValue', 'urgencyValue'] as const) {
    assert.equal(reset[key], '0', `${key} must be explicitly cleared`);
  }
  assert.equal(reset.quantity, '1');
  assert.deepEqual(reset.customCosts, []);
  const inputs = draftItemInputs(reset, [], [], { labor_time_minutes: 15, default_markup_percent: 100, default_defect_percent: 5 } as never);
  assert.equal(inputs.laborMinutes, 0);
  assert.equal(inputs.markupPercent, 0);
  assert.equal(inputs.defectPercent, 0);
});

test('project summary uses every batch and the adjusted project price, including an explicit zero', () => {
  const result = calculatePrintCost({ weightG: 0, hours: 0, minutes: 0, laborMinutes: 0,
    quantity: 2, filament: null, printer: null, settings: null, agreedPrice: 300 });
  const lines = [
    { id: 'a', name: 'Корпус', quantity: 2, result },
    { id: 'b', name: 'Крышка', quantity: 3, result },
  ];
  const totals = calculateProjectTotals({ lines, discountAmount: 100 });
  const summary = renderToStaticMarkup(<ProjectSummaryReceipt projectName="Проект" lines={lines} totals={totals} onAddItem={() => {}} />);
  assert.match(summary, /Позиций: 2 · 5 шт/);
  assert.match(summary, /500,00/);
  assert.match(summary, /aria-label="Добавить деталь"/);
  const zero = renderToStaticMarkup(<ProjectSummaryReceipt projectName="Проект" lines={lines}
    totals={calculateProjectTotals({ lines, agreedPrice: 0 })} onAddItem={() => {}} />);
  assert.match(zero.replace(/<[^>]+>/g, ''), /Итого к оплате0,00/);
});

test('project paper keeps every position and global adjustments on one original paper surface', () => {
  const inputs = { weightG: 50, hours: 1, minutes: 0, laborMinutes: 0, quantity: 2,
    filament: null, printer: null, settings: null, agreedPrice: 100 };
  const lines = [
    { name: 'Корпус', quantity: 2, inputs, result: calculatePrintCost(inputs) },
    { name: 'Крышка', quantity: 2, inputs, result: calculatePrintCost(inputs) },
  ];
  const html = renderToStaticMarkup(<CalculationReceipt kind="project" presentation="paper"
    lines={lines} result={calculateProjectTotals({ lines, discountAmount: 50, agreedPrice: 120 })} />);
  assert.equal((html.match(/data-paper-surface/g) ?? []).length, 1);
  assert.match(html, /data-paper-perforation/);
  assert.match(html, /PROJECT · ESTIMATE/);
  assert.match(html, /Корпус · 2 шт/);
  assert.match(html, /Крышка · 2 шт/);
  assert.match(html, /Общий вес: 100 г/);
  assert.match(html, /Время печати: 2 ч/);
  assert.match(html, /Скидка/);
  assert.match(html, /Корректировка цены/);
  assert.match(html, /120,00/);
  assert.doesNotMatch(html, /rounded-xl border/);
});

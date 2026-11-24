import { expect, test, type Page } from '@playwright/test';

async function ready(page: Page) {
  await expect(page.locator('[data-transition-phase]')).toHaveAttribute('data-transition-phase', 'idle');
  await expect(page.getByTestId('page-loading-overlay')).toHaveCount(0);
}

test('чековая книжка сохраняет детали, переключается только по нажатию и полностью сбрасывается', async ({ page, isMobile }) => {
  await page.goto('/calculator');
  await ready(page);
  const name = page.getByRole('textbox', { name: 'Название активного расчёта', exact: true });
  const weight = page.getByLabel('Вес детали, г', { exact: true });
  const book = page.locator('[data-active-receipt]');
  const actions = page.locator('[data-receipt-actions]');
  await expect(page.getByRole('textbox', { name: 'Название проекта', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button').filter({ hasText: /Новый проект|Сохранить проект|Загрузить проект/ })).toHaveCount(0);
  await expect(page.getByRole('button').filter({ hasText: 'Сравнить' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Корешки расчётов' })).toHaveCount(0);
  await name.fill('Корпус');
  await weight.fill('120');
  await page.getByLabel('Ставка труда', { exact: true }).fill('600');
  await page.getByRole('button').filter({ hasText: 'Упаковка' }).click();
  await page.getByRole('button').filter({ hasText: 'Добавить деталь' }).click();
  await name.fill('Крышка');
  await weight.fill('20');
  await page.reload();
  await ready(page);
  await expect(name).toHaveValue('Крышка');
  const active = await book.getAttribute('data-active-receipt');
  const first = page.getByRole('button', { name: 'Открыть расчёт 1: Корпус', exact: true });
  await first.scrollIntoViewIfNeeded();
  const before = await actions.boundingBox();
  if (!isMobile) {
    await first.hover();
    await expect(book).toHaveAttribute('data-preview-receipt', active!);
    await expect(book).toHaveAttribute('data-active-receipt', active!);
    await expect(book).toHaveAttribute('data-presented-receipt', active!);
    await expect(page.locator('[data-paper-turn-host]')).toHaveAttribute('data-paper-turn-state', 'idle');
    await expect(weight).toHaveValue('20');
    const after = await actions.boundingBox();
    expect(after!.height).toBe(before!.height);
    expect(Math.abs(after!.y - before!.y)).toBeLessThan(0.1);
  }
  await first.focus();
  await expect(book).toHaveAttribute('data-presented-receipt', active!);
  await expect(book).toHaveAttribute('data-active-receipt', active!);
  await expect(page.locator('[data-paper-turn-host]')).toHaveAttribute('data-paper-turn-state', 'idle');
  await first.click();
  await expect(weight).toHaveValue('120');
  await expect(name).toHaveValue('Корпус');
  if (!isMobile) {
    const selected = await actions.boundingBox();
    expect(selected!.height).toBe(before!.height);
    expect(Math.abs(selected!.y - before!.y)).toBeLessThan(0.1);
  }
  const sizes = await page.locator('[data-receipt-sheet]').evaluateAll(sheets => sheets.map(sheet => ({
    width: (sheet as HTMLElement).offsetWidth, height: (sheet as HTMLElement).offsetHeight,
  })));
  expect(sizes[0]).toEqual(sizes[1]);
  const attached = await page.locator('[data-receipt-leaf]').evaluateAll(leaves => leaves.every(leaf => {
    const sheet = leaf.querySelector<HTMLElement>('[data-receipt-sheet]');
    const tab = leaf.querySelector<HTMLElement>('[data-receipt-tab]');
    const paper = sheet?.querySelector<HTMLElement>('[data-paper-surface]');
    return !!sheet && !!tab && !!paper && sheet.dataset.receiptSheet === tab.dataset.receiptTab &&
      Math.abs(tab.getBoundingClientRect().left - sheet.getBoundingClientRect().right + 1) < 0.1 &&
      getComputedStyle(paper).clipPath.startsWith('polygon(');
  }));
  expect(attached).toBe(true);
  await expect(actions.getByRole('button')).toHaveCount(4);
  await page.getByRole('button').filter({ hasText: 'Сбросить' }).click();
  await expect(name).toHaveValue('Расчёт 1');
  await expect(weight).toHaveValue('0');
  await expect(page.getByLabel('Минуты ручного труда', { exact: true })).toHaveValue('0');
  await expect(page.getByText('Мощность 0W + сопло', { exact: true })).toBeVisible();
  await expect(page.getByText('0 ₽ / час', { exact: true })).toBeVisible();
  await expect(page.locator('[data-receipt-sheet]')).toHaveCount(1);
  await expect(page.locator('[data-receipt-backing]')).toHaveCount(0);
  await expect(page.locator('[data-paper-turn-host] canvas')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Корешки расчётов' })).toHaveCount(0);
  await page.reload();
  await ready(page);
  await expect(weight).toHaveValue('0');
  await expect(page.locator('[data-receipt-sheet]')).toHaveCount(1);
});

test('сравнение показывает два бумажных чека без рамки и возвращает фокус в калькулятор', async ({ page, isMobile }) => {
  await page.goto('/calculator');
  await ready(page);
  const name = page.getByRole('textbox', { name: 'Название активного расчёта', exact: true });
  await name.fill('Корпус');
  await page.getByLabel('Вес детали, г', { exact: true }).fill('120');
  await page.getByRole('button').filter({ hasText: 'Добавить деталь' }).click();
  await name.fill('Крышка');
  await page.getByLabel('Вес детали, г', { exact: true }).fill('20');
  await page.getByRole('button').filter({ hasText: 'Добавить деталь' }).click();
  await name.fill('Вставка');
  const book = page.locator('[data-active-receipt]');
  const active = await book.getAttribute('data-active-receipt');
  const compare = page.getByRole('button').filter({ hasText: 'Сравнить' });
  await compare.click();
  const dialog = page.getByRole('dialog', { name: 'Сравнение расчётов', exact: true });
  await expect(dialog).toHaveAttribute('data-frameless-modal', 'true');
  await dialog.getByRole('button', { name: 'Сравнить чек 1: Корпус', exact: true }).click();
  await expect(dialog).toContainText('Выберите второй чек');
  await dialog.getByRole('button', { name: 'Сравнить чек 2: Крышка', exact: true }).click();
  await expect(dialog.locator('[data-receipt-paper]')).toHaveCount(2);
  await expect(dialog.getByRole('region', { name: 'Краткое сравнение', exact: true })).toBeVisible();
  if (!isMobile) {
    const left = await dialog.locator('[data-comparison-side="left"]').boundingBox();
    const summary = await dialog.getByRole('region', { name: 'Краткое сравнение', exact: true }).boundingBox();
    const right = await dialog.locator('[data-comparison-side="right"]').boundingBox();
    expect(left!.x + left!.width).toBeLessThan(summary!.x);
    expect(summary!.x + summary!.width).toBeLessThan(right!.x);
  }
  await dialog.getByRole('button', { name: 'Сравнить чек 3: Вставка', exact: true }).click();
  await expect(dialog.locator('[data-comparison-side="left"]')).toContainText('Корпус');
  await expect(dialog.locator('[data-comparison-side="right"]')).toContainText('Вставка');
  await expect(book).toHaveAttribute('data-active-receipt', active!);
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(compare).toBeFocused();
  await expect(name).toHaveValue('Вставка');
  await compare.click();
  await page.mouse.click(2, 2);
  await expect(dialog).toHaveCount(0);
});

test('новая катушка с закупкой завершает все операции и появляется в складе', async ({ page }) => {
  await page.goto('/filaments');
  await ready(page);
  await page.getByRole('button').filter({ hasText: 'Новый филамент' }).click();
  const dialog = page.getByRole('dialog', { name: 'Новый филамент', exact: true });
  await dialog.getByLabel('Наименование катушки / цвета').fill('PLA smoke');
  await dialog.getByLabel('Вес катушки, г', { exact: true }).fill('500');
  await dialog.getByLabel('Стоимость, ₽', { exact: true }).fill('750');
  await dialog.getByRole('button').filter({ hasText: 'Создать филамент' }).click();
  await expect(dialog).toHaveCount(0);
  const details = page.getByRole('region', { name: 'Детали материала', exact: true });
  await expect(details).toContainText('PLA smoke');
  await expect(details).toContainText('500 г');
  await expect(details).toContainText('1,50 ₽/г');
  await page.reload();
  await ready(page);
  await expect(details).toContainText('PLA smoke');
  await expect(details).toContainText('500 г');
});

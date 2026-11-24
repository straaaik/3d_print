/* eslint-disable @typescript-eslint/no-require-imports -- Standalone CommonJS audit tool, not application code. */
const { chromium } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, storageState: {
    cookies: [{ name: '3d_dev_session', value: 'true', domain: 'localhost', path: '/', expires: -1, httpOnly: true, secure: false, sameSite: 'Lax' }],
    origins: [{ origin: 'http://localhost:3000', localStorage: [{ name: '3d_dev_session', value: 'true' }] }],
  } });
  const page = await context.newPage();
  const output = {};
  await page.goto('http://localhost:3000/filaments');
  await page.getByRole('button', { name: '[ Новый филамент ]', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Производитель', exact: true }).click();
  await page.getByRole('listbox').waitFor();
  output.escape = { dialogBefore: await page.getByRole('dialog').count(), dropdownBefore: await page.getByRole('listbox').count() };
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  output.escape.dialogAfter = await page.getByRole('dialog').count();
  await page.goto('http://localhost:3000/workshop');
  const edit = page.getByRole('button', { name: 'Редактировать', exact: false });
  await edit.waitFor();
  output.workshop = await edit.evaluate(element => {
    const rect = element.getBoundingClientRect();
    const clip = element.closest('section').getBoundingClientRect();
    return { buttonLeft: rect.left, buttonRight: rect.right, buttonWidth: rect.width, clippingRight: clip.right, viewport: innerWidth };
  });
  await page.goto('http://localhost:3000/');
  await page.getByRole('link', { name: 'Калькулятор', exact: true }).waitFor();
  output.hub = { mainLandmarks: await page.getByRole('main').count(), visibleLinkText: await page.getByRole('link', { name: 'Калькулятор', exact: true }).innerText() };
  fs.writeFileSync(path.join(__dirname, 'interaction-audit.json'), JSON.stringify(output, null, 2));
  await context.close();
  await browser.close();
  console.log(JSON.stringify(output, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; });

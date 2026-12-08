import {expect, test, type Page} from '@playwright/test';
import {drawStroke, lassoStroke, loadPdf, makePdf, openApp, shownAnnotationCount} from './helpers';

const page0 = '[data-page-index="0"]';

async function ready(page: Page) {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
}

async function pageBox(page: Page) {
  const box = await page.locator(page0).boundingBox();
  if (!box) throw new Error('Pagina non visibile');
  return box;
}

test('la gomma parziale taglia il tratto solo dove passa', async ({page}) => {
  await ready(page);
  await drawStroke(page);
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);

  await page.getByRole('button', {name: 'Gomma', exact: true}).first().click();
  const box = await pageBox(page);
  const x = box.x + box.width * 0.3 + 72; // metà del tratto
  const y = box.y + box.height * 0.3;
  await page.mouse.move(x, y - 40);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(x, y - 40 + i * 12);
  await page.mouse.up();

  // il tratto è spezzato in due parti: né cancellato per intero né intatto
  await expect.poll(() => shownAnnotationCount(page)).toBe(2);
});

test('il laser non lascia nulla sul documento', async ({page}) => {
  await ready(page);
  await page.getByRole('button', {name: 'Laser', exact: true}).first().click();
  const box = await pageBox(page);
  const x = box.x + box.width * 0.3;
  const y = box.y + box.height * 0.3;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++) await page.mouse.move(x + i * 8, y + i * 3);
  await page.mouse.up();
  await expect.poll(() => shownAnnotationCount(page)).toBe(0);
  // la scia sparisce da sola e rilascia il canvas
  await expect.poll(() => page.locator(`${page0} canvas`).last().evaluate((c) => (c as HTMLCanvasElement).width), {timeout: 6000}).toBe(0);
});

test('con «rifiuto palmo» un tocco largo non scrive ma la penna sì', async ({page}) => {
  await ready(page);
  const box = await pageBox(page);
  const x = box.x + box.width * 0.3;
  const y = box.y + box.height * 0.3;
  const cdp = await page.context().newCDPSession(page);

  // palmo: tocco con area di contatto grande
  await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y, radiusX: 40, radiusY: 40}]});
  for (let i = 1; i <= 10; i++) {
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [{x: x + i * 8, y: y + i * 3, radiusX: 40, radiusY: 40}]});
  }
  await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
  await page.waitForTimeout(300);
  expect(await shownAnnotationCount(page)).toBe(0);

  // penna
  const pen = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', px: number, py: number) =>
    cdp.send('Input.dispatchMouseEvent', {type, x: px, y: py, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, pointerType: 'pen', clickCount: 1});
  await pen('mousePressed', x, y + 60);
  for (let i = 1; i <= 20; i++) await pen('mouseMoved', x + i * 6, y + 60 + (i % 5) * 8);
  await pen('mouseReleased', x + 120, y + 60);
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
});

test('con il lazo si seleziona un tratto e lo si sposta trascinandolo', async ({page}) => {
  await ready(page);
  await drawStroke(page);
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
  await lassoStroke(page);
  await expect(page.getByRole('button', {name: /Elimina \(1\)/})).toBeVisible();

  const stroke = page.locator(`${page0} svg path`).first();
  const before = await stroke.boundingBox();
  if (!before) throw new Error('Tratto non visibile');
  const sx = before.x + before.width / 2;
  const sy = before.y + before.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + 40, sy + 30, {steps: 5});
  await page.mouse.move(sx + 90, sy + 70, {steps: 5});
  await page.mouse.up();

  await expect.poll(async () => (await stroke.boundingBox())?.x ?? 0).toBeGreaterThan(before.x + 60);
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
  // un solo passo di annullamento riporta il tratto dov'era
  await page.keyboard.press('Control+KeyZ');
  await expect.poll(async () => Math.abs(((await stroke.boundingBox())?.x ?? 0) - before.x)).toBeLessThan(2);
});

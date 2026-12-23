import {expect, test, type CDPSession, type Page} from '@playwright/test';
import {loadPdf, makePdf, openApp, shownAnnotationCount} from './helpers';

const page0 = '[data-page-index="0"]';

async function ready(page: Page) {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  const box = await page.locator(page0).boundingBox();
  if (!box) throw new Error('Pagina non visibile');
  return {x: box.x + box.width * 0.3, y: box.y + box.height * 0.25, cdp: await page.context().newCDPSession(page)};
}

const touch = (cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', x = 0, y = 0, r = 4) =>
  cdp.send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{x, y, radiusX: r, radiusY: r}]});

const pen = (cdp: CDPSession, type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', x: number, y: number) =>
  cdp.send('Input.dispatchMouseEvent', {type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, pointerType: 'pen', clickCount: 1});

async function penStroke(cdp: CDPSession, x: number, y: number) {
  await pen(cdp, 'mousePressed', x, y);
  for (let i = 1; i <= 20; i++) await pen(cdp, 'mouseMoved', x + i * 6, y + (i % 5) * 8);
  await pen(cdp, 'mouseReleased', x + 120, y);
}

async function wrist(cdp: CDPSession, x: number, y: number) {
  await touch(cdp, 'touchStart', x, y);
  for (let i = 1; i <= 8; i++) await touch(cdp, 'touchMove', x + i * 5, y + (i % 3) * 5);
}

test('il polso tocca prima della penna: resta solo il tratto della penna', async ({page}) => {
  const {x, y, cdp} = await ready(page);
  await wrist(cdp, x + 100, y + 150);
  await penStroke(cdp, x, y);
  await touch(cdp, 'touchEnd');
  await page.waitForTimeout(300);
  expect(await shownAnnotationCount(page)).toBe(1);
  const box = await page.locator(`${page0} svg path`).first().boundingBox();
  expect(box!.y).toBeLessThan(y + 60);
});

test('il polso tocca e si alza un attimo prima della prima penna: il suo segno sparisce', async ({page}) => {
  const {x, y, cdp} = await ready(page);
  await wrist(cdp, x + 100, y + 150);
  await touch(cdp, 'touchEnd');
  await penStroke(cdp, x, y);
  await page.waitForTimeout(300);
  expect(await shownAnnotationCount(page)).toBe(1);
});

test('un tocco annullato dal sistema, o che si allarga, non lascia segni', async ({page}) => {
  const {x, y, cdp} = await ready(page);
  await wrist(cdp, x, y);
  await touch(cdp, 'touchCancel');
  await wrist(cdp, x, y + 100);
  await touch(cdp, 'touchMove', x + 50, y + 105, 30);
  await touch(cdp, 'touchEnd');
  await page.waitForTimeout(300);
  expect(await shownAnnotationCount(page)).toBe(0);
});

test('alla riapertura il polso è escluso già prima che la penna tocchi', async ({page}) => {
  const {x, y, cdp} = await ready(page);
  await penStroke(cdp, x, y);
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
  await openAgain(page);
  await wrist(cdp, x, y + 150);
  await touch(cdp, 'touchEnd');
  await page.waitForTimeout(300);
  expect(await shownAnnotationCount(page)).toBe(0);
});

async function openAgain(page: Page) {
  await page.reload();
  await loadPdf(page, await makePdf(1), 'altra.pdf');
}

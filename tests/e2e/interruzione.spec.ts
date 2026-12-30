import {expect, test, type CDPSession, type Page} from '@playwright/test';
import {drawStroke, loadPdf, makePdf, openApp, shownAnnotationCount} from './helpers';

/**
 * Quando il polso apre la barra delle applicazioni di Windows, l'app perde il fuoco a metà di un contatto e può non
 * ricevere mai il «sollevato». Qui il contatto resta appeso di proposito.
 */
const page0 = '[data-page-index="0"]';
type Touch = {x: number; y: number; id: number};

async function ready(page: Page) {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  const b = (await page.locator(page0).boundingBox())!;
  const dock = async (name: string) => {
    const r = (await page.getByRole('button', {name, exact: true}).boundingBox())!;
    return {x: r.x + r.width / 2, y: r.y + r.height / 2};
  };
  return {x: b.x + b.width * 0.3, y: b.y + b.height * 0.25, dock, cdp: await page.context().newCDPSession(page)};
}
const touch = (cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Touch[]) =>
  cdp.send('Input.dispatchTouchEvent', {type, touchPoints: touchPoints.map((t) => ({...t, radiusX: 4, radiusY: 4}))});
const pointer = (cdp: CDPSession, type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', x: number, y: number, pointerType: 'pen' | 'mouse' = 'pen') =>
  cdp.send('Input.dispatchMouseEvent', {type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, pointerType, clickCount: 1});
const interrupt = (page: Page) => page.evaluate(() => { window.dispatchEvent(new Event('blur')); window.dispatchEvent(new Event('focus')); });
const scorri = (page: Page) => page.getByRole('button', {name: 'Scorri', exact: true});

test('col polso rimasto «appeso» il dito riesce ancora a scegliere Scorri', async ({page}) => {
  const {x, y, dock, cdp} = await ready(page);
  const wrist = {x, y: y + 100, id: 1};
  await touch(cdp, 'touchStart', [wrist]);
  await interrupt(page);
  const s = {...(await dock('Scorri')), id: 2};
  await touch(cdp, 'touchStart', [wrist, s]);
  await touch(cdp, 'touchEnd', [s]); // si alza solo il dito, il polso resta
  await expect(scorri(page)).toHaveAttribute('aria-pressed', 'true', {timeout: 3000});
});

for (const kind of ['pen', 'mouse'] as const) {
  test(`tratto interrotto (${kind}): Scorri funziona e poi si riprende a scrivere`, async ({page}) => {
    const {x, y, dock, cdp} = await ready(page);
    await pointer(cdp, 'mousePressed', x, y, kind);
    for (let i = 1; i <= 12; i++) await pointer(cdp, 'mouseMoved', x + i * 6, y + (i % 4) * 9, kind);
    await interrupt(page);
    // il tratto già fatto non va perso
    await expect.poll(() => shownAnnotationCount(page), {timeout: 3000}).toBe(1);
    const s = await dock('Scorri');
    await pointer(cdp, 'mousePressed', s.x, s.y, kind);
    await pointer(cdp, 'mouseReleased', s.x, s.y, kind);
    await expect(scorri(page)).toHaveAttribute('aria-pressed', 'true', {timeout: 3000});
    await page.getByRole('button', {name: 'Scrivi', exact: true}).click();
    await drawStroke(page);
    await expect.poll(() => shownAnnotationCount(page), {timeout: 3000}).toBe(2);
  });
}

test('se la penna sta ancora scrivendo quando si perde il fuoco, il tratto continua intero', async ({page}) => {
  const {x, y, cdp} = await ready(page);
  await pointer(cdp, 'mousePressed', x, y);
  for (let i = 1; i <= 30; i++) {
    if (i === 8) await interrupt(page);
    await pointer(cdp, 'mouseMoved', x + i * 6, y + (i % 4) * 9);
    await page.waitForTimeout(30);
  }
  await pointer(cdp, 'mouseReleased', x + 180, y);
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
  const box = (await page.locator(`${page0} svg path`).first().boundingBox())!;
  expect(box.width).toBeGreaterThan(165);
});

test('un tocco normale su un pulsante fa un solo clic', async ({page}) => {
  const {dock, cdp} = await ready(page);
  const mini = page.getByRole('button', {name: 'Miniature', exact: true});
  const before = await mini.getAttribute('aria-pressed');
  await touch(cdp, 'touchStart', [{...(await dock('Miniature')), id: 1}]);
  await touch(cdp, 'touchEnd', []);
  await page.waitForTimeout(400);
  expect(await mini.getAttribute('aria-pressed')).not.toBe(before);
});

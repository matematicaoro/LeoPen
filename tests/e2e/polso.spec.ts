import {expect, test, type Page} from '@playwright/test';
import {drawStroke, loadPdf, makePdf, openApp, shownAnnotationCount} from './helpers';

const page0 = '[data-page-index="0"]';

async function ready(page: Page) {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
}

/** Invia un evento contextmenu come fa Windows dopo una pressione prolungata, e dice se l'app lo ha bloccato. */
const contextMenuBlocked = (page: Page, selector: string) =>
  page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error('Elemento non trovato: ' + sel);
    const ev = new MouseEvent('contextmenu', {bubbles: true, cancelable: true, button: 2});
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  }, selector);

test('il menu del tasto destro non si apre sulla lavagna né sulla barra', async ({page}) => {
  await ready(page);
  expect(await contextMenuBlocked(page, page0)).toBe(true);
  expect(await contextMenuBlocked(page, `${page0} svg`)).toBe(true);
  expect(await contextMenuBlocked(page, 'header')).toBe(true);
});

test('nei campi di testo il menu resta disponibile (copia e incolla)', async ({page}) => {
  await ready(page);
  await page.keyboard.press('Control+KeyF');
  const search = page.locator('input[type=text], input[type=search], input:not([type])').filter({visible: true}).first();
  await expect(search).toBeVisible();
  const id = await search.evaluate((el) => { el.setAttribute('data-test-campo', '1'); return true; });
  expect(id).toBe(true);
  expect(await contextMenuBlocked(page, '[data-test-campo="1"]')).toBe(false);
});

test('un tocco piccolo subito dopo la penna (polso) non scrive; più tardi sì', async ({page}) => {
  await ready(page);
  const box = await page.locator(page0).boundingBox();
  if (!box) throw new Error('Pagina non visibile');
  const x = box.x + box.width * 0.3;
  const y = box.y + box.height * 0.3;
  const cdp = await page.context().newCDPSession(page);

  const pen = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', px: number, py: number) =>
    cdp.send('Input.dispatchMouseEvent', {type, x: px, y: py, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mouseReleased' || type === 'mouseMoved' ? 0 : 1, pointerType: 'pen', clickCount: 1});
  // contatto piccolo, come lo dichiarano molti digitizer: la sola misura non lo riconoscerebbe come palmo
  const finger = async (px: number, py: number) => {
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x: px, y: py, radiusX: 4, radiusY: 4}]});
    for (let i = 1; i <= 12; i++) {
      await cdp.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [{x: px + i * 7, y: py + (i % 4) * 6, radiusX: 4, radiusY: 4}]});
    }
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
  };

  // senza la penna nei dintorni, il dito scrive (nessuna modalità «solo stilo» ancora attiva)
  await finger(x, y + 80);
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);

  // la penna si avvicina allo schermo (hover) e subito dopo arriva il «polso», con contatto piccolo
  await pen('mouseMoved', x + 300, y + 200);
  await finger(x + 250, y + 80);
  await page.waitForTimeout(200);
  expect(await shownAnnotationCount(page)).toBe(1);

  // passato il margine di sicurezza il dito scrive di nuovo
  await page.waitForTimeout(900);
  await finger(x + 250, y + 160);
  await expect.poll(() => shownAnnotationCount(page)).toBe(2);
});

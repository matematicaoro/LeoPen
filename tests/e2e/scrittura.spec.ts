import {expect, test, type Page} from '@playwright/test';
import {drawStroke, drawWavyLine, loadPdf, makePdf, openApp, shownAnnotationCount} from './helpers';

const page0 = '[data-page-index="0"]';

async function pageBox(page: Page) {
  const box = await page.locator(page0).boundingBox();
  if (!box) throw new Error('Pagina non visibile');
  return box;
}

async function stroke(page: Page, pts: {x: number; y: number}[], holdMs = 0) {
  await page.mouse.move(pts[0].x, pts[0].y);
  await page.mouse.down();
  for (const p of pts.slice(1)) await page.mouse.move(p.x, p.y);
  if (holdMs) await page.waitForTimeout(holdMs);
  await page.mouse.up();
}

const straight = (x1: number, y1: number, x2: number, y2: number, n = 20) =>
  Array.from({length: n + 1}, (_, i) => ({x: x1 + ((x2 - x1) * i) / n, y: y1 + ((y2 - y1) * i) / n}));

test('una T scritta a mano resta fatta di tratti, senza avviso di forma', async ({page}) => {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  const b = await pageBox(page);
  const x = b.x + 200;
  const y = b.y + 150;
  await stroke(page, straight(x, y, x + 44, y + 1)); // barra
  await stroke(page, straight(x + 22, y + 2, x + 22, y + 48)); // gambo
  await expect.poll(() => shownAnnotationCount(page)).toBe(2);
  await expect(page.getByText('Forma:')).toHaveCount(0);
  await expect(page.getByRole('button', {name: 'Fatto'})).toHaveCount(0);
});

test('una retta lunga viene ancora riconosciuta', async ({page}) => {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  await drawWavyLine(page);
  await expect(page.getByText('Forma:')).toContainText('Retta');
});

test('con «Forme solo dopo una pausa» la forma compare solo se il pennino si ferma', async ({page}) => {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  await page.getByTitle(/Opzioni scrittura/).click();
  await page.getByRole('button', {name: /Forme solo dopo una pausa/}).click();
  await expect(page.getByRole('button', {name: /Forme solo dopo una pausa/})).toContainText('ON');
  await page.mouse.click(4, 4);

  const b = await pageBox(page);
  const y = b.y + 150;
  await stroke(page, straight(b.x + 120, y, b.x + 420, y + 3, 40)); // senza pausa
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
  await expect(page.getByText('Forma:')).toHaveCount(0);

  await stroke(page, straight(b.x + 120, y + 60, b.x + 420, y + 63, 40), 700); // con pausa
  await expect(page.getByText('Forma:')).toContainText('Retta');
});

test('la punta della penna è un puntino, non una crocetta', async ({page}) => {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  const cursor = () => page.locator(page0).evaluate((el) => getComputedStyle(el).cursor);
  expect(await cursor()).toContain('data:image/svg+xml');
  expect(await cursor()).not.toBe('crosshair');
  await page.getByRole('button', {name: 'Lazo', exact: true}).click();
  expect(await cursor()).toBe('default');
  await page.getByRole('button', {name: 'Penna', exact: true}).click();
  expect(await cursor()).toContain('data:image/svg+xml');
});

test('scrivere in corsivo veloce sopra un tratto non lo cancella', async ({page}) => {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  await drawStroke(page);
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
  const b = await pageBox(page);
  const x0 = b.x + b.width * 0.3;
  const y0 = b.y + b.height * 0.3 + 16;
  // anelli di corsivo che attraversano il tratto già scritto
  const loops = Array.from({length: 6 * 14 + 1}, (_, i) => {
    const a = (i / 14) * 2 * Math.PI;
    return {x: x0 + (14 * a) / (2 * Math.PI) + 6 * Math.sin(a), y: y0 + 16 * Math.cos(a)};
  });
  await stroke(page, loops);
  await expect.poll(() => shownAnnotationCount(page)).toBe(2);
});

test('una passata avanti e indietro sullo stesso punto cancella ancora', async ({page}) => {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  await drawStroke(page);
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
  const b = await pageBox(page);
  const x0 = b.x + b.width * 0.3 - 10;
  const y0 = b.y + b.height * 0.3 - 4;
  const zig: {x: number; y: number}[] = [];
  for (let i = 0; i < 8; i++) {
    const [fromX, toX] = i % 2 ? [x0 + 170, x0] : [x0, x0 + 170];
    zig.push(...straight(fromX, y0 + i * 3, toX, y0 + i * 3 + 3, 12));
  }
  await stroke(page, zig);
  await expect.poll(() => shownAnnotationCount(page)).not.toBe(2);
});

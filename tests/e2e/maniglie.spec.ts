import {expect, test, type Page} from '@playwright/test';
import {drawWavyLine, loadPdf, makePdf, openApp, shownAnnotationCount} from './helpers';

const page0 = '[data-page-index="0"]';

async function lineWithHandles(page: Page) {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  await drawWavyLine(page);
  await expect(page.getByText('Forma:')).toContainText('Retta');
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
  // la retta riconosciuta è selezionata: contorno tratteggiato e maniglie
  await expect(page.locator(`${page0} line[stroke-dasharray="6 4"]`)).toHaveCount(1);
}

async function dragCenterHandle(page: Page, dx: number, dy: number) {
  const box = await page.locator(`${page0} circle.cursor-move`).first().boundingBox();
  if (!box) throw new Error('Maniglia centrale non visibile');
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + dx / 2, cy + dy / 2, {steps: 6});
  await page.mouse.move(cx + dx, cy + dy, {steps: 6});
  await page.mouse.up();
}

/** x1 della retta disegnata sulla pagina (non il contorno tratteggiato della selezione). */
const drawnLineX1 = (page: Page) =>
  page.locator(`${page0} line:not([stroke-dasharray])`).first().getAttribute('x1').then(Number);

test('le maniglie di una retta selezionata la spostano', async ({page}) => {
  await lineWithHandles(page);
  const outline = page.locator(`${page0} line[stroke-dasharray="6 4"]`);
  const before = Number(await outline.getAttribute('x1'));

  await dragCenterHandle(page, 80, 60);

  await expect.poll(async () => Number(await outline.getAttribute('x1'))).toBeGreaterThan(before + 20);
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
});

test('annullare riporta la retta dov\'era e Ripristina la rimette dov\'è stata spostata', async ({page}) => {
  await lineWithHandles(page);
  const original = await drawnLineX1(page);

  await dragCenterHandle(page, 80, 60);
  await expect.poll(() => drawnLineX1(page)).toBeGreaterThan(original + 20);
  const moved = await drawnLineX1(page);

  await page.keyboard.press('Control+KeyZ');
  await expect.poll(async () => Math.abs((await drawnLineX1(page)) - original)).toBeLessThan(1);
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);

  await page.keyboard.press('Control+Shift+KeyZ');
  await expect.poll(async () => Math.abs((await drawnLineX1(page)) - moved)).toBeLessThan(1);
});

test('«Mantieni tratto libero» dopo lo spostamento ripristina il tratto nella nuova posizione', async ({page}) => {
  await lineWithHandles(page);
  const beforeBox = await page.locator(`${page0} line:not([stroke-dasharray])`).first().boundingBox();
  if (!beforeBox) throw new Error('Retta non visibile');

  await dragCenterHandle(page, 100, 70);
  await expect.poll(async () => (await page.locator(`${page0} line:not([stroke-dasharray])`).first().boundingBox())?.x ?? 0)
    .toBeGreaterThan(beforeBox.x + 40);

  await page.getByRole('button', {name: 'Mantieni tratto libero'}).click();
  await expect(page.locator(`${page0} line:not([stroke-dasharray])`)).toHaveCount(0);
  const path = page.locator(`${page0} svg path`).first();
  await expect(path).toBeVisible();
  const pathBox = await path.boundingBox();
  if (!pathBox) throw new Error('Tratto libero non visibile');
  // il tratto libero è dove è stata spostata la forma, non nel punto di partenza
  expect(pathBox.x).toBeGreaterThan(beforeBox.x + 40);
  expect(pathBox.y).toBeGreaterThan(beforeBox.y + 30);
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
});

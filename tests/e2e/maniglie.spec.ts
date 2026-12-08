import {expect, test} from '@playwright/test';
import {drawWavyLine, loadPdf, makePdf, openApp, shownAnnotationCount} from './helpers';

test('le maniglie di una retta selezionata la spostano e ne cambiano gli estremi', async ({page}) => {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  await drawWavyLine(page);
  await expect(page.getByText('Forma:')).toContainText('Retta');
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);

  // la retta riconosciuta è selezionata: contorno tratteggiato e maniglie
  const outline = page.locator('[data-page-index="0"] line[stroke-dasharray="6 4"]');
  await expect(outline).toHaveCount(1);
  const before = Number(await outline.getAttribute('x1'));

  const center = page.locator('[data-page-index="0"] circle.cursor-move').first();
  const box = await center.boundingBox();
  if (!box) throw new Error('Maniglia centrale non visibile');
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 40, cy + 30, {steps: 6});
  await page.mouse.move(cx + 80, cy + 60, {steps: 6});
  await page.mouse.up();

  await expect.poll(async () => Number(await outline.getAttribute('x1'))).toBeGreaterThan(before + 20);
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);

});

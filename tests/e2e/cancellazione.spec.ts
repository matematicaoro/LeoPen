import {expect, test} from '@playwright/test';
import {drawStroke, loadPdf, makePdf, openApp, shownAnnotationCount} from './helpers';

test('uno zig-zag ampio sopra un tratto lo cancella con la penna', async ({page}) => {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  await drawStroke(page);
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
  const b = (await page.locator('[data-page-index="0"]').boundingBox())!;
  const x = b.x + b.width * 0.3 - 8;
  const y = b.y + b.height * 0.3 + 16;
  await page.mouse.move(x, y - 28);
  await page.mouse.down();
  for (let i = 1; i <= 16; i++) await page.mouse.move(x + i * 10, y + (i % 2 ? 28 : -28), {steps: 8});
  await page.mouse.up();
  await expect.poll(() => shownAnnotationCount(page)).toBe(0);
});

test('la gomma parte fine e offre cinque misure', async ({page}) => {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  await page.getByRole('button', {name: 'Gomma', exact: true}).first().click();
  await expect(page.getByRole('button', {name: /^Raggio /})).toHaveCount(5);
  await expect(page.getByRole('button', {name: 'Raggio 4', exact: true})).toHaveAttribute('aria-pressed', 'true');
});

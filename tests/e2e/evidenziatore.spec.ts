import {expect, test} from '@playwright/test';
import {drawWavyLine, loadPdf, makePdf, openApp, shownAnnotationCount} from './helpers';

const markerLayer = '[data-page-index="0"] g[style*="multiply"]';

test('con l\'evidenziatore una sottolineatura diventa una retta evidenziata', async ({page}) => {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  await page.getByRole('button', {name: 'Evidenziatore', exact: true}).first().click();
  await drawWavyLine(page);

  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
  await expect(page.getByText('Forma:')).toContainText('Retta');
  await expect(page.locator(`${markerLayer} line`)).toHaveCount(1);
  await expect(page.locator('[data-page-index="0"] svg > line')).toHaveCount(0);
});

test('«Mantieni tratto libero» ripristina il tratto dell\'evidenziatore', async ({page}) => {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  await page.getByRole('button', {name: 'Evidenziatore', exact: true}).first().click();
  await drawWavyLine(page);
  await expect(page.locator(`${markerLayer} line`)).toHaveCount(1);

  await page.getByRole('button', {name: 'Mantieni tratto libero'}).click();
  await expect(page.locator(`${markerLayer} line`)).toHaveCount(0);
  await expect(page.locator(`${markerLayer} path`)).toHaveCount(1);
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
});

test('con la penna la retta resta inchiostro, fuori dallo strato evidenziatore', async ({page}) => {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  await drawWavyLine(page);
  await expect(page.getByText('Forma:')).toContainText('Retta');
  await expect(page.locator('[data-page-index="0"] svg > line')).toHaveCount(1);
  await expect(page.locator(`${markerLayer} line`)).toHaveCount(0);
});

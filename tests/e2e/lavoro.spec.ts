import {expect, test} from '@playwright/test';
import {drawStroke, loadPdf, makePdf, openApp, savedAnnotationCount, shownAnnotationCount} from './helpers';

test('il lavoro si recupera dopo la ricarica della pagina', async ({page}) => {
  await openApp(page);
  await loadPdf(page, await makePdf());
  await drawStroke(page);
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
  await expect.poll(() => savedAnnotationCount(page)).toBe(1);

  await page.reload();
  await expect(page.getByText('Ultimo lavoro recuperabile')).toBeVisible();
  await page.getByRole('button', {name: 'Riprendi'}).click();
  await expect(page.locator('[data-page-index="0"]')).toBeVisible();
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
});

test('il progetto .leopen si esporta e si riapre senza perdite', async ({page}, testInfo) => {
  await openApp(page);
  await loadPdf(page, await makePdf(3));
  await drawStroke(page);
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', {name: 'Salva progetto .leopen'}).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.leopen$/);
  const file = testInfo.outputPath('lezione.leopen');
  await download.saveAs(file);

  // Una sessione nuova: pagina ricaricata e recupero ignorato, poi si apre il file esportato
  await page.reload();
  await page.getByRole('button', {name: 'Ignora'}).click();
  await page.locator('input[type=file][accept=".leopen"]').setInputFiles(file);
  await expect(page.locator('[data-page-index="2"]')).toBeAttached();
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
});

test('la finestra backup mostra stato e spazio del browser', async ({page}) => {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  await page.getByRole('button', {name: /Backup su file/}).click();
  const dialog = page.getByRole('dialog', {name: 'Backup e spazio'});
  await expect(dialog.getByText('Spazio del browser')).toBeVisible();
  await expect(dialog.getByText(/Usato .* su /)).toBeVisible();
  await expect(dialog.getByRole('button', {name: /Scegli cartella/})).toBeVisible();
});

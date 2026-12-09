import {expect, test} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {drawWavyLine, loadPdf, makePdf, openApp} from './helpers';

test('la ricerca si apre con Ctrl+F e si chiude con Esc', async ({page}) => {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  const search = page.getByPlaceholder(/Cerca parola nel PDF/);
  await expect(search).toHaveCount(0);
  await page.keyboard.press('Control+KeyF');
  await expect(search).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(search).toHaveCount(0);
});

test('la modalità proiezione nasconde l\'interfaccia e Esc la ripristina', async ({page}) => {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  const exportButton = page.getByRole('button', {name: /Esporta PDF/});
  await expect(exportButton).toBeVisible();
  await page.getByTitle('Modalità Proiezione a schermo intero pulito').click();
  await expect(exportButton).toHaveCount(0);
  await expect(page.getByTitle('Pagina successiva')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(exportButton).toBeVisible();
});

test('si può inserire una pagina dopo la prima', async ({page}) => {
  await openApp(page);
  await loadPdf(page, await makePdf(2));
  await expect(page.locator('[data-page-index="2"]')).toHaveCount(0);
  await page.getByRole('button', {name: /Inserisci pagina/}).first().click();
  const dialog = page.getByRole('dialog', {name: 'Inserisci pagina'});
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', {name: 'Inserisci', exact: true}).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('[data-page-index="2"]')).toBeAttached();
});

test('l\'esportazione produce un PDF valido con le annotazioni', async ({page}, testInfo) => {
  // senza il selettore di file di sistema l'app usa il download normale
  await page.addInitScript(() => { delete (window as unknown as {showSaveFilePicker?: unknown}).showSaveFilePicker; });
  await openApp(page);
  await loadPdf(page, await makePdf(2));
  await page.getByRole('button', {name: 'Evidenziatore', exact: true}).first().click();
  await drawWavyLine(page);
  await expect(page.getByText('Forma:')).toContainText('Retta');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', {name: /Esporta PDF/}).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/i);
  const file = testInfo.outputPath('esportato.pdf');
  await download.saveAs(file);
  const bytes = readFileSync(file);
  expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');
  expect(bytes.length).toBeGreaterThan(1000);
});

test('una formula LaTeX si inserisce, si vede nella pagina e si esporta', async ({page}, testInfo) => {
  await page.addInitScript(() => { delete (window as unknown as {showSaveFilePicker?: unknown}).showSaveFilePicker; });
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  await page.getByRole('button', {name: 'Formula LaTeX'}).click();
  await page.locator('textarea').fill('\\frac{a}{b}+x^2');
  // l'anteprima compare solo quando KaTeX, caricato al primo uso, è pronto
  await expect(page.locator('.katex').first()).toBeVisible();
  await page.getByRole('button', {name: 'Inserisci nella Pagina'}).click();
  await expect(page.locator('[data-page-index="0"] .katex')).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', {name: /Esporta PDF/}).click(),
  ]);
  const file = testInfo.outputPath('formula.pdf');
  await download.saveAs(file);
  expect(readFileSync(file).subarray(0, 5).toString('latin1')).toBe('%PDF-');
});

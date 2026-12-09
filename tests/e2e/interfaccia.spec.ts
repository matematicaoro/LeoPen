import {expect, test} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {drawWavyLine, loadPdf, makePdf, openApp, openMenu} from './helpers';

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
  await openMenu(page, 'file');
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
  await openMenu(page, 'pagine');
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

test('la barra mostra colori e spessori senza cambiare riga, e le scorciatoie cambiano strumento', async ({page}) => {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  const pen = page.getByRole('button', {name: 'Penna', exact: true});
  await expect(pen).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', {name: 'Rosso Correzione'})).toBeVisible();
  await page.getByRole('button', {name: 'Rosso Correzione'}).click();
  await expect(page.getByRole('button', {name: 'Rosso Correzione'})).toHaveAttribute('aria-pressed', 'true');

  await page.keyboard.press('h');
  await expect(page.getByRole('button', {name: 'Evidenziatore', exact: true})).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', {name: 'Giallo Limone Pastello'})).toBeVisible();
  await expect(page.getByRole('button', {name: 'Rosso Correzione'})).toHaveCount(0);

  await page.keyboard.press('e');
  await expect(page.getByRole('button', {name: 'Gomma', exact: true})).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('p');
  await expect(pen).toHaveAttribute('aria-pressed', 'true');

  await page.keyboard.press(']');
  await expect(page.getByRole('button', {name: 'Spessore 1.8'})).toHaveAttribute('aria-pressed', 'true');
});

test('Scrivi e Scorri stanno nella barra in basso e i menu raccolgono le altre voci', async ({page}) => {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  const scroll = page.getByRole('button', {name: 'Scorri', exact: true});
  await scroll.click();
  await expect(scroll).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', {name: 'Scrivi', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Scrivi', exact: true})).toHaveAttribute('aria-pressed', 'true');

  await openMenu(page, 'file');
  for (const name of ['Carica PDF', 'Apri progetto .leopen', 'Salva progetto .leopen', 'Archivio locale', 'Manuale PDF']) {
    await expect(page.getByRole(name === 'Manuale PDF' ? 'link' : 'button', {name, exact: true})).toBeVisible();
  }
  await page.keyboard.press('Escape');
  await expect(page.getByRole('group', {name: 'Menu File'})).toHaveCount(0);
  await openMenu(page, 'pagine');
  await page.mouse.click(4, 4);
  await expect(page.getByRole('group', {name: 'Menu Pagine'})).toHaveCount(0);
  await openMenu(page, 'pagine');
  for (const name of ['Cerca nel PDF', 'Adatta larghezza', 'Pagina intera', 'Inserisci pagina']) {
    await expect(page.getByRole('button', {name, exact: true})).toBeVisible();
  }
});

test('premere P dentro un campo di testo non cambia strumento', async ({page}) => {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  await page.keyboard.press('e');
  await expect(page.getByRole('button', {name: 'Gomma', exact: true})).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Control+f');
  const search = page.locator('input[type=text], input[type=search], input:not([type])').first();
  await search.focus();
  await page.keyboard.type('ph');
  await expect(search).toHaveValue('ph');
  await expect(page.getByRole('button', {name: 'Gomma', exact: true})).toHaveAttribute('aria-pressed', 'true');
});

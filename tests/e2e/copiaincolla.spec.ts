import {expect, test, type Page} from '@playwright/test';
import {PNG_BYTES, drawStroke, lassoStroke, loadPdf, makePdf, openApp, shownAnnotationCount} from './helpers';

async function startWithSelectedStroke(page: Page, pages = 2) {
  await openApp(page);
  await loadPdf(page, await makePdf(pages));
  await drawStroke(page);
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
  await lassoStroke(page);
  await expect(page.getByRole('button', {name: /Elimina \(1\)/})).toBeVisible();
}

async function goToNextPage(page: Page) {
  await page.locator('[data-page-index="1"]').scrollIntoViewIfNeeded();
  await expect(page.getByText(/Pag\. 2\/2/).first()).toBeVisible();
}

test('Ctrl+C e Ctrl+V portano la selezione su un\'altra pagina, in un solo passo di annullamento', async ({page}) => {
  await startWithSelectedStroke(page);
  await page.keyboard.press('Control+KeyC');
  await expect(page.getByText('Copiati 1 elemento')).toBeVisible();

  await goToNextPage(page);
  await page.keyboard.press('Control+KeyV');
  await expect(page.getByText('Incollati 1 elemento a pagina 2')).toBeVisible();
  await expect.poll(() => shownAnnotationCount(page)).toBe(2);

  // la copia è selezionata (si può spostare subito) e l'originale è ancora sulla pagina 1
  await expect(page.getByRole('button', {name: /Elimina \(1\)/})).toBeVisible();

  await page.keyboard.press('Control+KeyZ');
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
});

test('Ctrl+X sposta davvero la selezione da una pagina all\'altra', async ({page}) => {
  await startWithSelectedStroke(page);
  await page.keyboard.press('Control+KeyX');
  await expect(page.getByText('Tagliati 1 elemento')).toBeVisible();
  await expect.poll(() => shownAnnotationCount(page)).toBe(0);

  await goToNextPage(page);
  await page.keyboard.press('Control+KeyV');
  await expect(page.getByText('Incollati 1 elemento a pagina 2')).toBeVisible();
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
});

test('i pulsanti Copia e Incolla funzionano senza tastiera', async ({page}) => {
  await startWithSelectedStroke(page);
  await page.getByRole('button', {name: 'Copia', exact: true}).click();
  await expect(page.getByText('Copiati 1 elemento')).toBeVisible();
  await goToNextPage(page);
  await page.getByRole('button', {name: 'Incolla', exact: true}).click();
  await expect(page.getByText('Incollati 1 elemento a pagina 2')).toBeVisible();
  await expect.poll(() => shownAnnotationCount(page)).toBe(2);
});

test('Ctrl+V continua a incollare le immagini dagli appunti di sistema', async ({page}) => {
  await openApp(page);
  await loadPdf(page, await makePdf(1));
  await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const data = new DataTransfer();
    data.items.add(new File([bytes], 'figura.png', {type: 'image/png'}));
    document.dispatchEvent(new ClipboardEvent('paste', {clipboardData: data, bubbles: true, cancelable: true}));
  }, PNG_BYTES.toString('base64'));
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
  await expect(page.locator('[data-page-index="0"] img')).toHaveCount(1);
});

test('un testo copiato altrove non incolla gli elementi copiati prima in Leo Pen', async ({page}) => {
  await startWithSelectedStroke(page, 1);
  await page.getByRole('button', {name: 'Copia', exact: true}).click();
  await expect(page.getByText('Copiati 1 elemento')).toBeVisible();
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData('text/plain', 'testo copiato da un altro programma');
    document.dispatchEvent(new ClipboardEvent('paste', {clipboardData: data, bubbles: true, cancelable: true}));
  });
  await page.waitForTimeout(500);
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
});

test('trascinando una selezione oltre il bordo, resta dentro la sua pagina', async ({page}) => {
  await startWithSelectedStroke(page);
  const pageBox = (await page.locator('[data-page-index="0"]').boundingBox())!;
  const outline = page.locator('[data-page-index="0"] [class~="cursor-move"]:is(path,polygon)').first();
  const box = (await outline.boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 400, cy - 150, {steps: 8});
  await page.mouse.move(cx + 1200, cy - 600, {steps: 8});
  await page.mouse.up();

  const after = (await page.locator('[data-page-index="0"] [class~="cursor-move"]:is(path,polygon)').first().boundingBox())!;
  // il contorno del lazo sporge di poco dal tratto: il margine è piccolo, mai centinaia di pixel
  expect(after.x + after.width).toBeLessThanOrEqual(pageBox.x + pageBox.width + 45);
  expect(after.y).toBeGreaterThanOrEqual(pageBox.y - 45);
  expect(after.x + after.width).toBeGreaterThan(pageBox.x + pageBox.width - 120); // è arrivato fino al bordo
});

test('Incolla su un\'altra pagina mette la copia dove si sta guardando e la mostra', async ({page}) => {
  await startWithSelectedStroke(page);
  await page.keyboard.press('Control+KeyC');
  await expect(page.getByText('Copiati 1 elemento')).toBeVisible();

  // si scorre fino a vedere solo il fondo della pagina 2
  await page.locator('[data-page-index="1"]').evaluate((el) => {
    el.scrollIntoView({block: 'end'});
  });
  await page.keyboard.press('Control+KeyV');
  await expect(page.getByText('Incollati 1 elemento a pagina 2')).toBeVisible();
  await expect.poll(() => shownAnnotationCount(page)).toBe(2);

  const view = (await page.locator('[data-page-index="1"]').evaluate((el) => {
    const vp = el.closest('[class*="overflow"]')!.getBoundingClientRect();
    return {top: vp.top, bottom: vp.bottom};
  }));
  const copy = (await page.locator('[data-page-index="1"] [class~="cursor-move"]:is(path,polygon)').first().boundingBox())!;
  expect(copy.y).toBeGreaterThanOrEqual(view.top - 30);
  expect(copy.y + copy.height).toBeLessThanOrEqual(view.bottom + 30);
});

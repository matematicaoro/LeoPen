import {expect, test} from '@playwright/test';
import {PNG_BYTES, drawStroke, loadPdf, makePdf, openApp, shownAnnotationCount, storeInfo} from './helpers';

async function prepareLesson(page: import('@playwright/test').Page) {
  await openApp(page);
  await loadPdf(page, await makePdf(2));
  await drawStroke(page);
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);
  await page.locator('input[type=file][accept="image/*"]').setInputFiles({name: 'figura.png', mimeType: 'image/png', buffer: PNG_BYTES});
  await expect.poll(() => shownAnnotationCount(page)).toBe(2);
  // sessione attiva e archivio scritti, con l'immagine salvata una volta sola come Blob
  await expect.poll(async () => (await storeInfo(page, 'active_pages')).annotations).toBe(2);
  await expect.poll(async () => (await storeInfo(page, 'archive_pages')).annotations).toBe(2);
  expect((await storeInfo(page, 'images')).keys).toBe(1);
}

const imageInPage = (page: import('@playwright/test').Page) => page.locator('[data-page-index="0"] img');

test('un\'immagine inserita si recupera dopo la ricarica', async ({page}) => {
  await prepareLesson(page);
  await page.reload();
  await page.getByRole('button', {name: 'Riprendi'}).click();
  await expect.poll(() => shownAnnotationCount(page)).toBe(2);
  await expect(imageInPage(page)).toHaveAttribute('src', /^data:image\/png;base64,/);
});

test('il documento si riapre dall\'elenco dei recenti con tratti e immagini', async ({page}) => {
  await prepareLesson(page);
  await page.reload();
  await page.getByRole('button', {name: 'Ignora'}).click();
  await page.getByRole('button', {name: 'Apri', exact: true}).first().click();
  await expect.poll(() => shownAnnotationCount(page)).toBe(2);
  await expect(imageInPage(page)).toHaveAttribute('src', /^data:image\/png;base64,/);
});

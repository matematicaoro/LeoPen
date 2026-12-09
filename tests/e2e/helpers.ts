import {expect, type Page} from '@playwright/test';
import {PDFDocument} from 'pdf-lib';

export async function makePdf(pageCount = 2): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) pdf.addPage([595, 842]);
  return Buffer.from(await pdf.save());
}

export async function openApp(page: Page) {
  await page.goto('./');
  await expect(page.getByRole('button', {name: 'Apri progetto .leopen'})).toBeVisible();
}

export async function loadPdf(page: Page, buffer: Buffer, name = 'prova.pdf') {
  await page.locator('input[type=file][accept*="pdf"]').setInputFiles({name, mimeType: 'application/pdf', buffer});
  await expect(page.locator('[data-page-index="0"]')).toBeVisible();
  await expect(page.getByText(/Sessione salvata/)).toBeVisible();
}

/** Traccia un tratto con la penna (strumento predefinito) sulla pagina indicata. */
export async function drawStroke(page: Page, pageIndex = 0) {
  const box = await page.locator(`[data-page-index="${pageIndex}"]`).boundingBox();
  if (!box) throw new Error('Pagina non visibile');
  const x = box.x + box.width * 0.3;
  const y = box.y + box.height * 0.3;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 24; i++) await page.mouse.move(x + i * 6, y + (i % 5) * 8);
  await page.mouse.up();
}

/** Numero di annotazioni mostrato nel riepilogo del documento. */
export async function shownAnnotationCount(page: Page): Promise<number> {
  const text = await page.getByText('Annotazioni totali').first().locator('..').innerText();
  return Number(text.match(/(\d+)\s*$/)?.[1] ?? NaN);
}

/** Numero di annotazioni realmente scritte nell'archivio locale (IndexedDB). */
export async function savedAnnotationCount(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('aulamath_private_vault_v1');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains('active_pages')) { db.close(); resolve(0); return; }
          const req = db.transaction('active_pages', 'readonly').objectStore('active_pages').getAll();
          req.onsuccess = () => {
            const total = (req.result as unknown[]).reduce<number>((n, rec) => n + (Array.isArray(rec) ? rec.length : 0), 0);
            db.close();
            resolve(total);
          };
          req.onerror = () => { db.close(); reject(req.error); };
        };
      })
  );
}

/** PNG 1x1 valido. */
export const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);

/** Legge dall'archivio locale: numero di chiavi di uno store e totale delle annotazioni di uno store di pagine. */
export async function storeInfo(page: Page, store: string): Promise<{keys: number; annotations: number}> {
  return page.evaluate(
    (name) =>
      new Promise<{keys: number; annotations: number}>((resolve, reject) => {
        const open = indexedDB.open('aulamath_private_vault_v1');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains(name)) { db.close(); resolve({keys: 0, annotations: 0}); return; }
          const req = db.transaction(name, 'readonly').objectStore(name).getAll();
          req.onsuccess = () => {
            const rows = req.result as unknown[];
            const annotations = rows.reduce<number>((n, r) => n + (Array.isArray(r) ? r.length : 0), 0);
            db.close();
            resolve({keys: rows.length, annotations});
          };
          req.onerror = () => { db.close(); reject(req.error); };
        };
      }),
    store
  );
}

/** Tratto quasi orizzontale (leggermente ondulato), come una sottolineatura a mano. */
export async function drawWavyLine(page: Page, pageIndex = 0) {
  const box = await page.locator(`[data-page-index="${pageIndex}"]`).boundingBox();
  if (!box) throw new Error('Pagina non visibile');
  const x = box.x + box.width * 0.2;
  const y = box.y + box.height * 0.4;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 40; i++) await page.mouse.move(x + i * 8, y + Math.sin(i / 3) * 3 + i * 0.05);
  await page.mouse.up();
}

/** Seleziona con il lazo il tratto disegnato da `drawStroke` (attiva lo strumento Lazo). */
export async function lassoStroke(page: Page, pageIndex = 0) {
  await page.getByRole('button', {name: 'Lazo', exact: true}).first().click();
  const box = await page.locator(`[data-page-index="${pageIndex}"]`).boundingBox();
  if (!box) throw new Error('Pagina non visibile');
  const x = box.x + box.width * 0.3;
  const y = box.y + box.height * 0.3;
  const corners = [[-30, -30], [180, -30], [180, 70], [-30, 70], [-30, -30]];
  await page.mouse.move(x + corners[0][0], y + corners[0][1]);
  await page.mouse.down();
  for (let c = 1; c < corners.length; c++) {
    const [fx, fy] = corners[c - 1];
    const [tx, ty] = corners[c];
    for (let s = 1; s <= 10; s++) await page.mouse.move(x + fx + ((tx - fx) * s) / 10, y + fy + ((ty - fy) * s) / 10);
  }
  await page.mouse.up();
}

/** Apre il menu «Pagine» o «File» della barra strumenti (le voci compaiono solo da aperto). */
export async function openMenu(page: Page, menu: 'pagine' | 'file') {
  const title = menu === 'file' ? 'File, archivio e altro' : 'Pagine, zoom e ricerca';
  await page.getByTitle(title).click();
  await expect(page.getByRole('group', {name: menu === 'file' ? 'Menu File' : 'Menu Pagine'})).toBeVisible();
}

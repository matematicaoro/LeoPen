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

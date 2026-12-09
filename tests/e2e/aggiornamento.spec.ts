import {expect, test, type Page} from '@playwright/test';
import {drawStroke, shownAnnotationCount} from './helpers';

/** Crea, con lo schema della versione precedente (DB v2), un archivio con un documento e uno snapshot. */
async function seedOldFormatArchive(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('aulamath_private_vault_v1', 2);
        open.onupgradeneeded = () => {
          const db = open.result;
          db.createObjectStore('active_pages');
          db.createObjectStore('active_pdf');
          db.createObjectStore('active_doc', {keyPath: 'key'});
          db.createObjectStore('archives', {keyPath: 'id'});
        };
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const document = {
            id: 'vecchio1', title: 'Lezione vecchio formato', courseName: 'Matematica', createdAt: 1, updatedAt: 5,
            pdfBase64: null,
            pages: [{index: 0, width: 794, height: 1123, template: 'blank', label: 'Pagina 1'}],
            annotations: [{
              id: 's1', kind: 'stroke', pageIndex: 0, color: '#0F172A', width: 2.5, createdAt: 1, isHighlighter: false,
              points: Array.from({length: 12}, (_, i) => ({x: 100 + i * 10, y: 200 + (i % 3) * 6, p: 0.5})),
            }],
          };
          const tx = db.transaction('archives', 'readwrite');
          tx.objectStore('archives').put({
            id: 'vecchio1',
            document,
            snapshots: [{meta: {snapshotId: 'snap1', savedAt: 4, annotationCount: 1, pageCount: 1}, document}],
          });
          tx.oncomplete = () => { db.close(); resolve(); };
          tx.onerror = () => reject(tx.error);
        };
      })
  );
}

async function archiveRecord(page: Page) {
  return page.evaluate(
    () =>
      new Promise<{incremental?: boolean; hasDocument: boolean; snapshots: number} | null>((resolve, reject) => {
        const open = indexedDB.open('aulamath_private_vault_v1');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const req = db.transaction('archives', 'readonly').objectStore('archives').get('vecchio1');
          req.onsuccess = () => {
            const r = req.result as {incremental?: boolean; document?: unknown; snapshots?: unknown[]} | undefined;
            db.close();
            resolve(r ? {incremental: r.incremental, hasDocument: Boolean(r.document), snapshots: r.snapshots?.length ?? 0} : null);
          };
          req.onerror = () => { db.close(); reject(req.error); };
        };
      })
  );
}

test('un archivio salvato con la versione precedente si apre e viene aggiornato al nuovo formato', async ({page}) => {
  // pagina senza l'app, per preparare il database vecchio
  await page.goto('./manifest-leopen-127.webmanifest');
  await seedOldFormatArchive(page);

  await page.goto('./');
  await expect(page.getByText('Lezione vecchio formato')).toBeVisible();
  expect(await archiveRecord(page)).toMatchObject({hasDocument: true, snapshots: 1}); // letto senza essere convertito

  await page.getByRole('button', {name: 'Apri', exact: true}).first().click();
  await expect.poll(() => shownAnnotationCount(page)).toBe(1);

  // una modifica provoca il salvataggio nel formato nuovo, conservando lo snapshot
  await drawStroke(page);
  await expect.poll(() => shownAnnotationCount(page)).toBe(2);
  await expect.poll(async () => (await archiveRecord(page))?.incremental, {timeout: 20_000}).toBe(true);
  expect(await archiveRecord(page)).toMatchObject({incremental: true, hasDocument: false, snapshots: 1});

  // e dopo la ricarica il documento si riapre con le due annotazioni
  await page.reload();
  await page.getByRole('button', {name: 'Ignora'}).click();
  await page.getByRole('button', {name: 'Apri', exact: true}).first().click();
  await expect.poll(() => shownAnnotationCount(page)).toBe(2);
});

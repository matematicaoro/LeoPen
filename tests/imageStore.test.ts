import {describe, expect, it} from 'vitest';
import {blobToDataUrl, dataUrlToBlob, hashDataUrl, hydrateImages, prepareImagesForStorage} from '../src/utils/imageStore';
import type {AnnotationItem} from '../src/types/lesson';
import {PNG} from './fixtures';

const image = (id: string, dataUrl = PNG): AnnotationItem => ({
  id, kind: 'image', pageIndex: 0, color: '#000', width: 1, createdAt: 1, x: 0, y: 0, w: 10, h: 10, dataUrl,
});

describe('imageStore', () => {
  it('converte data URL e Blob senza perdite', async () => {
    const blob = dataUrlToBlob(PNG);
    expect(blob.type).toBe('image/png');
    expect(blob.size).toBeGreaterThan(10);
    expect(await blobToDataUrl(blob)).toBe(PNG);
  });

  it('accetta anche data URL non base64 (es. SVG)', async () => {
    const blob = dataUrlToBlob('data:image/svg+xml,%3Csvg%2F%3E');
    expect(blob.type).toBe('image/svg+xml');
    expect(await blob.text()).toBe('<svg/>');
  });

  it('rifiuta un indirizzo che non è un data URL', () => {
    expect(() => dataUrlToBlob('http://esempio.it/a.png')).toThrow();
  });

  it('l\'hash è stabile e cambia con il contenuto', async () => {
    const other = PNG.replace('AAAA', 'BBBB');
    expect(await hashDataUrl(PNG)).toBe(await hashDataUrl(PNG));
    expect(await hashDataUrl(PNG)).not.toBe(await hashDataUrl(other));
  });

  it('prepara le immagini per il salvataggio senza duplicare i Blob', async () => {
    const items = [image('a'), image('b'), {...image('c'), dataUrl: PNG.replace('AAAA', 'BBBB')}];
    const {stored, newBlobs} = await prepareImagesForStorage(items, () => false);
    expect(newBlobs.size).toBe(2);
    expect(stored.every(s => s.kind === 'image' && s.dataUrl === '' && s.imageRef)).toBe(true);
    const known = await prepareImagesForStorage(items, () => true);
    expect(known.newBlobs.size).toBe(0);
  });

  it('ricostruisce le immagini e segnala quelle mancanti', async () => {
    const {stored, newBlobs} = await prepareImagesForStorage([image('a'), image('b', PNG.replace('AAAA', 'BBBB'))], () => false);
    const [firstHash] = [...newBlobs.keys()];
    const result = await hydrateImages(stored, async (h) => (h === firstHash ? newBlobs.get(h) : undefined));
    expect(result.missing).toBe(1);
    expect(result.annotations).toHaveLength(1);
    expect((result.annotations[0] as {dataUrl: string}).dataUrl).toBe(PNG);
    expect('imageRef' in result.annotations[0]).toBe(false);
  });
});

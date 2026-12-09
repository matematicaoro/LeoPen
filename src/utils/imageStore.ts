import type { AnnotationItem } from '../types/lesson';

/**
 * Le immagini inserite nel documento sono data URL (stringhe di diversi MB). Nell'archivio locale vengono
 * salvate una sola volta come Blob, indicizzate dall'hash del contenuto: pagine, snapshot e archivio
 * contengono solo il riferimento (`imageRef`). In memoria le annotazioni restano identiche a prima.
 */

const MAX_HASH_CACHE = 64;
const hashCache = new Map<string, string>();

function cyrb53(str: string, seed: number): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/** Hash del contenuto: SHA-256 se disponibile, altrimenti una coppia di hash a 53 bit più la lunghezza. */
export async function hashDataUrl(dataUrl: string): Promise<string> {
  const cached = hashCache.get(dataUrl);
  if (cached) return cached;
  let hash: string;
  const subtle = typeof crypto !== 'undefined' ? crypto.subtle : undefined;
  if (subtle) {
    const digest = await subtle.digest('SHA-256', new TextEncoder().encode(dataUrl));
    hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  } else {
    hash = `f${cyrb53(dataUrl, 1).toString(16)}${cyrb53(dataUrl, 2).toString(16)}${dataUrl.length.toString(16)}`;
  }
  if (hashCache.size >= MAX_HASH_CACHE) hashCache.delete(hashCache.keys().next().value as string);
  hashCache.set(dataUrl, hash);
  return hash;
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const match = /^data:([^;,]*)((?:;[^;,]*)*?)(;base64)?,(.*)$/s.exec(dataUrl);
  if (!match) throw new Error('Immagine non valida');
  const type = match[1] || 'application/octet-stream';
  const payload = match[4];
  if (match[3]) {
    const binary = atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type });
  }
  return new Blob([new TextEncoder().encode(decodeURIComponent(payload))], { type });
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
  }
  return `data:${blob.type || 'application/octet-stream'};base64,${btoa(binary)}`;
}

export interface PreparedImages {
  /** Annotazioni pronte per il salvataggio: le immagini hanno `dataUrl` vuoto e `imageRef`. */
  stored: AnnotationItem[];
  /** Blob da scrivere, per hash (solo quelli non già noti). */
  newBlobs: Map<string, Blob>;
}

export async function prepareImagesForStorage(
  items: AnnotationItem[],
  isKnown: (hash: string) => boolean,
  into: PreparedImages['newBlobs'] = new Map()
): Promise<PreparedImages> {
  const stored: AnnotationItem[] = [];
  for (const item of items) {
    if (item.kind !== 'image' || !item.dataUrl) {
      stored.push(item);
      continue;
    }
    const hash = await hashDataUrl(item.dataUrl);
    if (!isKnown(hash) && !into.has(hash)) into.set(hash, dataUrlToBlob(item.dataUrl));
    stored.push({ ...item, dataUrl: '', imageRef: hash });
  }
  return { stored, newBlobs: into };
}

export function referencedImageHashes(items: Iterable<AnnotationItem>): Set<string> {
  const refs = new Set<string>();
  for (const item of items) if (item.kind === 'image' && item.imageRef) refs.add(item.imageRef);
  return refs;
}

export interface HydratedImages {
  annotations: AnnotationItem[];
  /** Immagini il cui Blob non è stato trovato (annotazioni scartate). */
  missing: number;
}

/** Rimette `dataUrl` alle immagini salvate come riferimento. `getBlob` legge un Blob dallo store. */
export async function hydrateImages(
  items: AnnotationItem[],
  getBlob: (hash: string) => Promise<Blob | undefined>
): Promise<HydratedImages> {
  const cache = new Map<string, string | null>();
  const out: AnnotationItem[] = [];
  let missing = 0;
  for (const item of items) {
    if (item.kind !== 'image' || item.dataUrl || !item.imageRef) {
      out.push(item);
      continue;
    }
    let url = cache.get(item.imageRef);
    if (url === undefined) {
      const blob = await getBlob(item.imageRef);
      url = blob ? await blobToDataUrl(blob) : null;
      cache.set(item.imageRef, url);
    }
    if (url === null) { missing++; continue; }
    const { imageRef: _ignored, ...rest } = item;
    void _ignored;
    out.push({ ...rest, dataUrl: url });
  }
  return { annotations: out, missing };
}

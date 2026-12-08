import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

type PdfJs = typeof import('pdfjs-dist/legacy/build/pdf.mjs');
let pending: Promise<PdfJs> | null = null;

/** Carica PDF.js solo alla prima apertura di un PDF e imposta il worker una volta sola. */
export function loadPdfJs(): Promise<PdfJs> {
  if (!pending) {
    pending = import('pdfjs-dist/legacy/build/pdf.mjs').then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
      return lib;
    }).catch((err) => { pending = null; throw err; });
  }
  return pending;
}

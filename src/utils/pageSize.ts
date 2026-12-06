import type { LessonPage } from '../types/lesson';

export function inheritedPageSize(pages: LessonPage[], referenceIndex: number) {
  const reference = pages[referenceIndex];
  const width = reference?.width ?? 794;
  const height = reference?.height ?? 1123;
  const source = reference?.pdfPageNumber ?? reference?.sizeReferencePdfPage;
  const original = source ? pages.find(p => p.template === 'pdf' && p.pdfPageNumber === source) : undefined;
  return { width, height, pdfWidth: reference?.pdfWidth ?? original?.pdfWidth,
    pdfHeight: reference?.pdfHeight ?? original?.pdfHeight,
    sizeReferencePdfPage: source ?? (reference?.template === 'pdf' ? undefined : pages.slice(0, referenceIndex + 1).reverse().find(p => p.template === 'pdf')?.pdfPageNumber) };
}

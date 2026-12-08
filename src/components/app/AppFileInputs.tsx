import type { AppController } from '../../hooks/useAppController';

/** Parte dell'interfaccia di Leo Pen: legge dal controller solo ciò che usa. */
export function AppFileInputs({ c }: { c: AppController }) {
  const {
    fileInputRef,
    handleImageFileUpload,
    handlePdfFileUpload,
    imageInputRef,
    projectInputRef,
  } = c;
  return (
    <>
      <input ref={projectInputRef} type="file" accept=".leopen" onChange={handlePdfFileUpload} className="hidden" />
      {/* Hidden PDF & Image File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={handlePdfFileUpload}
        className="hidden"
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        onChange={handleImageFileUpload}
        className="hidden"
      />
    </>
  );
}

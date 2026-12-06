import type { LessonDocument } from '../types/lesson';
import { base64ToUint8Array } from './pdfVector';
// Binary container: magic + JSON byte length + JSON + original PDF bytes.
export const PROJECT_FORMAT_VERSION = 1;
export function buildProjectBlob(doc: LessonDocument): Blob {
  const pdf = doc.pdfBlob ?? (doc.pdfBase64 ? new Blob([base64ToUint8Array(doc.pdfBase64) as unknown as BlobPart], {type:'application/pdf'}) : new Blob());
  const json = new TextEncoder().encode(JSON.stringify({...doc,pdfBlob:undefined,pdfBase64:null,formatVersion:PROJECT_FORMAT_VERSION}));
  const header = new Uint8Array(12); header.set(new TextEncoder().encode('LEOPEN01'));
  new DataView(header.buffer).setUint32(8,json.length);
  return new Blob([header,json,pdf],{type:'application/octet-stream'});
}
export async function exportProject(doc: LessonDocument) {
  const blob = buildProjectBlob(doc);
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href=url; a.download=(doc.title.replace(/[\\/:*?"<>|]/g,'_') || 'lezione')+'.leopen'; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
export async function importProject(file: Blob): Promise<LessonDocument> {
  const header = await file.slice(0,12).arrayBuffer();
  if(header.byteLength!==12 || new TextDecoder().decode(header.slice(0,8))!=='LEOPEN01') throw new Error('Formato non valido');
  const n = new DataView(header).getUint32(8);
  if(n>file.size-12 || n>100_000_000) throw new Error('Dimensione non valida');
  const d = JSON.parse(await file.slice(12,12+n).text());
  if(!d || typeof d.title!=='string' || typeof d.courseName!=='string' || !Array.isArray(d.pages) || !d.pages.length || !Array.isArray(d.annotations)) throw new Error('Progetto non valido');
  if(d.pages.some((p:any,i:number)=>p.index!==i || !Number.isFinite(p.width) || p.width<=0 || !Number.isFinite(p.height) || p.height<=0) || d.annotations.some((a:any)=>!a || typeof a.id!=='string' || !Number.isInteger(a.pageIndex) || a.pageIndex<0 || a.pageIndex>=d.pages.length || !['stroke','line','circle','ellipse','rect','latex','image'].includes(a.kind))) throw new Error('Contenuto non valido');
  const pdf = file.slice(12+n,undefined,'application/pdf');
  if(d.pages.some((p:any)=>p.template==='pdf') && (!pdf.size || !(await pdf.slice(0,1024).text()).includes('%PDF-'))) throw new Error('PDF mancante');
  return {...d,id:crypto.randomUUID(),updatedAt:Date.now(),pdfBase64:null,pdfBlob:pdf.size?pdf:undefined};
}

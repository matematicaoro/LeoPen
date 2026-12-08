import {describe, expect, it} from 'vitest';
import {backupBaseName, checkBackupPermission, writeBackupToFolder, type BackupDirHandle} from '../src/utils/autoBackup';
import {importProject} from '../src/utils/projectFile';
import type {LessonDocument} from '../src/types/lesson';

function fakeDir(options: {failWriteOn?: string; shortWrite?: boolean} = {}) {
  const files = new Map<string, {blob: Blob; lastModified: number}>();
  let clock = 1000;
  const dir: BackupDirHandle & {files: typeof files} = {
    name: 'Backup',
    files,
    async getFileHandle(name, opts) {
      if (!files.has(name) && !opts?.create) throw new DOMException('non trovato', 'NotFoundError');
      return {
        name,
        async getFile() {
          const f = files.get(name)!;
          return {size: f.blob.size, lastModified: f.lastModified};
        },
        async createWritable() {
          let data: Blob | null = null;
          return {
            async write(b: Blob) {
              if (options.failWriteOn === name) throw new Error('disco pieno');
              data = options.shortWrite ? b.slice(0, 5) : b;
            },
            async close() { files.set(name, {blob: data ?? new Blob(), lastModified: ++clock}); },
          };
        },
      };
    },
  };
  return dir;
}

const doc = (title = 'Lezione 1'): LessonDocument => ({
  id: 'pdfdoc_abc123xyz', title, courseName: 'C', createdAt: 1, updatedAt: 1, pdfBase64: null,
  pdfBlob: new Blob(['%PDF-1.4 x'], {type: 'application/pdf'}),
  pages: [{index: 0, width: 794, height: 1123, template: 'pdf', pdfPageNumber: 1}],
  annotations: [],
});

describe('backup su cartella', () => {
  it('scrive un file .leopen riapribile', async () => {
    const dir = fakeDir();
    const res = await writeBackupToFolder(dir, doc());
    expect(res.fileName).toMatch(/\(copia 1\)\.leopen$/);
    const imported = await importProject(dir.files.get(res.fileName)!.blob);
    expect(imported.title).toBe('Lezione 1');
  });

  it('alterna due copie e riscrive sempre la più vecchia', async () => {
    const dir = fakeDir();
    const names: string[] = [];
    for (let i = 0; i < 4; i++) names.push((await writeBackupToFolder(dir, doc())).fileName);
    expect(names.map(n => n.includes('copia 1'))).toEqual([true, false, true, false]);
    expect(dir.files.size).toBe(2);
  });

  it('se la scrittura fallisce lascia intatta l\'altra copia', async () => {
    const dir = fakeDir();
    const first = await writeBackupToFolder(dir, doc());
    const goodSize = dir.files.get(first.fileName)!.blob.size;
    const failing = fakeDir({failWriteOn: `${backupBaseName(doc())} (copia 2).leopen`});
    failing.files.set(first.fileName, dir.files.get(first.fileName)!);
    await expect(writeBackupToFolder(failing, doc())).rejects.toThrow('disco pieno');
    expect(failing.files.get(first.fileName)!.blob.size).toBe(goodSize);
  });

  it('rileva una scrittura incompleta', async () => {
    await expect(writeBackupToFolder(fakeDir({shortWrite: true}), doc())).rejects.toThrow('Verifica del backup');
  });

  it('pulisce il titolo dai caratteri non ammessi nei nomi di file', () => {
    const name = backupBaseName({title: 'a/b:c*?"<>|d', id: 'pdfdoc_abc123xyz'});
    expect(name).toBe('a_b_c______d - 123xyz');
  });

  it('gestisce i permessi: senza richiesta non mostra nulla, con richiesta li chiede', async () => {
    const dir = fakeDir();
    let asked = 0;
    dir.queryPermission = async () => 'prompt';
    dir.requestPermission = async () => { asked++; return 'granted'; };
    expect(await checkBackupPermission(dir, false)).toBe('prompt');
    expect(asked).toBe(0);
    expect(await checkBackupPermission(dir, true)).toBe('granted');
    expect(asked).toBe(1);
  });
});

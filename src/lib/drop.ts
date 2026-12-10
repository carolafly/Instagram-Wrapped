import type { ExportInput } from './types';

/** Turns dropped or picked files into an export input: zips, or an unzipped folder. */
export async function inputFromDataTransfer(dt: DataTransfer): Promise<ExportInput | null> {
  const entries = [...dt.items]
    .map((i) => (i.kind === 'file' ? i.webkitGetAsEntry?.() : null))
    .filter((e): e is FileSystemEntry => Boolean(e));

  if (entries.some((e) => e.isDirectory)) {
    const files: { path: string; file: File }[] = [];
    for (const e of entries) await walk(e, files);
    return files.length ? { kind: 'folder', files } : null;
  }
  return inputFromFiles([...dt.files]);
}

export function inputFromFiles(list: File[]): ExportInput | null {
  const zips = list.filter((f) => f.name.toLowerCase().endsWith('.zip'));
  if (zips.length) return { kind: 'zip', files: zips };
  const json = list.filter((f) => f.name.toLowerCase().endsWith('.json'));
  if (json.length) return { kind: 'folder', files: json.map((file) => ({ path: file.webkitRelativePath || file.name, file })) };
  return null;
}

async function walk(entry: FileSystemEntry, out: { path: string; file: File }[]): Promise<void> {
  if (entry.isFile) {
    if (!entry.name.toLowerCase().endsWith('.json')) return;
    const file = await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej));
    out.push({ path: entry.fullPath.replace(/^\//, ''), file });
    return;
  }
  if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    // readEntries returns results in batches until it returns an empty list.
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
      if (!batch.length) break;
      for (const child of batch) await walk(child, out);
    }
  }
}

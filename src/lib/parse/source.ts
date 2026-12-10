// The "native" build decompresses with the browser's own DecompressionStream, so
// it needs no WebAssembly (which our Content-Security-Policy doesn't allow).
import { BlobReader, TextWriter, ZipReader, configure } from '@zip.js/zip.js/index-native.js';
import type { ExportInput } from '../types';
import { buildSampleExport } from '../sample';

// We already run inside a Web Worker; zip.js must not spawn its own (blob: workers
// would also be blocked by our Content-Security-Policy).
configure({ useWebWorkers: false });

export interface ExportFile {
  /** Path inside the export, with forward slashes and lower case. */
  path: string;
  read(): Promise<string>;
}

export interface OpenedExport {
  files: ExportFile[];
  close(): Promise<void>;
}

/**
 * Lists the JSON files of an export without reading them. Zips are read in place
 * with random access, so a multi-gigabyte export never has to fit in memory and
 * its photos and videos are never unpacked.
 */
export async function openExport(input: ExportInput): Promise<OpenedExport> {
  if (input.kind === 'sample') {
    const sample = buildSampleExport();
    return {
      files: Object.entries(sample).map(([path, json]) => ({
        path: path.toLowerCase(),
        read: async () => JSON.stringify(json),
      })),
      close: async () => {},
    };
  }

  if (input.kind === 'folder') {
    return {
      files: input.files
        .filter((f) => f.path.toLowerCase().endsWith('.json'))
        .map((f) => ({
          path: f.path.replace(/\\/g, '/').toLowerCase(),
          read: () => f.file.text(),
        })),
      close: async () => {},
    };
  }

  // One or more zips (Meta sometimes splits large exports into parts).
  const readers: ZipReader<Blob>[] = [];
  const files: ExportFile[] = [];
  for (const zip of input.files) {
    const reader = new ZipReader(new BlobReader(zip));
    readers.push(reader);
    let entries;
    try {
      entries = await reader.getEntries();
    } catch {
      throw new Error(`"${zip.name}" doesn't look like a zip file. Choose the .zip Meta sent you.`);
    }
    for (const entry of entries) {
      if (entry.directory || !entry.filename.toLowerCase().endsWith('.json')) continue;
      files.push({
        path: entry.filename.replace(/\\/g, '/').toLowerCase(),
        read: () => entry.getData!(new TextWriter()),
      });
    }
  }
  return {
    files,
    close: async () => {
      await Promise.all(readers.map((r) => r.close()));
    },
  };
}

import type { SourceFile } from '../types';

const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.py',
  '.go',
  '.json',
  '.css',
  '.scss',
  '.html',
  '.md',
  '.sql',
  '.yaml',
  '.yml',
  '.txt',
]);

const MAX_FILE_SIZE_BYTES = 512 * 1024; // 512KB per text source file

function isSupportedSourceName(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  const dot = lower.lastIndexOf('.');
  if (dot < 0) return false;
  return TEXT_EXTENSIONS.has(lower.slice(dot));
}

export async function readFileList(fileList: FileList | File[]): Promise<{
  files: SourceFile[];
  inferredName: string;
}> {
  const arr = Array.from(fileList);
  const results: SourceFile[] = [];
  let inferredName = '本地导入项目';

  for (const file of arr) {
    if (file.size > MAX_FILE_SIZE_BYTES) continue;
    const relPath =
      ((file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name).replace(
        /\\/g,
        '/',
      );
    if (!isSupportedSourceName(relPath)) continue;

    const parts = relPath.split('/').filter(Boolean);
    if (parts.length > 1 && inferredName === '本地导入项目') {
      inferredName = parts[0];
    }
    const cleanPath = parts.length > 1 ? parts.slice(1).join('/') : relPath;
    const content = await file.text();
    results.push({ path: cleanPath, content });
  }

  return { files: results, inferredName };
}

interface EntryLike {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  file?: (cb: (f: File) => void, err?: () => void) => void;
  createReader?: () => {
    readEntries: (cb: (entries: EntryLike[]) => void, err?: () => void) => void;
  };
}

async function traverseEntry(entry: EntryLike, prefix: string, out: SourceFile[]): Promise<void> {
  if (entry.isFile && entry.file) {
    if (!isSupportedSourceName(entry.name)) return;
    const file = await new Promise<File | null>((resolve) => {
      entry.file?.(
        (f) => resolve(f),
        () => resolve(null),
      );
    });
    if (!file || file.size > MAX_FILE_SIZE_BYTES) return;
    const content = await file.text();
    const fullPath = prefix ? `${prefix}/${entry.name}` : entry.name;
    out.push({ path: fullPath, content });
    return;
  }

  if (entry.isDirectory && entry.createReader) {
    if (['node_modules', 'dist', 'build', 'coverage'].includes(entry.name)) return;
    const reader = entry.createReader();
    const entries: EntryLike[] = [];
    // Read all batches in directory
    for (let i = 0; i < 50; i += 1) {
      const batch = await new Promise<EntryLike[]>((resolve) => {
        reader.readEntries(
          (list) => resolve(list),
          () => resolve([]),
        );
      });
      if (batch.length === 0) break;
      entries.push(...batch);
    }
    const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
    for (const child of entries) {
      await traverseEntry(child, nextPrefix, out);
    }
  }
}

export async function readDroppedItems(dataTransfer: DataTransfer): Promise<{
  files: SourceFile[];
  inferredName: string;
}> {
  const items = Array.from(dataTransfer.items ?? []);
  const entries: EntryLike[] = [];

  for (const item of items) {
    const withEntry = item as DataTransferItem & { webkitGetAsEntry?: () => EntryLike | null };
    if (typeof withEntry.webkitGetAsEntry === 'function') {
      const entry = withEntry.webkitGetAsEntry();
      if (entry) entries.push(entry);
    }
  }

  if (entries.length > 0) {
    const out: SourceFile[] = [];
    const firstDir = entries.find((e) => e.isDirectory);
    for (const entry of entries) {
      if (entry.isDirectory && entries.length === 1) {
        // Unwrap single top-level dropped directory cleanly
        const reader = entry.createReader?.();
        if (reader) {
          const children = await new Promise<EntryLike[]>((resolve) => {
            reader.readEntries(
              (list) => resolve(list),
              () => resolve([]),
            );
          });
          for (const child of children) {
            await traverseEntry(child, '', out);
          }
        }
      } else {
        await traverseEntry(entry, '', out);
      }
    }
    return {
      files: out,
      inferredName: firstDir ? firstDir.name : '拖入代码项目',
    };
  }

  return readFileList(dataTransfer.files);
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

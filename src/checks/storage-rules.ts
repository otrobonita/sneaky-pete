// Configuration reader for SP-09: a storage bucket or a rules file that lets anyone list or
// write without an identity. It reads SQL rules files through RepositoryView only.

import type { RepositoryView } from '../core/types.js';
import { compareCodeUnits } from '../core/text.js';

export interface StorageExposure {
  detector: 'public-storage-bucket' | 'anonymous-storage-policy';
  file: string;
  line: number;
  detail: string;
}

function lineAt(source: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < source.length; i += 1) if (source.charAt(i) === '\n') line += 1;
  return line;
}

function unquote(value: string): string {
  return value.trim().replace(/^['"]|['"]$/g, '');
}

export function findOpenStorage(view: RepositoryView): StorageExposure[] {
  const exposures: StorageExposure[] = [];
  const files = view.list('**').filter((file) => file.endsWith('.sql')).sort(compareCodeUnits);
  for (const file of files) {
    const source = view.read(file);
    const buckets = /insert\s+into\s+storage\.buckets\s*\(([^)]*)\)\s*values\s*\(([^)]*)\)/gi;
    for (const match of source.matchAll(buckets)) {
      const columns = (match[1] ?? '').split(',').map((column) => column.trim().toLowerCase());
      const values = (match[2] ?? '').split(',');
      const publicAt = columns.indexOf('public');
      const value = publicAt >= 0 ? values[publicAt] : undefined;
      if (value === undefined || value.trim().toLowerCase() !== 'true') continue;
      const nameAt = columns.indexOf('name');
      const detail = unquote((nameAt >= 0 ? values[nameAt] : values[1]) ?? '');
      exposures.push({ detector: 'public-storage-bucket', file, line: lineAt(source, match.index ?? 0), detail });
    }
    const policies = /create\s+policy\s+("[^"]+"|'[^']+'|[\w.-]+)\s+on\s+storage\.(?:objects|buckets)[\s\S]*?;/gi;
    for (const match of source.matchAll(policies)) {
      const statement = match[0];
      const anonymous = /\bto\s+(?:anon|public)\b/i.test(statement);
      const always = /\b(?:using|with\s+check)\s*\(\s*true\s*\)/i.test(statement);
      if (!anonymous && !always) continue;
      exposures.push({
        detector: 'anonymous-storage-policy',
        file,
        line: lineAt(source, match.index ?? 0),
        detail: unquote(match[1] ?? ''),
      });
    }
  }
  return exposures.sort(
    (a, b) => compareCodeUnits(a.file, b.file) || a.line - b.line || compareCodeUnits(a.detail, b.detail),
  );
}

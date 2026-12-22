// Configuration reader for SP-08: a privileged database key that client code can reach, or
// that is exposed under a public environment prefix. It reads through RepositoryView only.

import type { RepositoryView } from '../core/types.js';
import { commentStyleOf, compareCodeUnits, splitLines, stripComment } from '../core/text.js';

export interface KeyExposure {
  detector: 'privileged-key-reachable-from-client' | 'privileged-key-public-env';
  file: string;
  line: number;
  detail: string;
}

const PRIVILEGED = /SUPABASE_SERVICE_ROLE_KEY|SERVICE_ROLE_KEY|service_role/g;
const PUBLIC_ENV = /\bNEXT_PUBLIC_[A-Z0-9_]*(?:SERVICE_ROLE|SERVICE_KEY|SECRET|PRIVATE)[A-Z0-9_]*\b/g;

function lineAt(source: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < source.length; i += 1) if (source.charAt(i) === '\n') line += 1;
  return line;
}

function isCode(file: string): boolean {
  return /\.(?:ts|tsx|js|jsx|mjs|cjs)$/.test(file);
}

const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];

function codeOnly(file: string, source: string): string {
  const style = commentStyleOf(file);
  return splitLines(source).map((line) => stripComment(line, style)).join('\n');
}

function isClient(source: string): boolean {
  return /^\s*['"]use client['"]/m.test(source.split('\n').slice(0, 5).join('\n'));
}

function specifiers(source: string): string[] {
  const found: string[] = [];
  const pattern = /(?:from|import|require\()\s*['"]([^'"]+)['"]/g;
  for (const match of source.matchAll(pattern)) {
    const spec = match[1];
    if (spec !== undefined) found.push(spec);
  }
  return found;
}

function resolve(files: ReadonlySet<string>, fromFile: string, specifier: string): string | null {
  if (specifier.startsWith('@/')) {
    const rest = specifier.slice(2).replace(/\.(?:js|tsx?)$/, '');
    for (const prefix of ['src/', '']) {
      for (const extension of SOURCE_EXTENSIONS) {
        const candidate = `${prefix}${rest}${extension}`;
        if (files.has(candidate)) return candidate;
      }
    }
    return null;
  }
  if (!specifier.startsWith('.')) return null;
  const parts = fromFile.split('/');
  parts.pop();
  for (const part of specifier.split('/')) {
    if (part === '.' || part === '') continue;
    if (part === '..') {
      if (parts.length === 0) return null;
      parts.pop();
    } else parts.push(part);
  }
  const base = parts.join('/').replace(/\.(?:[mc]?js|jsx|tsx?)$/, '');
  for (const extension of SOURCE_EXTENSIONS) {
    const candidate = `${base}${extension}`;
    if (files.has(candidate)) return candidate;
  }
  for (const extension of SOURCE_EXTENSIONS) {
    const candidate = `${base}/index${extension}`;
    if (files.has(candidate)) return candidate;
  }
  return null;
}

/** The privileged key references a client can reach, and those under a public prefix. */
export function findKeyExposures(view: RepositoryView): KeyExposure[] {
  const files = new Set(view.list('**'));
  const ordered = [...files].sort(compareCodeUnits);
  const exposures: KeyExposure[] = [];
  const seen = new Set<string>();

  const add = (exposure: KeyExposure): void => {
    const key = `${exposure.detector}\u0000${exposure.file}\u0000${String(exposure.line)}\u0000${exposure.detail}`;
    if (seen.has(key)) return;
    seen.add(key);
    exposures.push(exposure);
  };

  for (const file of ordered) {
    const envFile = /(?:^|\/)\.env(?:\.[^/]+)?$/.test(file);
    if (!isCode(file) && !envFile && !/\.(?:json|toml|yml|yaml|config\.js|config\.ts)$/.test(file)) continue;
    const source = codeOnly(file, view.read(file));
    for (const match of source.matchAll(PUBLIC_ENV)) {
      add({
        detector: 'privileged-key-public-env',
        file,
        line: lineAt(source, match.index ?? 0),
        detail: match[0],
      });
    }
  }

  const sources = new Map<string, string>();
  for (const file of ordered) if (isCode(file)) sources.set(file, codeOnly(file, view.read(file)));
  const clientFiles = [...sources.keys()].filter((file) => isClient(sources.get(file) ?? '')).sort(compareCodeUnits);
  const reachable = new Set<string>();
  const queue = [...clientFiles];
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined || reachable.has(current)) continue;
    reachable.add(current);
    for (const specifier of specifiers(sources.get(current) ?? '')) {
      const target = resolve(files, current, specifier);
      if (target !== null && !reachable.has(target)) queue.push(target);
    }
  }
  for (const file of [...reachable].sort(compareCodeUnits)) {
    const source = sources.get(file) ?? '';
    for (const match of source.matchAll(PRIVILEGED)) {
      add({
        detector: 'privileged-key-reachable-from-client',
        file,
        line: lineAt(source, match.index ?? 0),
        detail: match[0],
      });
    }
  }
  return exposures.sort(
    (a, b) => compareCodeUnits(a.file, b.file) || a.line - b.line || compareCodeUnits(a.detector, b.detector),
  );
}

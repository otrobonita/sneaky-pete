// A subset of the gitignore pattern language, enough to keep build output and dependencies out
// of a scan. Supported: comments, blank lines, `!` negation, a trailing `/` for directories, a
// leading or inner `/` to anchor a pattern, `*`, `?`, `[...]` and `**`.
// Not supported: the global ignore file, `.git/info/exclude`, POSIX character classes such as
// `[[:alpha:]]`, and a backslash escape inside a character class.

import { translateClass } from './glob.js';

export interface IgnoreRule {
  base: string; // the directory of the ignore file, '' for the repository root
  negated: boolean;
  directoryOnly: boolean;
  matcher: RegExp; // tested against the path relative to `base`
}

function translate(pattern: string): string {
  let out = '';
  for (let i = 0; i < pattern.length; i++) {
    const character = pattern.charAt(i);
    if (character === '\\' && i + 1 < pattern.length) {
      out += pattern.charAt(i + 1).replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');
      i++;
    } else if (character === '*') {
      if (pattern.charAt(i + 1) === '*') {
        const atStart = i === 0 || pattern.charAt(i - 1) === '/';
        const after = pattern.charAt(i + 2);
        if (atStart && after === '/') {
          out += '(?:.*/)?'; // `**/`: any number of directories, also none
          i += 2;
        } else if (atStart && after === '') {
          out += '.*'; // a trailing `/**`: everything inside
          i += 1;
        } else {
          out += '[^/]*'; // other runs of asterisks act as one
          i += 1;
        }
      } else {
        out += '[^/]*';
      }
    } else if (character === '?') {
      out += '[^/]';
    } else if (character === '[') {
      const translated = translateClass(pattern, i);
      if (translated === null) {
        out += '\\[';
      } else {
        out += translated.text;
        i = translated.close;
      }
    } else {
      out += character.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');
    }
  }
  return out;
}

/** Parses the text of one ignore file that sits in directory `base`. */
export function parseIgnoreFile(content: string, base: string): IgnoreRule[] {
  const rules: IgnoreRule[] = [];
  for (const raw of content.split('\n')) {
    let line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    line = line.replace(/(?<!\\)\s+$/, '');
    if (line === '' || line.startsWith('#')) continue;
    let negated = false;
    if (line.startsWith('!')) {
      negated = true;
      line = line.slice(1);
    }
    let directoryOnly = false;
    if (line.endsWith('/')) {
      directoryOnly = true;
      line = line.slice(0, -1);
    }
    if (line === '') continue;
    const anchored = line.includes('/');
    if (line.startsWith('/')) line = line.slice(1);
    const body = translate(line);
    rules.push({
      base,
      negated,
      directoryOnly,
      matcher: new RegExp(`^${anchored ? '' : '(?:.*/)?'}${body}$`),
    });
  }
  return rules;
}

/**
 * Whether `path` is ignored. The caller walks top-down and does not enter an ignored
 * directory, which is how a file below an ignored directory stays ignored.
 */
export function isIgnored(rules: readonly IgnoreRule[], path: string, isDirectory: boolean): boolean {
  let ignored = false;
  for (const rule of rules) {
    if (rule.directoryOnly && !isDirectory) continue;
    let relative = path;
    if (rule.base !== '') {
      if (!path.startsWith(`${rule.base}/`)) continue;
      relative = path.slice(rule.base.length + 1);
    }
    if (rule.matcher.test(relative)) ignored = !rule.negated;
  }
  return ignored;
}

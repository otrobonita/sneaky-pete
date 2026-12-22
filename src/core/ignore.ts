// A subset of the gitignore pattern language, enough to keep build output and dependencies out
// of a scan. Supported: comments, blank lines, `!` negation, a trailing `/` for directories, a
// leading or inner `/` to anchor a pattern, `*`, `?`, `[...]` and `**`.
// Not supported: the global ignore file, `.git/info/exclude`, POSIX character classes such as
// `[[:alpha:]]`, and a backslash escape inside a character class.
//
// Matching is a small linear automaton, not a backtracking regular expression: a hostile
// .gitignore can contain any number of `*` and must not hang the scan.

import { translateClass } from './glob.js';

export interface IgnoreRule {
  base: string; // the directory of the ignore file, '' for the repository root
  negated: boolean;
  directoryOnly: boolean;
  matcher: (path: string) => boolean; // tested against the path relative to `base`
}

type IgnoreToken =
  | { kind: 'literal'; char: string }
  | { kind: 'any' }
  | { kind: 'star' }
  | { kind: 'globstar-directory' } // `**/`: any number of directories, also none
  | { kind: 'globstar-all' } // a trailing `/**`: everything inside
  | { kind: 'class'; matcher: RegExp };

/** Git matches non-ASCII class members byte-wise, so keep only their ASCII companions. */
function asciiClassBody(body: string): string {
  let cleaned = '';
  for (let i = 0; i < body.length; i++) {
    const character = body.charAt(i);
    if (character.charCodeAt(0) > 0x7f) continue;
    if (character === '-') {
      const before = body.charAt(i - 1);
      const after = body.charAt(i + 1);
      if (before === '' || after === '' || before.charCodeAt(0) > 0x7f || after.charCodeAt(0) > 0x7f) continue;
    }
    cleaned += character;
  }
  return cleaned;
}

function tokenize(pattern: string): IgnoreToken[] {
  const tokens: IgnoreToken[] = [];
  for (let i = 0; i < pattern.length; i++) {
    const character = pattern.charAt(i);
    if (character === '\\' && i + 1 < pattern.length) {
      tokens.push({ kind: 'literal', char: pattern.charAt(i + 1) });
      i++;
    } else if (character === '*') {
      if (pattern.charAt(i + 1) === '*') {
        const atStart = i === 0 || pattern.charAt(i - 1) === '/';
        const after = pattern.charAt(i + 2);
        if (atStart && after === '/') {
          tokens.push({ kind: 'globstar-directory' });
          i += 2;
        } else if (atStart && after === '') {
          tokens.push({ kind: 'globstar-all' });
          i += 1;
        } else {
          tokens.push({ kind: 'star' });
          i += 1;
        }
      } else {
        tokens.push({ kind: 'star' });
      }
    } else if (character === '?') {
      tokens.push({ kind: 'any' });
    } else if (character === '[') {
      const translated = translateClass(pattern, i);
      if (translated === null) {
        // Git's wildmatch treats an unclosed bracket as a class that matches nothing.
        tokens.push({ kind: 'class', matcher: /(?!)/ });
      } else if (/[^\x00-\x7f]/.test(pattern.slice(i, translated.close + 1))) {
        let first = i + 1;
        const negated = pattern.charAt(first) === '!' || pattern.charAt(first) === '^';
        if (negated) first++;
        const cleaned = asciiClassBody(pattern.slice(first, translated.close));
        const ascii = cleaned === '' ? null : translateClass(`[${negated ? '!' : ''}${cleaned}]`, 0);
        tokens.push({ kind: 'class', matcher: ascii === null ? /(?!)/ : new RegExp(`^(?:${ascii.text})$`) });
        i = translated.close;
      } else {
        tokens.push({ kind: 'class', matcher: new RegExp(`^(?:${translated.text})$`) });
        i = translated.close;
      }
    } else {
      tokens.push({ kind: 'literal', char: character });
    }
  }
  return tokens;
}

/** Linear-time match of one token list against one string. */
function matchesTokens(tokens: readonly IgnoreToken[], text: string): boolean {
  const n = text.length;
  let reach = new Uint8Array(n + 1);
  reach[0] = 1;
  for (const token of tokens) {
    const next = new Uint8Array(n + 1);
    if (token.kind === 'literal') {
      for (let i = 0; i < n; i++) if (reach[i] === 1 && text.charAt(i) === token.char) next[i + 1] = 1;
    } else if (token.kind === 'any') {
      for (let i = 0; i < n; i++) if (reach[i] === 1 && text.charAt(i) !== '/') next[i + 1] = 1;
    } else if (token.kind === 'class') {
      for (let i = 0; i < n; i++) if (reach[i] === 1 && token.matcher.test(text.charAt(i))) next[i + 1] = 1;
    } else if (token.kind === 'star') {
      let active = false;
      for (let i = 0; i <= n; i++) {
        if (reach[i] === 1) active = true;
        if (!active) continue;
        next[i] = 1;
        if (i < n && text.charAt(i) === '/') active = false;
      }
    } else if (token.kind === 'globstar-directory') {
      let active = false;
      for (let i = 0; i <= n; i++) {
        if (reach[i] === 1) active = true;
        if (reach[i] === 1 || (active && i > 0 && text.charAt(i - 1) === '/')) next[i] = 1;
      }
    } else {
      let active = false;
      for (let i = 0; i <= n; i++) {
        if (reach[i] === 1) active = true;
        if (active) next[i] = 1;
      }
    }
    reach = next;
  }
  return reach[n] === 1;
}

/** Parses the text of one ignore file that sits in directory `base`. */
export function parseIgnoreFile(content: string, base: string): IgnoreRule[] {
  const rules: IgnoreRule[] = [];
  for (const raw of content.split('\n')) {
    let line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    line = line.replace(/(?<!\\) +$/, '');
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
    const tokens = tokenize(line);
    const allTokens: IgnoreToken[] = anchored ? tokens : [{ kind: 'globstar-directory' }, ...tokens];
    rules.push({
      base,
      negated,
      directoryOnly,
      matcher: (path: string) => matchesTokens(allTokens, path),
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
    if (rule.matcher(relative)) ignored = !rule.negated;
  }
  return ignored;
}

// A small glob matcher for repository-relative paths with forward slashes.
// Supported: `*` (within one segment), `?`, `**` (any depth), `[...]` classes and `{a,b}`.

function escapeLiteral(character: string): string {
  return /[\\^$.*+?()[\]{}|/-]/.test(character) ? `\\${character}` : character;
}

/**
 * Translates the character class that opens at `open`: the regular expression text and the
 * index of the closing bracket, or null when the bracket never closes and so stands for itself.
 * A `]` that comes first, also after `!` or `^`, is a member of the class. A class never
 * matches a slash, and a class whose range runs backwards, such as `[z-a]`, holds no character.
 * Not supported: POSIX classes such as `[[:alpha:]]`, and a backslash escape inside a class.
 */
export function translateClass(pattern: string, open: number): { text: string; close: number } | null {
  let first = open + 1;
  const negated = pattern.charAt(first) === '!' || pattern.charAt(first) === '^';
  if (negated) first++;
  const close = pattern.indexOf(']', first + 1);
  if (close < 0) return null;
  const body = pattern.slice(first, close).replace(/[\\\]^]/g, '\\$&');
  const text = `(?!/)[${negated ? '^' : ''}${body}]`;
  try {
    new RegExp(text);
    return { text, close };
  } catch {
    return { text: negated ? '[^/]' : '(?!)', close };
  }
}

function translate(glob: string): string {
  let out = '';
  for (let i = 0; i < glob.length; i++) {
    const character = glob.charAt(i);
    if (character === '*') {
      if (glob.charAt(i + 1) === '*') {
        if (glob.charAt(i + 2) === '/') {
          out += '(?:.*/)?';
          i += 2;
        } else {
          out += '.*';
          i += 1;
        }
      } else {
        out += '[^/]*';
      }
    } else if (character === '?') {
      out += '[^/]';
    } else if (character === '[') {
      const translated = translateClass(glob, i);
      if (translated === null) {
        out += '\\[';
      } else {
        out += translated.text;
        i = translated.close;
      }
    } else if (character === '{') {
      const close = glob.indexOf('}', i + 1);
      if (close < 0) {
        out += '\\{';
      } else {
        const alternatives = glob.slice(i + 1, close).split(',').map((part) => translate(part));
        out += `(?:${alternatives.join('|')})`;
        i = close;
      }
    } else {
      out += escapeLiteral(character);
    }
  }
  return out;
}

const cache = new Map<string, RegExp>();

export function globToRegExp(glob: string): RegExp {
  let compiled = cache.get(glob);
  if (compiled === undefined) {
    compiled = new RegExp(`^${translate(glob)}$`);
    cache.set(glob, compiled);
  }
  return compiled;
}

export function matchesGlob(glob: string, path: string): boolean {
  return globToRegExp(glob).test(path);
}

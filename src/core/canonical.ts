// Canonical JSON after RFC 8785 (JSON Canonicalization Scheme): UTF-8, object keys sorted by
// UTF-16 code units, no insignificant whitespace, ECMAScript number formatting.

function hasLoneSurrogate(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
      i++;
    } else if (unit >= 0xdc00 && unit <= 0xdfff) {
      return true;
    }
  }
  return false;
}

function quote(text: string): string {
  if (hasLoneSurrogate(text)) {
    throw new TypeError('Canonical JSON cannot hold a string with a lone surrogate.');
  }
  // JSON.stringify escapes exactly the set RFC 8785 names: the quote, the backslash, and the
  // control characters below U+0020, the latter as \b \t \n \f \r or lowercase \u00xx.
  return JSON.stringify(text);
}

export function canonicalize(value: unknown): string {
  if (value === null) return 'null';
  switch (typeof value) {
    case 'boolean':
      return value ? 'true' : 'false';
    case 'number':
      if (!Number.isFinite(value)) {
        throw new TypeError('Canonical JSON cannot hold NaN or an infinite number.');
      }
      return String(value); // ECMAScript Number::toString; negative zero becomes "0"
    case 'string':
      return quote(value);
    case 'object': {
      if (Array.isArray(value)) {
        return `[${value.map((item) => canonicalize(item)).join(',')}]`;
      }
      const prototype: unknown = Object.getPrototypeOf(value);
      if (prototype !== Object.prototype && prototype !== null) {
        throw new TypeError('Canonical JSON can hold only plain objects and arrays.');
      }
      const record = value as Record<string, unknown>;
      const parts: string[] = [];
      for (const key of Object.keys(record).sort()) {
        const item = record[key];
        if (item === undefined) {
          throw new TypeError(`Canonical JSON cannot hold undefined (key "${key}"). Use null.`);
        }
        parts.push(`${quote(key)}:${canonicalize(item)}`);
      }
      return `{${parts.join(',')}}`;
    }
    default:
      throw new TypeError(`Canonical JSON cannot hold a value of type ${typeof value}.`);
  }
}

function prettyValue(value: unknown, depth: number): string {
  const indent = '  '.repeat(depth);
  const inner = '  '.repeat(depth + 1);
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    return `[\n${value.map((item) => `${inner}${prettyValue(item, depth + 1)}`).join(',\n')}\n${indent}]`;
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    if (keys.length === 0) return '{}';
    const parts = keys.map((key) => `${inner}${JSON.stringify(key)}: ${prettyValue(record[key], depth + 1)}`);
    return `{\n${parts.join(',\n')}\n${indent}}`;
  }
  return canonicalize(value);
}

/**
 * The same value as canonical JSON, laid out over lines for a file that people read and compare:
 * keys in canonical order, two spaces of indentation and a final line break.
 */
export function toPrettyJson(value: unknown): string {
  canonicalize(value); // same validation and same errors as canonical JSON
  return `${prettyValue(value, 0)}\n`;
}

/** Probabilities, recall values and intervals are rounded to six decimals before serialization. */
export function roundSix(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

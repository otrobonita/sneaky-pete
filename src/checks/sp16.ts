// SP-16: Secret in source or in git history (specification, sections 3 and 3.2).
//
// Two detectors. `provider-key.*` matches the published format of a provider's key.
// `high-entropy-assignment` matches a random-looking value assigned to a secret-like name.
// Both are text patterns, so a detection is never a proof: it gets a probability.

import { redactSecret } from '../core/hash.js';
import {
  baseName,
  extensionOf,
  identifierWords,
  lineOfIndex,
  shannonEntropy,
} from '../core/text.js';
import type { RepositoryView } from '../core/types.js';
import {
  type CheckOutcome,
  type Detection,
  type LaneZeroCheck,
  isGeneratedFile,
  readCodeLines,
  selectFiles,
} from './check.js';

const BEFORE = '(?<![A-Za-z0-9_])';
const AFTER = '(?![A-Za-z0-9_])';

export interface ProviderFormat {
  id: string;
  label: string;
  pattern: RegExp;
}

// Formats are described by what they are for, not by who issues them.
export const PROVIDER_FORMATS: readonly ProviderFormat[] = [
  { id: 'cloud-access-key', label: 'a cloud access key identifier', pattern: new RegExp(`${BEFORE}AKIA[0-9A-Z]{16}${AFTER}`, 'g') },
  { id: 'code-host-token', label: 'a code host access token', pattern: new RegExp(`${BEFORE}(?:gh[pousr]_[A-Za-z0-9]{36,}|glpat-[A-Za-z0-9_-]{20,})${AFTER}`, 'g') },
  { id: 'payment-secret-key', label: 'a payment provider live secret key', pattern: new RegExp(`${BEFORE}[sr]k_live_[A-Za-z0-9]{24,}${AFTER}`, 'g') },
  { id: 'chat-token', label: 'a chat platform token', pattern: new RegExp(`${BEFORE}xox[abprs]-[A-Za-z0-9-]{10,}`, 'g') },
  { id: 'cloud-api-key', label: 'a cloud API key', pattern: new RegExp(`${BEFORE}AIza[0-9A-Za-z_-]{35}${AFTER}`, 'g') },
  { id: 'mail-api-key', label: 'a mail service API key', pattern: new RegExp(`${BEFORE}SG\\.[A-Za-z0-9_-]{22}\\.[A-Za-z0-9_-]{43}${AFTER}`, 'g') },
  { id: 'registry-token', label: 'a package registry token', pattern: new RegExp(`${BEFORE}npm_[A-Za-z0-9]{36}${AFTER}`, 'g') },
  { id: 'model-provider-key', label: 'a model provider API key', pattern: new RegExp(`${BEFORE}sk-(?:ant|proj)-[A-Za-z0-9_-]{20,}`, 'g') },
  { id: 'signed-web-token', label: 'a signed web token', pattern: new RegExp(`${BEFORE}eyJ[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]{8,}${AFTER}`, 'g') },
  {
    id: 'connection-string-password',
    label: 'a connection string with a password',
    pattern: new RegExp(
      `${BEFORE}(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\\+srv)?|redis|rediss|amqp|amqps)://[^\\s:@/'\"{}]+:[^\\s@/'\"{}]+@[^\\s'\"]+${AFTER}`,
      'g',
    ),
  },
];

// A private key block counts only with key material after its first line. The value that is
// reported is the first line of that material.
const PRIVATE_KEY_BLOCK =
  /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----(?:\\r|\\n|[\s"'`+,])*([A-Za-z0-9+/=]{40,})/g;

const PLACEHOLDER =
  /example|sample|dummy|placeholder|changeme|change[-_]me|replace|your|todo|fixme|xxxx|redacted|insert|fake|mock|not[-_]?real|test|demo|default|foobar|lorem|0000000|1234567|abcdef|\$\{/i;

/**
 * The example tokens that the OAuth 2.0 specification prints (RFC 6749). They are copied into
 * documentation and tests everywhere, and a value that a public standard prints is no secret.
 */
export const PUBLISHED_EXAMPLES: ReadonlySet<string> = new Set([
  '2YotnFZFEjr1zCsicMWpAA',
  'tGzv3JOkF0XG5Qx2TlKWIA',
  'SplxlOBeZQQYbYS6WxSbIA',
]);

/** A value that says about itself that it is not a real secret, or that a standard prints. */
export function isPlaceholder(value: string): boolean {
  return PLACEHOLDER.test(value) || PUBLISHED_EXAMPLES.has(value);
}

export interface ProviderKeyMatch {
  format: ProviderFormat;
  value: string;
  index: number;
}

/** Every value in `text` that has a provider key format, placeholders included. */
export function findProviderKeys(text: string): ProviderKeyMatch[] {
  const matches: ProviderKeyMatch[] = [];
  for (const format of PROVIDER_FORMATS) {
    for (const match of text.matchAll(format.pattern)) {
      matches.push({ format, value: match[0], index: match.index });
    }
  }
  return matches.sort((a, b) => a.index - b.index);
}

/** The first line of key material of every private key block in `text`, placeholders included. */
export function findPrivateKeyBlocks(text: string): { material: string; index: number }[] {
  const blocks: { material: string; index: number }[] = [];
  for (const match of text.matchAll(PRIVATE_KEY_BLOCK)) {
    if (match[1] !== undefined) blocks.push({ material: match[1], index: match.index });
  }
  return blocks;
}

// Each word and pair in the five lists below is exercised by a test.
export const SECRET_WORDS: ReadonlySet<string> = new Set([
  'secret', 'secrets', 'password', 'passwd', 'pwd', 'passphrase', 'token', 'apikey', 'bearer',
  'credential', 'credentials',
]);
export const SECRET_PAIRS: ReadonlySet<string> = new Set([
  'api key', 'private key', 'access key', 'secret key', 'signing key', 'encryption key',
  'auth key', 'master key', 'service key', 'role key',
]);
export const NOT_SECRET_WORDS: ReadonlySet<string> = new Set(['public', 'publishable', 'example', 'sample', 'dummy', 'fake', 'mock']);
export const NOT_SECRET_LAST_WORDS: ReadonlySet<string> = new Set([
  'id', 'ids', 'name', 'names', 'url', 'uri', 'path', 'file', 'dir', 'header', 'headers',
  'field', 'fields', 'param', 'params', 'length', 'len', 'size', 'type', 'types', 'ttl',
  'expiry', 'expires', 'expiration', 'timeout', 'prefix', 'suffix', 'regex', 'pattern',
  'format', 'label', 'hint', 'placeholder', 'env', 'var', 'variable', 'count', 'min', 'max',
  'enabled', 'required', 'strength', 'policy', 'rules', 'hash', 'algorithm', 'alg',
  'endpoint', 'issuer', 'audience', 'scope', 'scopes', 'kind', 'version', 'input', 'element',
  'selector', 'error', 'message', 'title', 'description', 'validator', 'schema', 'seconds',
  // What is recorded about a secret is not the secret: `passwordLastUsed`, `token_created_at`.
  'namespace', 'used', 'at', 'date', 'time', 'timestamp', 'created', 'updated', 'changed', 'age',
]);
// A token that only says where a listing goes on unlocks nothing. Such a pair takes away the word
// it ends in, and no other: `apiKeyPageToken` still names a secret, by its first two words.
// A pair that can also name a credential stays off this list. A change token confirms a new e-mail
// address in a sign-in system, and a sync token can be the key to a sync service.
export const NOT_SECRET_PAIRS: ReadonlySet<string> = new Set([
  'next token', 'continuation token', 'page token', 'pagination token',
]);

/** A name under which people keep secrets: `jwtSecret`, `API_KEY`, `db.password`. */
export function isSecretLikeName(name: string): boolean {
  const words = identifierWords(name);
  const last = words[words.length - 1];
  if (last === undefined || NOT_SECRET_LAST_WORDS.has(last)) return false;
  if (words.some((word) => NOT_SECRET_WORDS.has(word))) return false;
  const pairs = words.slice(1).map((word, i) => `${words[i]} ${word}`);
  // `pairs[i - 1]` is the pair that ends in word `i`. The first word ends no pair.
  const counted = words.filter((_, i) => !NOT_SECRET_PAIRS.has(pairs[i - 1] ?? ''));
  return counted.some((word) => SECRET_WORDS.has(word)) || pairs.some((pair) => SECRET_PAIRS.has(pair));
}

const WORD = /^(?:[a-z]{2,}|[A-Z]{2,}|[A-Z][a-z]+)$/;

/** The share of a value's characters that sit in plain words: 'prod-api-key-v2' is mostly words. */
function wordShare(value: string): number {
  let inWords = 0;
  let total = 0;
  for (const segment of value.split(/[-_.:/~]/)) {
    total += segment.length;
    if (WORD.test(segment)) inWords += segment.length;
  }
  return total === 0 ? 1 : inWords / total;
}

/** Thresholds of section 3.2. Pending calibration, like every default in section 7.11. */
const MIN_LENGTH = 20;
const MIN_HEX_LENGTH = 32;
const MIN_ENTROPY = 3.5;
const MIN_HEX_ENTROPY = 3.0;
// A date and a time, with or without seconds and a zone: `2016-09-08T21:47:36Z`. It is long and
// mixed, and nobody generated it as a secret. A date without a time is too short to be read at all.
const DATE_TIME = /^\d{4}-?\d{2}-?\d{2}[T_]\d{2}:?\d{2}(?::?\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/;

/** A value that looks generated, not written: long, mixed, and high in entropy. */
export function looksRandom(value: string): boolean {
  if (value.length < MIN_LENGTH || value.length > 1024) return false;
  if (!/^[A-Za-z0-9+/=_.~!@#%^&*:-]+$/.test(value)) return false;
  if (/^(?:\/|\.{1,2}\/|~\/|[A-Za-z]:[\\/])/.test(value) || value.includes('://')) return false;
  if (value.includes('/') && /[-_.:~]/.test(value)) return false; // a path, not base64
  if (!/[0-9]/.test(value) || !/[A-Za-z]/.test(value)) return false;
  if (isPlaceholder(value) || wordShare(value) > 0.5 || DATE_TIME.test(value)) return false;
  if (/^[0-9a-fA-F]+$/.test(value)) {
    return value.length >= MIN_HEX_LENGTH && shannonEntropy(value) >= MIN_HEX_ENTROPY;
  }
  return shannonEntropy(value) >= MIN_ENTROPY;
}

const QUOTED_ASSIGNMENT =
  /([A-Za-z_][A-Za-z0-9_.-]*)["']?\s*(?:=>|:=|[:=])\s*(["'`])([^"'`\s]{16,})\2/g;
const TYPED_QUOTED_ASSIGNMENT =
  /\b([A-Za-z_][A-Za-z0-9_.-]*)\??\s*:\s*[^=;\n]+?=\s*(["'`])([^"'`\s]{16,})\2/g;
const FALLBACK_QUOTED_ASSIGNMENT =
  /\b([A-Za-z_][A-Za-z0-9_.-]*)\s*(?::[^=;\n]+?)?=\s*process\.env\s*(?:\.[A-Za-z_][A-Za-z0-9_]*|\[[^\]]+\])\s*(?:\|\||\?\?)\s*(["'`])([^"'`\s]{16,})\2/g;
const BARE_ASSIGNMENT =
  /^\s*(?:export\s+|ENV\s+|-\s+)?([A-Za-z_][A-Za-z0-9_.-]*)\s*[:=]\s*([^\s"'`#;,]{16,})\s*(?:[#;].*)?$/;
const BARE_ASSIGNMENT_EXTENSIONS = new Set([
  '.env', '.yml', '.yaml', '.properties', '.ini', '.conf', '.cfg', '.sh', '.bash', '.zsh',
  '.tfvars', '',
]);
const MAX_LINE_LENGTH = 2000; // longer lines are generated, and are read for key formats only

function allowsBareAssignment(file: string): boolean {
  return baseName(file).startsWith('.env') || BARE_ASSIGNMENT_EXTENSIONS.has(extensionOf(file));
}

interface RawHit {
  detector: string;
  line: number;
  value: string;
  what: string;
}

const FIX =
  'Move it to the environment or a secret manager, rotate it, and remember that deleting the line does not remove it from git history.';

/** Every secret-like value in one version of one file, in reading order. */
export function findSecrets(file: string, content: string): RawHit[] {
  const hits: RawHit[] = [];
  const bare = allowsBareAssignment(file);
  const lines = readCodeLines(file, content);
  lines.forEach((line, index) => {
    const lineNumber = index + 1;
    const keys = findProviderKeys(line).filter((key) => !isPlaceholder(key.value));
    for (const key of keys) {
      hits.push({
        detector: `provider-key.${key.format.id}`,
        line: lineNumber,
        value: key.value,
        what: `A value with the format of ${key.format.label} is in this file.`,
      });
    }
    if (line.length > MAX_LINE_LENGTH) return;
    const candidates: { name: string; value: string }[] = [];
    for (const match of line.matchAll(QUOTED_ASSIGNMENT)) {
      if (match[1] !== undefined && match[3] !== undefined) candidates.push({ name: match[1], value: match[3] });
    }
    for (const pattern of [TYPED_QUOTED_ASSIGNMENT, FALLBACK_QUOTED_ASSIGNMENT]) {
      for (const match of line.matchAll(pattern)) {
        if (match[1] !== undefined && match[3] !== undefined) candidates.push({ name: match[1], value: match[3] });
      }
    }
    if (bare) {
      const match = BARE_ASSIGNMENT.exec(line);
      if (match?.[1] !== undefined && match[2] !== undefined) candidates.push({ name: match[1], value: match[2] });
    }
    const seen = new Set<string>();
    for (const { name, value } of candidates) {
      if (seen.has(value) || !isSecretLikeName(name) || !looksRandom(value)) continue;
      // A value already reported for its key format is not reported twice.
      if (keys.some((key) => value.includes(key.value) || key.value.includes(value))) continue;
      seen.add(value);
      hits.push({
        detector: 'high-entropy-assignment',
        line: lineNumber,
        value,
        what: `A random-looking value is assigned to "${name}", a name that suggests a secret.`,
      });
    }
  });
  for (const block of findPrivateKeyBlocks(content)) {
    if (isPlaceholder(block.material)) continue;
    hits.push({
      detector: 'provider-key.private-key-block',
      line: lineOfIndex(content, block.index),
      value: block.material,
      what: 'A private key block with key material is in this file.',
    });
  }
  return hits.sort((a, b) => a.line - b.line);
}

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(view, (file) => !isGeneratedFile(file));
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    const reported = new Set<string>();
    for (const hit of findSecrets(file, content)) {
      reported.add(hit.value);
      detections.push({
        detector: hit.detector,
        file,
        line: hit.line,
        inHistory: false,
        detail: redactSecret(hit.value),
        what: hit.what,
        fix: FIX,
      });
    }
    // Earlier versions, newest first. A value still in the working tree is reported there.
    for (const earlier of view.history(file)) {
      for (const hit of findSecrets(file, earlier)) {
        if (reported.has(hit.value)) continue;
        reported.add(hit.value);
        detections.push({
          detector: hit.detector,
          file,
          line: 0,
          inHistory: true,
          detail: redactSecret(hit.value),
          what: `${hit.what} It is gone from the working tree and still in git history.`,
          fix: FIX,
        });
      }
    }
  }
  return {
    detections,
    filesChecked: selection.files.length,
    skippedSynthetic: selection.skippedSynthetic,
    skippedOutOfScope: selection.skippedOutOfScope,
  };
}

export const sp16: LaneZeroCheck = {
  catalogId: 'SP-16',
  looksFor: 'secrets in source',
  historyNote: 'Working tree only. This reader does not read git history.',
  run,
};

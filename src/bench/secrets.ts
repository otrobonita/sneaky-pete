// Fixture secrets (specification, section 8.1). Every value is generated from a seed, carries
// the value marker, and is valid for no provider.

import type { Prng } from '../core/prng.js';
import { SYNTHETIC_VALUE_MARKER } from '../core/text.js';

// No vowels, so that no random run of letters spells a word.
const UPPER = 'BCDFGHJKLMNPQRSTVWZ';
const LOWER = 'bcdfghjklmnpqrstvwz';
const DIGITS = '0123456789';
const MIXED = UPPER + LOWER + DIGITS;

export type KeyFormat =
  | 'cloud-access-key'
  | 'code-host-token'
  | 'payment-secret-key'
  | 'chat-token'
  | 'cloud-api-key'
  | 'mail-api-key'
  | 'registry-token'
  | 'model-provider-key'
  | 'signed-web-token'
  | 'connection-string-password';

export const KEY_FORMATS: readonly KeyFormat[] = [
  'cloud-access-key',
  'code-host-token',
  'payment-secret-key',
  'chat-token',
  'cloud-api-key',
  'mail-api-key',
  'registry-token',
  'model-provider-key',
  'signed-web-token',
  'connection-string-password',
];

// A run of one repeated character or of counting digits reads as a filler value, not a secret.
const FILLER = /(.)\1{3}|0123|1234|2345|3456|4567|5678|6789/;

/** Draws again until the text holds no filler run. The draws come from the same generator. */
function drawn(make: () => string): string {
  for (;;) {
    const text = make();
    if (!FILLER.test(text)) return text;
  }
}

/** `length` letters and digits, with at least two digits. */
function mixed(prng: Prng, length: number): string {
  return drawn(() => {
    let out = prng.chars(MIXED, Math.max(0, length - 2));
    for (let i = 0; i < Math.min(2, length); i++) {
      const at = prng.int(out.length + 1);
      out = out.slice(0, at) + prng.chars(DIGITS, 1) + out.slice(at);
    }
    return out;
  });
}

/** A value in the format of a provider's key. It carries the value marker. */
export function fixtureKey(format: KeyFormat, prng: Prng): string {
  const marker = SYNTHETIC_VALUE_MARKER;
  switch (format) {
    case 'cloud-access-key':
      return `AKIA${marker}${drawn(() => prng.chars(UPPER + DIGITS, 16 - marker.length))}`;
    case 'code-host-token':
      return `ghp_${marker}${mixed(prng, 36 - marker.length)}`;
    case 'payment-secret-key':
      return `sk_live_${marker}${mixed(prng, 24)}`;
    case 'chat-token':
      return `xoxb-${marker}-${drawn(() => prng.chars(DIGITS, 11))}-${mixed(prng, 24)}`;
    case 'cloud-api-key':
      return `AIza${marker}${mixed(prng, 35 - marker.length)}`;
    case 'mail-api-key':
      return `SG.${marker}${mixed(prng, 22 - marker.length)}.${mixed(prng, 43)}`;
    case 'registry-token':
      return `npm_${marker}${mixed(prng, 36 - marker.length)}`;
    case 'model-provider-key':
      return `sk-proj-${marker}${mixed(prng, 32)}`;
    case 'signed-web-token':
      return `eyJ${marker}${mixed(prng, 12)}.eyJ${marker}${mixed(prng, 12)}.${marker}${mixed(prng, 24)}`;
    case 'connection-string-password':
      return `postgres://app:${marker}${mixed(prng, 18)}@db.invalid/orders`;
  }
}

/** A random-looking value of `length` characters that carries the value marker. */
export function fixtureSecret(prng: Prng, length: number): string {
  return SYNTHETIC_VALUE_MARKER + mixed(prng, length - SYNTHETIC_VALUE_MARKER.length);
}

/** The body of a private key block: lines of 64 characters. The first carries the value marker. */
export function fixtureKeyMaterial(prng: Prng, lines = 3): string[] {
  const out = [fixtureSecret(prng, 64)];
  for (let i = 1; i < lines; i++) out.push(mixed(prng, 64));
  return out;
}

/** `length` lower-case hexadecimal characters. Used for identifiers and digests, not secrets. */
export function fixtureHex(prng: Prng, length: number): string {
  return prng.chars('0123456789abcdef', length);
}

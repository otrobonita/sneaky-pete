// Ed25519 over the canonical JSON of scope tokens and reports (specification, sections 2.4 and 9.1).
// Keys and signatures travel as base64url. A public key is the raw 32-byte Ed25519 key.

import { createPrivateKey, createPublicKey, sign, verify, type KeyObject } from 'node:crypto';

// RFC 8410 prefixes, DER: an Ed25519 private key with its 32-byte seed, and its public key.
const PRIVATE_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');
const PUBLIC_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

/** A private key from its 32-byte seed (RFC 8410). */
export function privateKeyFromSeed(seed: Uint8Array): KeyObject {
  if (seed.length !== 32) throw new RangeError('An Ed25519 seed is 32 bytes.');
  return createPrivateKey({
    key: Buffer.concat([PRIVATE_PREFIX, Buffer.from(seed)]),
    format: 'der',
    type: 'pkcs8',
  });
}

/** The raw 32-byte public key of a private key, base64url. */
export function publicKeyOf(privateKey: KeyObject): string {
  const der = createPublicKey(privateKey).export({ format: 'der', type: 'spki' }) as Buffer;
  return der.subarray(PUBLIC_PREFIX.length).toString('base64url');
}

/** An Ed25519 signature over the bytes of a string (UTF-8), base64url. */
export function signEd25519(message: string, privateKey: KeyObject): string {
  return sign(null, Buffer.from(message, 'utf8'), privateKey).toString('base64url');
}

export function isEd25519PublicKey(text: string): boolean {
  const raw = Buffer.from(text, 'base64url');
  return raw.length === 32 && raw.toString('base64url') === text;
}

export function isEd25519Signature(text: string): boolean {
  const raw = Buffer.from(text, 'base64url');
  return raw.length === 64 && raw.toString('base64url') === text;
}

/** Checks an Ed25519 signature over the bytes of a string (UTF-8). Never throws. */
export function verifyEd25519(message: string, signature: string, publicKey: string): boolean {
  try {
    if (!isEd25519PublicKey(publicKey) || !isEd25519Signature(signature)) return false;
    const key = createPublicKey({
      key: Buffer.concat([PUBLIC_PREFIX, Buffer.from(publicKey, 'base64url')]),
      format: 'der',
      type: 'spki',
    });
    return verify(null, Buffer.from(message, 'utf8'), key, Buffer.from(signature, 'base64url'));
  } catch {
    return false;
  }
}

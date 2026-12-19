// Loads the content that ships with the engine: the catalog and the recall matrix.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateCatalog } from '../core/catalog.js';
import { validateRecallMatrix } from '../core/recall-matrix.js';
import type { Catalog, RecallMatrix } from '../core/types.js';

export const CATALOG_FILE = 'catalog/sneaky-pete-50.json';
export const RECALL_MATRIX_FILE = 'bench/recall-matrix.json';

/** Content that is missing or does not validate. A run that needs it is refused. */
export class ContentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ContentError';
  }
}

/** The folder that holds the catalog and the recall matrix: the root of the package. */
export function packageRoot(): string {
  // This module is compiled to <root>/dist/src/content/load.js.
  return fileURLToPath(new URL('../../../', import.meta.url));
}

function readText(root: string, name: string): string {
  try {
    return readFileSync(join(root, name), 'utf8');
  } catch {
    throw new ContentError(`${name} is missing.`);
  }
}

function parseJson(text: string, name: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ContentError(`${name} is not valid JSON.`);
  }
}

/** Parses and validates the text of a catalog file. */
export function parseCatalog(text: string): Catalog {
  const value = parseJson(text, CATALOG_FILE);
  const errors = validateCatalog(value);
  if (errors.length > 0) {
    throw new ContentError(`${CATALOG_FILE} does not validate: ${errors.join(' ')}`);
  }
  return value as Catalog;
}

export function loadCatalog(root: string = packageRoot()): Catalog {
  return parseCatalog(readText(root, CATALOG_FILE));
}

/** Parses and validates the text of a recall matrix file. */
export function parseRecallMatrix(text: string): RecallMatrix {
  const value = parseJson(text, RECALL_MATRIX_FILE);
  const errors = validateRecallMatrix(value);
  if (errors.length > 0) {
    throw new ContentError(`${RECALL_MATRIX_FILE} does not validate: ${errors.join(' ')}`);
  }
  return value as RecallMatrix;
}

export function loadRecallMatrix(root: string = packageRoot()): RecallMatrix {
  return parseRecallMatrix(readText(root, RECALL_MATRIX_FILE));
}

/** The version of the engine, from its package file. */
export function readEngineVersion(root: string = packageRoot()): string {
  const value = parseJson(readText(root, 'package.json'), 'package.json');
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ContentError('package.json holds no version.');
  }
  const version: unknown = (value as Record<string, unknown>)['version'];
  if (typeof version !== 'string') throw new ContentError('package.json holds no version.');
  return version;
}

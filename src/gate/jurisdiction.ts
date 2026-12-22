// The jurisdiction pack of section 2.5 and its schema. The pack is data; the schema is
// `jurisdictions/pack.schema.json`, duplicated here so the checker needs no file read.

import type { SchemaNode } from './schema.js';
import { validateSchema } from './schema.js';

export const JURISDICTION_PACK_SCHEMA: SchemaNode = {
  type: 'object',
  additionalProperties: false,
  required: [
    'version',
    'country',
    'packVersion',
    'reviewedBy',
    'lanesAllowed',
    'authorization',
    'evidenceRetentionDays',
    'reporting',
    'notes',
    'sources',
  ],
  properties: {
    version: { type: 'string', const: 'sneaky-pete.jurisdiction.v1' },
    country: { type: 'string', pattern: '^[A-Z]{2}$' },
    packVersion: { type: 'string', minLength: 1 },
    reviewedBy: { type: 'string', minLength: 1 },
    lanesAllowed: {
      type: 'array',
      uniqueItems: true,
      items: { type: 'integer', enum: [0, 1, 2] },
    },
    authorization: {
      type: 'object',
      additionalProperties: false,
      required: ['requiredFields', 'controlProofRequired', 'maxValidityDays'],
      properties: {
        requiredFields: { type: 'array', items: { type: 'string', minLength: 1 } },
        controlProofRequired: { type: 'boolean' },
        maxValidityDays: { type: 'integer', minimum: 1 },
      },
    },
    evidenceRetentionDays: { type: 'integer', minimum: 0 },
    reporting: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['duty', 'to', 'withinHours'],
        properties: {
          duty: { type: 'string', minLength: 1 },
          to: { type: 'string', minLength: 1 },
          withinHours: { type: 'integer', minimum: 0 },
        },
      },
    },
    notes: { type: 'array', items: { type: 'string' } },
    sources: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'url'],
        properties: {
          title: { type: 'string', minLength: 1 },
          url: { type: 'string', minLength: 1 },
        },
      },
    },
  },
};

/** Problems of a jurisdiction pack against the pack schema. An empty list is valid. */
export function validateJurisdictionPack(pack: unknown): string[] {
  return validateSchema(JURISDICTION_PACK_SCHEMA, pack);
}

/** True for the literal unreviewed marker, including case and surrounding whitespace. */
export function isUnreviewedReviewer(reviewedBy: string): boolean {
  return reviewedBy.trim().toLowerCase() === 'unreviewed';
}

/** The literal rule of section 2.5: a pack marked unreviewed can never allow lane 2. */
export function packAllowsLane(pack: { lanesAllowed: number[]; reviewedBy: string }, lane: number): boolean {
  if (!pack.lanesAllowed.includes(lane)) return false;
  if (lane === 2 && isUnreviewedReviewer(pack.reviewedBy)) return false;
  return true;
}

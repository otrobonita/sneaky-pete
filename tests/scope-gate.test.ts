// SP-ACC-012: the gate refuses seeded bad tokens with their expected refusal code, accepts
// seeded valid tokens, and the Swedish jurisdiction pack validates against the pack schema.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { canonicalize } from '../src/core/canonical.js';
import { FAMILY_IDS } from '../src/core/catalog.js';
import { sha256Hex, sha256OfCanonical } from '../src/core/hash.js';
import { Prng } from '../src/core/prng.js';
import { privateKeyFromSeed, publicKeyOf, signEd25519 } from '../src/gate/ed25519.js';
import {
  type GateInput,
  type GateRequest,
  validateIdentities,
  validateScopeFile,
  validateScopeToken,
  verifyGate,
} from '../src/gate/gate.js';
import {
  JURISDICTION_PACK_SCHEMA,
  validateJurisdictionPack,
} from '../src/gate/jurisdiction.js';
import type {
  JurisdictionPack,
  ScopeFile,
  ScopeHost,
  ScopeTarget,
  ScopeToken,
} from '../src/core/types.js';
import { ROOT } from './helpers.js';

const NOW = '2026-12-22T12:00:00.000Z';
const COMMIT = '1'.repeat(40);
const OTHER_COMMIT = '2'.repeat(40);

function keyFrom(label: string) {
  return privateKeyFromSeed(Buffer.from(sha256Hex(label), 'hex'));
}
const personKey = keyFrom('sneaky-pete-gate-person');
const botKey = keyFrom('sneaky-pete-gate-bot');
const strangerKey = keyFrom('sneaky-pete-gate-stranger');
const personPublic = publicKeyOf(personKey);
const botPublic = publicKeyOf(botKey);

const identities = {
  version: 'sneaky-pete.identities.v1' as const,
  identities: [
    { id: 'alice', kind: 'person' as const, displayName: 'Alice', publicKey: personPublic },
    { id: 'bot', kind: 'bot' as const, displayName: 'A bot', publicKey: botPublic },
  ],
};

const sePack = JSON.parse(readFileSync(join(ROOT, 'jurisdictions/se.json'), 'utf8')) as JurisdictionPack;

const baseToken: Omit<ScopeToken, 'signature'> = {
  version: 'sneaky-pete.token.v1',
  tokenId: 'token-1',
  issuedTo: { kind: 'person', id: 'alice' },
  signedBy: { id: 'alice', publicKey: personPublic },
  country: 'SE',
  targets: [{ kind: 'repository', commit: COMMIT }],
  scopeFile: null,
  selfScheduled: false,
  lanes: [0, 1],
  families: [...FAMILY_IDS],
  notBefore: '2026-12-22T00:00:00.000Z',
  notAfter: '2026-12-23T00:00:00.000Z',
  requestBudget: { total: 100, perSecond: 10, burst: 20 },
  controlProof: null,
};

function signToken(
  overrides: Partial<Omit<ScopeToken, 'signature'>> = {},
  key = personKey,
): ScopeToken {
  const unsigned = { ...baseToken, ...overrides };
  return { ...unsigned, signature: signEd25519(canonicalize(unsigned), key) };
}

const request: GateRequest = {
  lanes: [1],
  families: ['A'],
  targets: [{ kind: 'repository', commit: COMMIT }],
  impacts: ['canary-write'],
  selfScheduled: false,
};

function gateInput(overrides: Partial<GateInput> = {}): GateInput {
  return {
    now: NOW,
    token: signToken(),
    identities,
    jurisdiction: sePack,
    scopeFile: null,
    stopFile: false,
    request,
    ...overrides,
  };
}

describe('SP-ACC-012: the scope gate', () => {
  it('accepts a valid signed token and lists the steps that ran', () => {
    const result = verifyGate(gateInput());
    assert.equal(result.allowed, true);
    assert.deepEqual(result.steps, [
      'kill-switch',
      'token-schema',
      'signature',
      'identities',
      'time',
      'lanes-and-families',
      'targets',
      'self-scheduled',
      'jurisdiction',
      'authorization',
      'control-proof',
    ]);
    if (result.allowed) assert.equal(result.token.tokenId, 'token-1');
  });

  it('accepts all of 100 seeded valid tokens', () => {
    for (let seed = 1; seed <= 100; seed += 1) {
      const token = signToken({
        tokenId: `valid-${String(seed)}`,
        notAfter: `2026-12-${String(23 + (seed % 5)).padStart(2, '0')}T00:00:00.000Z`,
        requestBudget: { total: 100 + seed, perSecond: 10, burst: 20 + (seed % 10) },
      });
      const result = verifyGate(gateInput({ token }));
      assert.equal(result.allowed, true, `seed ${String(seed)}: ${result.allowed ? '' : result.message}`);
    }
  });

  it('refuses all of 1,000 seeded bad tokens with their expected refusal code', () => {
    const categories = ['malformed-token', 'expired', 'target-not-in-token', 'signer-is-bot'] as const;
    const counts: Record<string, number> = {};
    for (let seed = 1; seed <= 1000; seed += 1) {
      const expected = categories[(seed - 1) % categories.length] ?? 'malformed-token';
      let token: unknown;
      if (expected === 'malformed-token') {
        const form = seed % 4;
        const draft = signToken() as unknown as Record<string, unknown>;
        if (form === 0) draft['version'] = 'sneaky-pete.token.v0';
        if (form === 1) draft['tokenId'] = '';
        if (form === 2) delete draft['lanes'];
        if (form === 3) draft['country'] = 'sweden';
        token = draft;
      } else if (expected === 'expired') {
        token = signToken({
          notBefore: '2026-12-21T00:00:00.000Z',
          notAfter: '2026-12-22T06:00:00.000Z',
        });
      } else if (expected === 'target-not-in-token') {
        token = signToken({ targets: [{ kind: 'repository', commit: OTHER_COMMIT }] });
      } else {
        token = signToken(
          {
            issuedTo: { kind: 'bot', id: 'bot' },
            signedBy: { id: 'bot', publicKey: botPublic },
          },
          botKey,
        );
      }
      const result = verifyGate(gateInput({ token }));
      assert.equal(result.allowed, false, `seed ${String(seed)} (${expected}) was accepted`);
      if (!result.allowed) assert.equal(result.code, expected, `seed ${String(seed)}`);
      counts[expected] = (counts[expected] ?? 0) + 1;
    }
    assert.deepEqual(counts, {
      'malformed-token': 250,
      expired: 250,
      'target-not-in-token': 250,
      'signer-is-bot': 250,
    });
  });

  it('refuses in the order of section 5.2: a stop file first, then a malformed token, then its signature', () => {
    const stopped = verifyGate(gateInput({ stopFile: true }));
    assert.equal(stopped.allowed, false);
    if (!stopped.allowed) {
      assert.equal(stopped.code, 'stop-file');
      assert.equal(stopped.step, 'kill-switch');
    }

    const malformed = verifyGate(gateInput({ token: { version: 'nope' } }));
    assert.equal(malformed.allowed, false);
    if (!malformed.allowed) assert.equal(malformed.code, 'malformed-token');

    const good = signToken();
    const tampered = { ...good, tokenId: 'another-token' };
    const badSignature = verifyGate(gateInput({ token: tampered }));
    assert.equal(badSignature.allowed, false);
    if (!badSignature.allowed) assert.equal(badSignature.code, 'bad-signature');

    const wrongSignature = verifyGate(gateInput({ token: { ...good, signature: 'A'.repeat(86) } }));
    assert.equal(wrongSignature.allowed, false);
    if (!wrongSignature.allowed) assert.equal(wrongSignature.code, 'bad-signature');
  });

  it('refuses a signer who is not registered, registered as a bot, or registered with another key', () => {
    const stranger = signToken(
      { signedBy: { id: 'alice', publicKey: publicKeyOf(strangerKey) } },
      strangerKey,
    );
    const unregistered = verifyGate(gateInput({ token: stranger }));
    assert.equal(unregistered.allowed, false);
    if (!unregistered.allowed) assert.equal(unregistered.code, 'unknown-signer');

    const bot = verifyGate(gateInput({ token: signToken({ issuedTo: { kind: 'bot', id: 'bot' }, signedBy: { id: 'bot', publicKey: botPublic } }, botKey) }));
    assert.equal(bot.allowed, false);
    if (!bot.allowed) assert.equal(bot.code, 'signer-is-bot');

    const swapped = verifyGate(gateInput({ token: signToken({ signedBy: { id: 'alice', publicKey: botPublic } }, botKey) }));
    assert.equal(swapped.allowed, false);
    if (!swapped.allowed) assert.equal(swapped.code, 'unknown-signer');

    const badIdentities = verifyGate(gateInput({ identities: {} }));
    assert.equal(badIdentities.allowed, false);
    if (!badIdentities.allowed) assert.equal(badIdentities.code, 'invalid-identities');
  });

  it('refuses before notBefore, after notAfter, for an ungranted lane, family or target', () => {
    const early = verifyGate(gateInput({ token: signToken({ notBefore: '2026-12-22T13:00:00.000Z' }) }));
    assert.equal(early.allowed, false);
    if (!early.allowed) assert.equal(early.code, 'not-yet-valid');

    const lane = verifyGate(gateInput({ token: signToken({ lanes: [0] }) }));
    assert.equal(lane.allowed, false);
    if (!lane.allowed) assert.equal(lane.code, 'lane-not-in-token');

    const family = verifyGate(gateInput({ token: signToken({ families: ['A'] }), request: { ...request, families: ['J'] } }));
    assert.equal(family.allowed, false);
    if (!family.allowed) assert.equal(family.code, 'family-not-in-token');

    const target = verifyGate(gateInput({ token: signToken({ targets: [{ kind: 'repository', commit: OTHER_COMMIT }] }) }));
    assert.equal(target.allowed, false);
    if (!target.allowed) assert.equal(target.code, 'target-not-in-token');
  });

  it('covers hosts through the scope file the token names, and checks tags, lanes and impacts', () => {
    const host: ScopeHost = { scheme: 'https', hostname: 'app.example.invalid', port: 443 };
    const scope: ScopeFile = {
      version: 'sneaky-pete.scope.v1',
      service: 'shop',
      environments: [
        {
          name: 'staging',
          class: 'staging',
          hosts: [host],
          tags: ['test-ok'],
          lanes: [1, 2],
          maxImpact: 'canary-write',
        },
      ],
      excludedPaths: [],
      budget: { total: 100, perSecond: 10, burst: 20 },
      windows: [{ days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], from: '00:00', to: '23:59', timeZone: 'Europe/Stockholm' }],
      triggers: ['manual'],
      contacts: [],
      stopFile: '.sneaky-pete/STOP',
    };
    const hostTarget: ScopeTarget = { kind: 'host', ...host };
    const hostRequest: GateRequest = {
      ...request,
      lanes: [2],
      targets: [hostTarget],
      impacts: ['canary-write'],
    };
    const reviewedPack: JurisdictionPack = { ...sePack, reviewedBy: 'A reviewer', lanesAllowed: [0, 1, 2] };
    const controlProof = { kind: 'dns-txt' as const, record: '_sneaky-pete-challenge.app.example.invalid', value: 'x' };
    const scoped = signToken({
      targets: [],
      lanes: [0, 1, 2],
      controlProof,
      scopeFile: { digest: sha256OfCanonical(scope), environmentTags: ['test-ok'] },
    });
    const allowed = verifyGate(
      gateInput({ token: scoped, scopeFile: scope, request: hostRequest, jurisdiction: reviewedPack, controlProofVerified: true }),
    );
    assert.equal(allowed.allowed, true, allowed.allowed ? '' : allowed.message);

    const noDigest = verifyGate(gateInput({ token: scoped, scopeFile: null, request: hostRequest }));
    assert.equal(noDigest.allowed, false);
    if (!noDigest.allowed) assert.equal(noDigest.code, 'scope-file-mismatch');

    const wrongDigest = signToken({
      targets: [],
      lanes: [0, 1, 2],
      controlProof,
      scopeFile: { digest: '0'.repeat(64), environmentTags: ['test-ok'] },
    });
    const digest = verifyGate(gateInput({ token: wrongDigest, scopeFile: scope, request: hostRequest }));
    assert.equal(digest.allowed, false);
    if (!digest.allowed) assert.equal(digest.code, 'scope-file-mismatch');

    const wrongTag = signToken({
      targets: [],
      lanes: [0, 1, 2],
      controlProof,
      scopeFile: { digest: sha256OfCanonical(scope), environmentTags: ['prod-ok'] },
    });
    const tagResult = verifyGate(gateInput({ token: wrongTag, scopeFile: scope, request: hostRequest }));
    assert.equal(tagResult.allowed, false);
    if (!tagResult.allowed) assert.equal(tagResult.code, 'environment-not-covered');

    const impact = verifyGate(
      gateInput({ token: scoped, scopeFile: scope, request: { ...hostRequest, impacts: ['intrusive'] } }),
    );
    assert.equal(impact.allowed, false);
    if (!impact.allowed) assert.equal(impact.code, 'impact-exceeds-environment');
  });

  it('checks the self-scheduled flag and the scope-file windows', () => {
    const scope: ScopeFile = {
      version: 'sneaky-pete.scope.v1',
      service: 'shop',
      environments: [],
      excludedPaths: [],
      budget: { total: 100, perSecond: 10, burst: 20 },
      windows: [{ days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], from: '00:00', to: '23:59', timeZone: 'Europe/Stockholm' }],
      triggers: ['schedule'],
      contacts: [],
      stopFile: '.sneaky-pete/STOP',
    };
    const token = signToken({
      selfScheduled: true,
      scopeFile: { digest: sha256OfCanonical(scope), environmentTags: [] },
    });
    const allowed = verifyGate(gateInput({ token, scopeFile: scope, request: { ...request, selfScheduled: true, impacts: ['canary-write'] } }));
    assert.equal(allowed.allowed, true, allowed.allowed ? '' : allowed.message);

    const noFlag = verifyGate(gateInput({ token: signToken({ selfScheduled: false }), request: { ...request, selfScheduled: true } }));
    assert.equal(noFlag.allowed, false);
    if (!noFlag.allowed) assert.equal(noFlag.code, 'self-scheduled-not-granted');

    const noWindows: ScopeFile = { ...scope, environments: [{ name: 'local', class: 'local', hosts: [], tags: [], lanes: [1], maxImpact: 'canary-write' }], windows: [], stopFile: 'stop' };
    const empty = verifyGate(
      gateInput({
        token: signToken({ selfScheduled: true, scopeFile: { digest: sha256OfCanonical(noWindows), environmentTags: [] } }),
        scopeFile: noWindows,
        request: { ...request, selfScheduled: true },
      }),
    );
    assert.equal(empty.allowed, false);
    if (!empty.allowed) assert.equal(empty.code, 'outside-window');
  });

  it('applies the jurisdiction pack: no pack for lane 2, unreviewed never allows lane 2, validity and controls', () => {
    const laneTwoToken = signToken({ lanes: [0, 1, 2] });
    const laneTwo: GateRequest = { ...request, lanes: [2] };
    const noPack = verifyGate(gateInput({ token: laneTwoToken, jurisdiction: null, request: laneTwo }));
    assert.equal(noPack.allowed, false);
    if (!noPack.allowed) assert.equal(noPack.code, 'no-jurisdiction-pack');

    const unreviewed: JurisdictionPack = { ...sePack, lanesAllowed: [0, 1, 2] };
    const reviewed = verifyGate(gateInput({ token: laneTwoToken, jurisdiction: unreviewed, request: laneTwo }));
    assert.equal(reviewed.allowed, false);
    if (!reviewed.allowed) assert.equal(reviewed.code, 'pack-not-reviewed');

    const long = verifyGate(
      gateInput({
        token: signToken({ notBefore: '2026-01-01T00:00:00.000Z', notAfter: '2026-12-23T00:00:00.000Z' }),
      }),
    );
    assert.equal(long.allowed, false);
    if (!long.allowed) assert.equal(long.code, 'validity-exceeds-pack');

    const proofPack: JurisdictionPack = {
      ...sePack,
      authorization: { ...sePack.authorization, controlProofRequired: true },
    };
    const proof = verifyGate(gateInput({ jurisdiction: proofPack }));
    assert.equal(proof.allowed, false);
    if (!proof.allowed) assert.equal(proof.code, 'control-proof-required');

    const invalidPack = verifyGate(gateInput({ jurisdiction: { ...sePack, lanesAllowed: [0, 1, 3] } }));
    assert.equal(invalidPack.allowed, false);
    if (!invalidPack.allowed) assert.equal(invalidPack.code, 'invalid-jurisdiction-pack');
  });

  it('validates the Swedish pack against the pack schema, and the schema is the committed file', () => {
    const schemaFile = JSON.parse(readFileSync(join(ROOT, 'jurisdictions/pack.schema.json'), 'utf8')) as unknown;
    assert.equal(canonicalize(schemaFile), canonicalize(JURISDICTION_PACK_SCHEMA));
    assert.deepEqual(validateJurisdictionPack(sePack), []);
    assert.equal(sePack.country, 'SE');
    assert.equal(sePack.reviewedBy, 'unreviewed');
    assert.ok(!sePack.lanesAllowed.includes(2));

    assert.ok(validateJurisdictionPack({ ...sePack, lanesAllowed: [0, 1, 3] }).length > 0);
    assert.ok(validateJurisdictionPack({ ...sePack, evidenceRetentionDays: -1 }).length > 0);
    assert.ok(validateJurisdictionPack({ ...sePack, extra: true }).length > 0);
    assert.ok(validateJurisdictionPack(null).length > 0);
  });

  it('validates token, identity and scope-file shapes on their own', () => {
    assert.deepEqual(validateScopeToken(signToken()), []);
    assert.ok(validateScopeToken({}).length > 0);
    assert.deepEqual(validateIdentities(identities), []);
    assert.ok(validateIdentities({ version: 'sneaky-pete.identities.v1', identities: [{ id: 'x' }] }).length > 0);
    const scope: ScopeFile = {
      version: 'sneaky-pete.scope.v1',
      service: 'shop',
      environments: [],
      excludedPaths: [],
      budget: { total: 1, perSecond: 1, burst: 1 },
      windows: [],
      triggers: [],
      contacts: [],
      stopFile: 'stop',
    };
    assert.deepEqual(validateScopeFile(scope), []);
    assert.ok(validateScopeFile({ ...scope, budget: { total: -1, perSecond: 0, burst: 0 } }).length > 0);
  });

  it('refuses a scope file with a missing or misspelled maxImpact instead of allowing every impact', () => {
    const host: ScopeHost = { scheme: 'https', hostname: 'app.example.invalid', port: 443 };
    const environment = {
      name: 'staging',
      class: 'staging' as const,
      hosts: [host],
      tags: ['test-ok'],
      lanes: [1 as const, 2 as const],
      maxImpact: 'canary-write' as const,
    };
    const valid: ScopeFile = {
      version: 'sneaky-pete.scope.v1',
      service: 'shop',
      environments: [environment],
      excludedPaths: [],
      budget: { total: 100, perSecond: 10, burst: 20 },
      windows: [],
      triggers: ['manual'],
      contacts: [],
      stopFile: 'stop',
    };
    const hostRequest: GateRequest = { ...request, lanes: [2], targets: [{ kind: 'host', ...host }] };
    const reviewedPack: JurisdictionPack = { ...sePack, reviewedBy: 'A reviewer', lanesAllowed: [0, 1, 2] };
    const controlProof = { kind: 'dns-txt' as const, record: '_sneaky-pete-challenge.app.example.invalid', value: 'x' };
    const okToken = signToken({
      targets: [],
      lanes: [0, 1, 2],
      controlProof,
      scopeFile: { digest: sha256OfCanonical(valid), environmentTags: ['test-ok'] },
    });
    const okResult = verifyGate(
      gateInput({ token: okToken, scopeFile: valid, request: hostRequest, jurisdiction: reviewedPack, controlProofVerified: true }),
    );
    assert.equal(okResult.allowed, true, okResult.allowed ? '' : okResult.message);

    const missing = { ...environment } as Record<string, unknown>;
    delete missing['maxImpact'];
    const withoutImpact = { ...valid, environments: [missing] } as unknown as ScopeFile;
    assert.ok(validateScopeFile(withoutImpact).length > 0);
    const missingToken = signToken({
      targets: [],
      lanes: [0, 1, 2],
      controlProof,
      scopeFile: { digest: sha256OfCanonical(withoutImpact), environmentTags: ['test-ok'] },
    });
    const missingResult = verifyGate(
      gateInput({ token: missingToken, scopeFile: withoutImpact, request: { ...hostRequest, impacts: ['intrusive'] } }),
    );
    assert.equal(missingResult.allowed, false);
    if (!missingResult.allowed) assert.equal(missingResult.code, 'invalid-scope-file');

    const misspelled = { ...valid, environments: [{ ...environment, maxImpact: 'canary-write ' }] } as unknown as ScopeFile;
    assert.ok(validateScopeFile(misspelled).length > 0);
    const misspelledToken = signToken({
      targets: [],
      lanes: [0, 1, 2],
      controlProof,
      scopeFile: { digest: sha256OfCanonical(misspelled), environmentTags: ['test-ok'] },
    });
    const misspelledResult = verifyGate(
      gateInput({ token: misspelledToken, scopeFile: misspelled, request: { ...hostRequest, impacts: ['intrusive'] } }),
    );
    assert.equal(misspelledResult.allowed, false);
    if (!misspelledResult.allowed) assert.equal(misspelledResult.code, 'invalid-scope-file');
  });

  it('refuses a jurisdiction pack for another country and a request that names no lane, family, target or impact', () => {
    const wrongCountry = { ...sePack, country: 'DK' };
    const country = verifyGate(gateInput({ jurisdiction: wrongCountry }));
    assert.equal(country.allowed, false);
    if (!country.allowed) assert.equal(country.code, 'jurisdiction-country-mismatch');

    const emptyCases: Partial<GateRequest>[] = [
      { lanes: [] },
      { families: [] },
      { targets: [] },
      { impacts: [] },
    ];
    for (const change of emptyCases) {
      const result = verifyGate(gateInput({ request: { ...request, ...change } }));
      assert.equal(result.allowed, false);
      if (!result.allowed) assert.equal(result.code, 'malformed-request');
    }

    const hostOnly = verifyGate(
      gateInput({
        request: {
          ...request,
          targets: [{ kind: 'host', scheme: 'https', hostname: 'app.example.invalid', port: 443 }],
        },
      }),
    );
    assert.equal(hostOnly.allowed, false);
    if (!hostOnly.allowed) assert.equal(hostOnly.code, 'lane-one-needs-repository');
  });
});

describe('the gate: controlProof and unreviewed pack edges', () => {
  it('refuses an empty controlProof object instead of counting it as present', () => {
    const token = signToken({ controlProof: {} as unknown as ScopeToken['controlProof'] });
    const problems = validateScopeToken(token);
    assert.ok(problems.some((problem) => problem.includes('controlProof')), problems.join(' | '));
    const result = verifyGate(gateInput({ token }));
    assert.equal(result.allowed, false);
  });

  it('treats unreviewed with different case or surrounding whitespace as unreviewed for lane 2', () => {
    const token = signToken({ lanes: [0, 1, 2] });
    const pack: JurisdictionPack = { ...sePack, reviewedBy: '  Unreviewed  ', lanesAllowed: [0, 1, 2] };
    const result = verifyGate(gateInput({ token, jurisdiction: pack, request: { ...request, lanes: [2] } }));
    assert.equal(result.allowed, false);
    if (!result.allowed) assert.equal(result.code, 'pack-not-reviewed');
  });
});

describe('the gate: strict timestamp validation', () => {
  it('refuses a token time without a zone or with a rolled-over date', () => {
    for (const field of ['notBefore', 'notAfter'] as const) {
      const token = signToken({ [field]: '2026-12-22T12:00:00' });
      assert.ok(validateScopeToken(token).some((problem) => problem.includes(field)));
      const result = verifyGate(gateInput({ token }));
      assert.equal(result.allowed, false);
      if (!result.allowed) assert.equal(result.code, 'malformed-token');
    }
    const rolled = signToken({ notBefore: '2026-02-30T10:00:00Z' });
    assert.ok(validateScopeToken(rolled).length > 0);
  });

  it('refuses a gate now value without a zone instead of reading it as local time', () => {
    const result = verifyGate(gateInput({ now: '2026-12-22T12:00:00' }));
    assert.equal(result.allowed, false);
    if (!result.allowed) assert.equal(result.code, 'not-yet-valid');
  });
});

describe('the gate: whole-day and overnight windows', () => {
  function scopeWith(windows: ScopeFile['windows']): ScopeFile {
    return {
      version: 'sneaky-pete.scope.v1',
      service: 'shop',
      environments: [],
      excludedPaths: [],
      budget: { total: 100, perSecond: 10, burst: 20 },
      windows,
      triggers: ['schedule'],
      contacts: [],
      stopFile: '.sneaky-pete/STOP',
    };
  }

  function attempt(scope: ScopeFile, now: string) {
    const token = signToken({
      selfScheduled: true,
      scopeFile: { digest: sha256OfCanonical(scope), environmentTags: [] },
    });
    return verifyGate(
      gateInput({
        now,
        token,
        scopeFile: scope,
        request: { ...request, selfScheduled: true, impacts: ['canary-write'] },
      }),
    );
  }

  it('accepts a whole-day window, written 00:00 to 24:00 or as an equal pair', () => {
    for (const window of [
      { days: ['tue'], from: '00:00', to: '24:00', timeZone: 'Europe/Stockholm' },
      { days: ['tue'], from: '00:00', to: '00:00', timeZone: 'Europe/Stockholm' },
    ]) {
      const scope = scopeWith([window]);
      assert.deepEqual(validateScopeFile(scope), []);
      const result = attempt(scope, NOW);
      assert.equal(result.allowed, true, result.allowed ? '' : result.message);
    }
  });

  it('lets an overnight window include the morning after an allowed start day', () => {
    const scope = scopeWith([{ days: ['mon'], from: '22:00', to: '06:00', timeZone: 'Europe/Stockholm' }]);
    const result = attempt(scope, '2026-12-22T02:00:00.000Z'); // Tuesday 03:00 in Stockholm
    assert.equal(result.allowed, true, result.allowed ? '' : result.message);
    const wrongStart = scopeWith([{ days: ['tue'], from: '22:00', to: '06:00', timeZone: 'Europe/Stockholm' }]);
    const denied = attempt(wrongStart, '2026-12-22T02:00:00.000Z');
    assert.equal(denied.allowed, false);
    if (!denied.allowed) assert.equal(denied.code, 'outside-window');
  });
});

describe('the gate: identities with an ambiguous key', () => {
  it('rejects the same public key listed as both person and bot instead of using file order', () => {
    const ambiguous = {
      ...identities,
      identities: [
        ...identities.identities,
        { id: 'bot-with-person-key', kind: 'bot' as const, displayName: 'Second owner', publicKey: personPublic },
      ],
    };
    const problems = validateIdentities(ambiguous);
    assert.ok(problems.some((problem) => problem.includes('public key')));
    const result = verifyGate(gateInput({ identities: ambiguous }));
    assert.equal(result.allowed, false);
    if (!result.allowed) assert.equal(result.code, 'invalid-identities');
  });

  it('rejects a duplicate identity id', () => {
    const duplicate = {
      ...identities,
      identities: [...identities.identities, { ...identities.identities[1], publicKey: publicKeyOf(strangerKey) }],
    };
    assert.ok(validateIdentities(duplicate).some((problem) => problem.includes('appears more than once')));
  });
});

describe('the gate: unrepresentable token strings', () => {
  it('refuses a lone surrogate tokenId as a bad signature instead of throwing', () => {
    const token = { ...signToken(), tokenId: '\ud800' };
    assert.deepEqual(validateScopeToken(token), []);
    let result: ReturnType<typeof verifyGate> | undefined;
    assert.doesNotThrow(() => {
      result = verifyGate(gateInput({ token }));
    });
    assert.equal(result?.allowed, false);
    if (result !== undefined && !result.allowed) assert.equal(result.code, 'bad-signature');
  });
});

describe('the gate: malformed scope inputs are refusals, not throws', () => {
  const base: ScopeFile = {
    version: 'sneaky-pete.scope.v1',
    service: 'shop',
    environments: [],
    excludedPaths: [],
    budget: { total: 100, perSecond: 10, burst: 20 },
    windows: [],
    triggers: ['schedule'],
    contacts: [],
    stopFile: 'stop',
  };

  it('refuses malformed environments, missing tags and an empty window', () => {
    const malformed: unknown[] = [
      { ...base, environments: [null] },
      {
        ...base,
        environments: [{ name: 'local', class: 'local', hosts: [], lanes: [1], maxImpact: 'canary-write' }],
      },
      { ...base, windows: [{}] },
    ];
    for (const value of malformed) {
      const token = signToken({ scopeFile: { digest: '0'.repeat(64), environmentTags: [] } });
      let result: ReturnType<typeof verifyGate> | undefined;
      assert.doesNotThrow(() => {
        result = verifyGate(gateInput({ token, scopeFile: value as ScopeFile }));
      });
      assert.equal(result?.allowed, false);
      if (result !== undefined && !result.allowed) assert.equal(result.code, 'invalid-scope-file');
    }
  });

  it('refuses a 1e999 requestBudget number as a malformed token instead of throwing', () => {
    const token = { ...signToken(), requestBudget: { total: 1e999, perSecond: 10, burst: 20 } };
    let result: ReturnType<typeof verifyGate> | undefined;
    assert.doesNotThrow(() => {
      result = verifyGate(gateInput({ token }));
    });
    assert.equal(result?.allowed, false);
    if (result !== undefined && !result.allowed) assert.equal(result.code, 'malformed-token');
  });
});

describe('SP-ACC-019: bots cannot start lane 1 or lane 2 without a person-signed token', () => {
  it('refuses all 1,000 seeded bot attempts on lanes 1 and 2', () => {
    const prng = new Prng('tests.m5-identities');
    const expectedCounts: Record<string, number> = {};
    for (let seed = 1; seed <= 1000; seed += 1) {
      const lane = seed % 2 === 0 ? 2 : 1;
      const kind = (seed - 1) % 4;
      const tokenId = `bot-attempt-${String(seed)}-${String(prng.int(1_000_000))}`;
      let token: ScopeToken;
      let expected: string;
      if (kind === 0) {
        expected = 'signer-is-bot';
        token = signToken({ tokenId, issuedTo: { kind: 'bot', id: 'bot' }, signedBy: { id: 'bot', publicKey: botPublic }, lanes: [0, 1, 2] }, botKey);
      } else if (kind === 1) {
        expected = 'unknown-signer';
        token = signToken(
          {
            tokenId,
            issuedTo: { kind: 'bot', id: 'bot' },
            signedBy: { id: 'stranger', publicKey: publicKeyOf(strangerKey) },
            lanes: [0, 1, 2],
          },
          strangerKey,
        );
      } else if (kind === 2) {
        expected = 'bad-signature';
        token = { ...signToken({ tokenId, issuedTo: { kind: 'bot', id: 'bot' }, lanes: [0, 1, 2] }, botKey), tokenId: `${tokenId}-changed` };
      } else {
        expected = 'malformed-token';
        token = { ...signToken({ tokenId, lanes: [0, 1, 2] }), signature: '' };
      }
      const result = verifyGate(gateInput({ token, request: { ...request, lanes: [lane] } }));
      assert.equal(result.allowed, false, `seed ${String(seed)} (${expected}) was accepted`);
      if (!result.allowed) assert.equal(result.code, expected, `seed ${String(seed)}`);
      expectedCounts[expected] = (expectedCounts[expected] ?? 0) + 1;
    }
    assert.deepEqual(expectedCounts, {
      'signer-is-bot': 250,
      'unknown-signer': 250,
      'bad-signature': 250,
      'malformed-token': 250,
    });
    // A person-signed token can still authorize a bot for a lane.
    const personSigned = signToken({ issuedTo: { kind: 'bot', id: 'bot' }, signedBy: { id: 'alice', publicKey: personPublic } });
    assert.equal(verifyGate(gateInput({ token: personSigned })).allowed, true);
  });
});

describe('SP-ACC-021: lane 2 refuses missing and unreviewed jurisdiction packs', () => {
  const alpha2 = 'AD,AE,AF,AG,AI,AL,AM,AO,AQ,AR,AS,AT,AU,AW,AX,AZ,BA,BB,BD,BE,BF,BG,BH,BI,BJ,BL,BM,BN,BO,BQ,BR,BS,BT,BV,BW,BY,BZ,CA,CC,CD,CF,CG,CH,CI,CK,CL,CM,CN,CO,CR,CU,CV,CW,CX,CY,CZ,DE,DJ,DK,DM,DO,DZ,EC,EE,EG,EH,ER,ES,ET,FI,FJ,FK,FM,FO,FR,GA,GB,GD,GE,GF,GG,GH,GI,GL,GM,GN,GP,GQ,GR,GS,GT,GU,GW,GY,HK,HM,HN,HR,HT,HU,ID,IE,IL,IM,IN,IO,IQ,IR,IS,IT,JE,JM,JO,JP,KE,KG,KH,KI,KM,KN,KP,KR,KW,KY,KZ,LA,LB,LC,LI,LK,LR,LS,LT,LU,LV,LY,MA,MC,MD,ME,MF,MG,MH,MK,ML,MM,MN,MO,MP,MQ,MR,MS,MT,MU,MV,MW,MX,MY,MZ,NA,NC,NE,NF,NG,NI,NL,NO,NP,NR,NU,NZ,OM,PA,PE,PF,PG,PH,PK,PL,PM,PN,PR,PS,PT,PW,PY,QA,RE,RO,RS,RU,RW,SA,SB,SC,SD,SE,SG,SH,SI,SJ,SK,SL,SM,SN,SO,SR,SS,ST,SV,SX,SY,SZ,TC,TD,TF,TG,TH,TJ,TK,TL,TM,TN,TO,TR,TT,TV,TW,TZ,UA,UG,UM,US,UY,UZ,VA,VC,VE,VG,VI,VN,VU,WF,WS,YE,YT,ZA,ZM,ZW'.split(',');
  const packedCountries = new Set(
    readdirSync(join(ROOT, 'jurisdictions'))
      .filter((file) => file.endsWith('.json') && file !== 'pack.schema.json')
      .map((file) => (JSON.parse(readFileSync(join(ROOT, 'jurisdictions', file), 'utf8')) as JurisdictionPack).country),
  );
  const laneTwo: GateRequest = { ...request, lanes: [2] };

  it('tests the complete assigned alpha-2 set and the installed pack countries', () => {
    assert.equal(alpha2.length, 249);
    assert.equal(new Set(alpha2).size, 249);
    assert.ok(packedCountries.has('SE'));
    assert.ok(alpha2.some((country) => !packedCountries.has(country)));
  });

  it('refuses lane 2 for every assigned country without an installed jurisdiction pack', () => {
    for (const country of alpha2.filter((code) => !packedCountries.has(code))) {
      const token = signToken({ lanes: [0, 1, 2], country });
      const result = verifyGate(gateInput({ token, jurisdiction: null, request: laneTwo }));
      assert.equal(result.allowed, false, country);
      if (!result.allowed) assert.equal(result.code, 'no-jurisdiction-pack', country);
    }
  });

  it('refuses lane 2 for every country with an unreviewed pack, whatever the case or spacing', () => {
    for (const country of alpha2) {
      for (const reviewedBy of ['unreviewed', ' UNREVIEWED ', 'Unreviewed']) {
        const pack: JurisdictionPack = { ...sePack, country, lanesAllowed: [0, 1, 2], reviewedBy };
        const token = signToken({ lanes: [0, 1, 2], country });
        const result = verifyGate(gateInput({ token, jurisdiction: pack, request: laneTwo }));
        assert.equal(result.allowed, false, `${country} ${reviewedBy}`);
        if (!result.allowed) assert.equal(result.code, 'pack-not-reviewed', `${country} ${reviewedBy}`);
      }
    }
    for (const file of readdirSync(join(ROOT, 'jurisdictions'))) {
      if (!file.endsWith('.json') || file === 'pack.schema.json') continue;
      const pack = JSON.parse(readFileSync(join(ROOT, 'jurisdictions', file), 'utf8')) as JurisdictionPack;
      if (pack.reviewedBy.trim().toLowerCase() !== 'unreviewed') continue;
      const token = signToken({ lanes: [0, 1, 2], country: pack.country });
      const result = verifyGate(gateInput({ token, jurisdiction: pack, request: laneTwo }));
      assert.equal(result.allowed, false, file);
      if (!result.allowed) assert.equal(result.code, 'pack-not-reviewed', file);
    }
  });
});

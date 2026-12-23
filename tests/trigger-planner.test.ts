// SP-ACC-022 and SP-023: the self-scheduled trigger planner chooses the tier from
// section 5.8, debounces per environment and trigger, and turns invalid events into alerts.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { FAMILY_IDS } from '../src/core/catalog.js';
import type { Catalog, CatalogId, EnvironmentClass, Impact, ScopeEnvironment, ScopeFile, ScopeToken, TriggerKind } from '../src/core/types.js';
import { sha256OfCanonical } from '../src/core/hash.js';
import { Prng } from '../src/core/prng.js';
import { TriggerPlanner, DEBOUNCE_MS } from '../src/planner/planner.js';
import { ROOT } from './helpers.js';

const catalog = JSON.parse(readFileSync(join(ROOT, 'catalog/sneaky-pete-50.json'), 'utf8')) as Catalog;
const ALL_DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const TODAY = Date.UTC(2026, 11, 22, 12, 0);

function environment(name: string, environmentClass: EnvironmentClass, maxImpact: Impact): ScopeEnvironment {
  return {
    name,
    class: environmentClass,
    hosts: [{ scheme: 'https', hostname: `${name}.invalid`, port: 443 }],
    tags: ['test-ok'],
    lanes: [0, 1, 2],
    maxImpact,
  };
}

const environments: ScopeEnvironment[] = [
  environment('local-1', 'local', 'intrusive'),
  environment('ephemeral-1', 'ephemeral', 'canary-write'),
  environment('staging-1', 'staging', 'canary-write'),
  environment('production-1', 'production', 'canary-write'),
];

const scope: ScopeFile = {
  version: 'sneaky-pete.scope.v1',
  service: 'planner-test',
  environments,
  excludedPaths: [],
  budget: { total: 100, perSecond: 10, burst: 20 },
  windows: [{ days: ALL_DAYS, from: '00:00', to: '00:00', timeZone: 'UTC' }],
  triggers: ['commit', 'dependency-change', 'deploy', 'new-environment', 'promotion', 'identity-change', 'agent-change', 'schedule', 'retest', 'teardown'],
  contacts: [],
  stopFile: '.sneaky-pete/STOP',
};

function tokenFor(scopeFile: ScopeFile, overrides: Partial<ScopeToken> = {}): ScopeToken {
  return {
    version: 'sneaky-pete.token.v1',
    tokenId: 'token-1',
    issuedTo: { kind: 'person', id: 'alice' },
    signedBy: { id: 'alice', publicKey: 'unused-by-planner' },
    country: 'SE',
    targets: [{ kind: 'repository', commit: '1'.repeat(40) }],
    scopeFile: { digest: sha256OfCanonical(scopeFile), environmentTags: ['test-ok'] },
    selfScheduled: true,
    lanes: [0, 1, 2],
    families: [...FAMILY_IDS],
    notBefore: '2026-12-01T00:00:00.000Z',
    notAfter: '2027-01-01T00:00:00.000Z',
    requestBudget: { total: 100, perSecond: 10, burst: 20 },
    controlProof: null,
    signature: 'unused-by-planner',
    ...overrides,
  };
}

const token = tokenFor(scope);

function ids(predicate: (entry: Catalog['entries'][number]) => boolean): CatalogId[] {
  return catalog.entries.filter(predicate).map((entry) => entry.id);
}

const lane0All = ids((entry) => entry.lanes.some((profile) => profile.lane === 0));
const lane0H = ids((entry) => entry.family === 'H' && entry.lanes.some((profile) => profile.lane === 0));
const lane0CJ = ids((entry) => ['C', 'J'].includes(entry.family) && entry.lanes.some((profile) => profile.lane === 0));
const lane1All = ids((entry) => entry.lanes.some((profile) => profile.lane === 1));
const lane1CJ = ids((entry) => ['C', 'J'].includes(entry.family) && entry.lanes.some((profile) => profile.lane === 1));
const lane2All = ids((entry) => entry.lanes.some((profile) => profile.lane === 2));
const lane2ReadOnly = ids((entry) => entry.lanes.some((profile) => profile.lane === 2 && profile.impact === 'read-only'));

const ALLOWED_CLASSES: Record<Exclude<TriggerKind, 'manual'>, EnvironmentClass[]> = {
  commit: ['local', 'ephemeral', 'staging', 'production'],
  'dependency-change': ['local', 'ephemeral', 'staging', 'production'],
  'identity-change': ['local', 'ephemeral', 'staging', 'production'],
  'agent-change': ['local', 'ephemeral', 'staging', 'production'],
  schedule: ['local', 'ephemeral'],
  deploy: ['staging', 'production'],
  'new-environment': ['staging', 'production'],
  promotion: ['staging', 'production'],
  retest: ['local', 'ephemeral', 'staging', 'production'],
  teardown: ['local', 'ephemeral', 'staging', 'production'],
};

interface ExpectedWork {
  action: 'scan' | 'verify-hypothesis' | 'confirm-hosts-answer';
  lanes: { lane: number; checks: CatalogId[]; maxImpact: Impact }[];
}

function expectedWork(kind: TriggerKind, env: ScopeEnvironment): ExpectedWork {
  const capped = (impact: Impact): Impact =>
    ({ 'read-only': 0, 'canary-write': 1, intrusive: 2 })[impact] <= ({ 'read-only': 0, 'canary-write': 1, intrusive: 2 })[env.maxImpact]
      ? impact
      : env.maxImpact;
  if (kind === 'commit') return { action: 'scan', lanes: [{ lane: 0, checks: lane0All, maxImpact: 'read-only' }] };
  if (kind === 'dependency-change') return { action: 'scan', lanes: [{ lane: 0, checks: lane0H, maxImpact: 'read-only' }] };
  if (kind === 'identity-change' || kind === 'agent-change') {
    return {
      action: 'scan',
      lanes: [
        { lane: 0, checks: lane0CJ, maxImpact: 'read-only' },
        { lane: 1, checks: lane1CJ, maxImpact: capped('intrusive') },
      ],
    };
  }
  if (kind === 'schedule') return { action: 'scan', lanes: [{ lane: 1, checks: lane1All, maxImpact: capped('intrusive') }] };
  if (kind === 'deploy') return { action: 'scan', lanes: [{ lane: 2, checks: lane2ReadOnly, maxImpact: 'read-only' }] };
  if (kind === 'new-environment' || kind === 'promotion') {
    return { action: 'scan', lanes: [{ lane: 2, checks: lane2All, maxImpact: env.maxImpact }] };
  }
  if (kind === 'retest') return { action: 'verify-hypothesis', lanes: [{ lane: 1, checks: ['SP-01'], maxImpact: capped('canary-write') }] };
  return { action: 'confirm-hosts-answer', lanes: [{ lane: 2, checks: [], maxImpact: 'read-only' }] };
}

describe('SP-ACC-022: the trigger planner chooses the tier and debounces', () => {
  it('chooses the exact lanes and checks in 200 seeded event sequences', () => {
    const scenarios: { kind: Exclude<TriggerKind, 'manual'>; env: ScopeEnvironment }[] = [];
    for (const [kind, classes] of Object.entries(ALLOWED_CLASSES) as [Exclude<TriggerKind, 'manual'>, EnvironmentClass[]][]) {
      for (const cls of classes) {
        const env = environments.find((candidate) => candidate.class === cls);
        assert.ok(env !== undefined);
        scenarios.push({ kind, env });
      }
    }
    const prng = new Prng('tests.m5-trigger-planner');
    for (let seed = 1; seed <= 200; seed += 1) {
      const scenario = scenarios[prng.int(scenarios.length)] ?? assert.fail('no scenario');
      const planner = new TriggerPlanner({ catalog, scopeFile: scope, token, productionOptIns: ['production-1'] });
      const at = TODAY + prng.int(20) * 60_000;
      const finding = scenario.kind === 'retest' ? { originalFinding: { catalogId: 'SP-01' as const, lane: 1 as const } } : {};
      const first = planner.offer({
        kind: scenario.kind,
        environment: scenario.env.name,
        at,
        ...finding,
      });
      assert.equal(first.kind, 'run', `seed ${String(seed)} ${scenario.kind} ${scenario.env.name}`);
      if (first.kind === 'run') {
        const expected = expectedWork(scenario.kind, scenario.env);
        assert.equal(first.action, expected.action);
        assert.deepEqual(first.lanes, expected.lanes, `seed ${String(seed)} ${scenario.kind} ${scenario.env.name}`);
      }
      const merged = planner.offer({
        kind: scenario.kind,
        environment: scenario.env.name,
        at: at + DEBOUNCE_MS - 1,
        ...finding,
      });
      assert.equal(merged.kind, 'merged', `seed ${String(seed)} inside debounce`);
      const after = planner.offer({
        kind: scenario.kind,
        environment: scenario.env.name,
        at: at + DEBOUNCE_MS,
        ...finding,
      });
      assert.equal(after.kind, 'run', `seed ${String(seed)} after debounce`);
      if (after.kind === 'run') assert.deepEqual(after.lanes, expectedWork(scenario.kind, scenario.env).lanes);
    }
  });

  it('debounces per environment and per trigger, not globally', () => {
    const planner = new TriggerPlanner({ catalog, scopeFile: scope, token, productionOptIns: ['production-1'] });
    assert.equal(planner.offer({ kind: 'commit', environment: 'local-1', at: TODAY }).kind, 'run');
    assert.equal(planner.offer({ kind: 'commit', environment: 'local-1', at: TODAY + 1000 }).kind, 'merged');
    assert.equal(planner.offer({ kind: 'dependency-change', environment: 'local-1', at: TODAY + 1000 }).kind, 'run');
    assert.equal(planner.offer({ kind: 'commit', environment: 'staging-1', at: TODAY + 1000 }).kind, 'run');
  });
});

describe('SP-ACC-023: invalid self-scheduled events record alerts and send nothing', () => {
  it('records alerts for 1,000 seeded events with unknown, uncovered, out-of-window or production targets', () => {
    const missing = { ...scope, windows: [{ days: ['mon'], from: '09:00', to: '10:00', timeZone: 'UTC' }] };
    const missingToken = tokenFor(missing);
    const reasons = new Map<string, number>();
    for (let seed = 1; seed <= 1000; seed += 1) {
      const form = (seed - 1) % 4;
      let planner: TriggerPlanner;
      let kind: TriggerKind = 'commit';
      let environmentName: string;
      let at = TODAY;
      let expected: string;
      if (form === 0) {
        environmentName = `unknown-${String(seed)}`;
        planner = new TriggerPlanner({ catalog, scopeFile: scope, token });
        expected = 'unknown-environment';
      } else if (form === 1) {
        environmentName = environments[seed % environments.length]?.name ?? 'local-1';
        kind = 'commit';
        const badToken =
          seed % 3 === 0
            ? { ...token, scopeFile: null }
            : seed % 3 === 1
              ? { ...token, scopeFile: { digest: '0'.repeat(64), environmentTags: ['test-ok'] } }
              : { ...token, scopeFile: { digest: sha256OfCanonical(scope), environmentTags: ['not-on-this-environment'] } };
        planner = new TriggerPlanner({ catalog, scopeFile: scope, token: badToken });
        expected = 'environment-not-covered';
      } else if (form === 2) {
        environmentName = environments[seed % environments.length]?.name ?? 'local-1';
        kind = 'commit';
        planner = new TriggerPlanner({ catalog, scopeFile: missing, token: missingToken });
        expected = 'outside-window';
      } else {
        environmentName = 'production-1';
        kind = ['deploy', 'new-environment', 'promotion'][seed % 3] as TriggerKind;
        planner = new TriggerPlanner({ catalog, scopeFile: scope, token });
        expected = 'production-not-opted-in';
      }
      const decision = planner.offer({ kind, environment: environmentName, at });
      assert.equal(decision.kind, 'alert', `seed ${String(seed)}`);
      if (decision.kind === 'alert') assert.equal(decision.reason, expected, `seed ${String(seed)}`);
      reasons.set(expected, (reasons.get(expected) ?? 0) + 1);
    }
    assert.deepEqual(Object.fromEntries(reasons), {
      'unknown-environment': 250,
      'environment-not-covered': 250,
      'outside-window': 250,
      'production-not-opted-in': 250,
    });
  });
});

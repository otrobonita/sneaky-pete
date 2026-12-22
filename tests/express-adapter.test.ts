// The Express adapter: detect the stack and recover every route, handler guard, data policy
// and table in the manifest of its 20 seeded apps, and none else (SP-ACC-003).

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EXPRESS_SEEDS, generateExpressApp } from '../src/bench/express-apps.js';
import { sp01 } from '../src/checks/sp01.js';
import { stackAdapterFor } from '../src/graph/adapters.js';
import { express } from '../src/graph/express.js';
import { MemoryRepositoryView } from '../src/repo/memory-view.js';

describe('the Express adapter', () => {
  it('detects a seeded Express app and not a folder without the dependency', () => {
    const app = generateExpressApp(1);
    assert.equal(express.detect(new MemoryRepositoryView(app.files)), true);
    assert.equal(express.detect(new MemoryRepositoryView(new Map([['README.md', 'x\n']]))), false);
    assert.equal(stackAdapterFor(new MemoryRepositoryView(app.files)), express);
  });

  it('recovers every route, guard, data policy and table of all 20 manifests, with their kinds and location', () => {
    let guardsSeen = 0;
    for (let seed = EXPRESS_SEEDS.from; seed <= EXPRESS_SEEDS.to; seed += 1) {
      const app = generateExpressApp(seed);
      const view = new MemoryRepositoryView(app.files);
      const graph = express.extract(view);
      const entries = graph.nodes.filter((node) => node.kind === 'entry');
      assert.deepEqual(entries.map((node) => node.id), app.manifest.routes.map((route) => route.id), `seed ${String(seed)}`);
      const sinks = graph.nodes.filter((node) => node.kind === 'sink');
      assert.deepEqual(sinks.map((node) => node.id), app.manifest.sinks.map((sink) => sink.id), `seed ${String(seed)}`);
      for (const node of sinks) {
        const sink = app.manifest.sinks.find((candidate) => candidate.id === node.id);
        assert.ok(sink !== undefined);
        assert.equal(node.operation, sink.operation);
        assert.equal(node.sinkKind, sink.sinkKind);
        assert.equal(node.taintedIdentifier, sink.taintedIdentifier);
        assert.equal(node.location?.file, sink.file);
        assert.equal(node.location?.startLine, sink.line);
        const from = graph.edges.find((edge) => edge.to === node.id && edge.kind === 'flows-to')?.from;
        assert.ok(from !== undefined && (from.startsWith('entry:') || from.startsWith('guard:')));
      }
      const handlers = graph.nodes.filter((node) => node.kind === 'guard' && node.guardPlacement === 'handler');
      assert.deepEqual(handlers.map((node) => node.id), app.manifest.guards.map((guard) => guard.id), `seed ${String(seed)}`);
      assert.deepEqual(
        handlers.map((node) => ({ id: node.id, kind: node.guardKind, placement: node.guardPlacement })),
        app.manifest.guards.map((guard) => ({ id: guard.id, kind: guard.kind, placement: guard.placement })),
      );
      const policies = graph.nodes.filter((node) => node.kind === 'guard' && node.guardPlacement === 'data');
      assert.deepEqual(policies.map((node) => node.id), app.manifest.dataPolicies.map((policy) => policy.id));
      for (const node of policies) {
        const policy = app.manifest.dataPolicies.find((candidate) => candidate.id === node.id);
        assert.ok(policy !== undefined);
        assert.equal(node.guardKind, 'data-policy');
        assert.deepEqual(node.enforces, policy.enforces);
        assert.deepEqual(node.policy, {
          command: policy.command,
          roles: policy.roles,
          using: policy.using,
          withCheck: policy.withCheck,
        });
        assert.equal(node.location?.file, policy.file);
      }
      const assets = graph.nodes.filter((node) => node.kind === 'asset');
      assert.deepEqual(assets.map((node) => node.id), app.manifest.tables.map((table) => `asset:table:${table.name}`));
      for (const node of assets) {
        const table = app.manifest.tables.find((candidate) => `asset:table:${candidate.name}` === node.id);
        assert.ok(table !== undefined);
        assert.equal(node.rowLevelSecurity, table.rowLevelSecurity);
        assert.equal(node.tenantColumn !== null, table.hasTenantColumn);
        assert.equal(node.userColumn !== null, table.hasUserColumn);
      }
      assert.equal(graph.nodes.length, entries.length + handlers.length + policies.length + assets.length + sinks.length);
      const protects = graph.edges.filter((edge) => edge.kind === 'protects');
      assert.equal(protects.length, app.manifest.dataPolicies.length);
      for (const policy of policies) {
        const asset = graph.edges.find((edge) => edge.from === policy.id && edge.kind === 'protects')?.to;
        assert.equal(asset, `asset:table:${app.manifest.dataPolicies.find((candidate) => candidate.id === policy.id)?.table}`);
      }
      for (const node of entries) {
        assert.equal(node.untrusted, true, node.id);
        const route = app.manifest.routes.find((candidate) => candidate.id === node.id);
        assert.ok(route !== undefined);
        assert.deepEqual(node.location, { file: route.file, startLine: route.line, endLine: route.line });
      }
      for (const node of handlers) {
        assert.equal(node.guardPlacement, 'handler');
        assert.equal(node.location?.file, 'src/app.js');
      }
      assert.deepEqual(express.extract(new MemoryRepositoryView(app.files)), graph);
      guardsSeen += handlers.length + policies.length;
    }
    assert.ok(guardsSeen > 0);
  });

  it('does not call a Next.js app an Express app', () => {
    const next = new Map([
      ['package.json', '{"dependencies":{"next":"15.0.0"}}\n'],
      ['src/app/api/x/route.js', 'export async function GET() {}\n'],
    ]);
    assert.equal(express.detect(new MemoryRepositoryView(next)), false);
  });
});

describe('the Express SP-01 twin', () => {
  it('finds every state-changing route without an authn guard, and none on the hardened twin', () => {
    const stateChanging = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
    let planted = 0;
    let foundCount = 0;
    for (let seed = EXPRESS_SEEDS.from; seed <= EXPRESS_SEEDS.to; seed += 1) {
      const vulnerable = generateExpressApp(seed);
      const found = sp01.run(new MemoryRepositoryView(vulnerable.files)).detections;
      const expected = vulnerable.manifest.routes
        .filter((route) => stateChanging.has(route.method) && route.guardSymbol !== 'requireUser')
        .map((route) => `entry:${route.method} ${route.path}`)
        .sort();
      assert.deepEqual(found.map((detection) => `entry:${detection.detail}`).sort(), expected, `seed ${String(seed)}`);
      planted += expected.length;
      foundCount += found.length;

      const fixed = generateExpressApp(seed, { requireAuth: true });
      assert.equal(
        fixed.manifest.routes.filter((route) => stateChanging.has(route.method) && route.guardSymbol !== 'requireUser').length,
        0,
        `seed ${String(seed)} fixed twin still has an unguarded state-changing route`,
      );
      assert.deepEqual(sp01.run(new MemoryRepositoryView(fixed.files)).detections, [], `seed ${String(seed)} fixed twin`);
    }
    assert.ok(planted > 0);
    assert.equal(foundCount, planted);
  });
});

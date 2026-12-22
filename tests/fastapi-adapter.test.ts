// The FastAPI adapter: detect the stack and recover the routes, handler guards and sinks of
// its 20 seeded apps.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FASTAPI_SEEDS, generateFastApiApp } from '../src/bench/fastapi-apps.js';
import { stackAdapterFor } from '../src/graph/adapters.js';
import { fastapi } from '../src/graph/fastapi.js';
import { MemoryRepositoryView } from '../src/repo/memory-view.js';

describe('the FastAPI adapter', () => {
  it('detects a seeded FastAPI app and not a folder without the dependency', () => {
    const app = generateFastApiApp(1);
    assert.equal(fastapi.detect(new MemoryRepositoryView(app.files)), true);
    assert.equal(fastapi.detect(new MemoryRepositoryView(new Map([['README.md', 'x\n']]))), false);
    assert.equal(stackAdapterFor(new MemoryRepositoryView(app.files)), fastapi);
  });

  it('recovers every route, handler guard and sink of all 20 manifests, with their locations', () => {
    let guardsSeen = 0;
    for (let seed = FASTAPI_SEEDS.from; seed <= FASTAPI_SEEDS.to; seed += 1) {
      const app = generateFastApiApp(seed);
      const graph = fastapi.extract(new MemoryRepositoryView(app.files));
      const entries = graph.nodes.filter((node) => node.kind === 'entry');
      assert.deepEqual(entries.map((node) => node.id), app.manifest.routes.map((route) => route.id), `seed ${String(seed)}`);
      const guards = graph.nodes.filter((node) => node.kind === 'guard' && node.guardPlacement === 'handler');
      assert.deepEqual(guards.map((node) => node.id), app.manifest.guards.map((guard) => guard.id), `seed ${String(seed)}`);
      assert.deepEqual(
        guards.map((node) => ({ id: node.id, kind: node.guardKind, placement: node.guardPlacement })),
        app.manifest.guards.map((guard) => ({ id: guard.id, kind: guard.kind, placement: guard.placement })),
      );
      const sinks = graph.nodes.filter((node) => node.kind === 'sink');
      assert.deepEqual(sinks.map((node) => node.id), app.manifest.sinks.map((sink) => sink.id), `seed ${String(seed)}`);
      for (const node of sinks) {
        const sink = app.manifest.sinks.find((candidate) => candidate.id === node.id);
        assert.ok(sink !== undefined);
        assert.equal(node.operation, sink.operation);
        assert.equal(node.sinkKind, sink.sinkKind);
        assert.equal(node.taintedIdentifier, sink.taintedIdentifier);
        assert.equal(node.location?.startLine, sink.line);
      }
      for (const node of entries) {
        const route = app.manifest.routes.find((candidate) => candidate.id === node.id);
        assert.ok(route !== undefined);
        assert.deepEqual(node.location, { file: route.file, startLine: route.line, endLine: route.line });
      }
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
      for (const node of guards) assert.equal(node.location?.file, 'main.py');
      for (const node of entries) {
        assert.ok(graph.edges.some((edge) => edge.from === node.id && edge.kind === 'flows-to'), node.id);
      }
      assert.deepEqual(fastapi.extract(new MemoryRepositoryView(app.files)), graph);
      guardsSeen += guards.length;
    }
    assert.ok(guardsSeen > 0);
  });

  it('does not call an Express app a FastAPI app', () => {
    const express = new Map([
      ['package.json', '{"dependencies":{"express":"5.0.0"}}\n'],
      ['src/app.js', "app.get('/api/x', (req, res) => {});\n"],
    ]);
    assert.equal(fastapi.detect(new MemoryRepositoryView(express)), false);
  });
});

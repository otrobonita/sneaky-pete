// The Rails adapter: detect the stack and recover the routes, guards, sinks, tables and
// data policies of its 20 seeded apps.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { RAILS_SEEDS, generateRailsApp } from '../src/bench/rails-apps.js';
import { stackAdapterFor } from '../src/graph/adapters.js';
import { rails } from '../src/graph/rails.js';
import { MemoryRepositoryView } from '../src/repo/memory-view.js';

describe('the Rails adapter', () => {
  it('detects a seeded Rails app and not a folder without the dependency', () => {
    const app = generateRailsApp(1);
    assert.equal(rails.detect(new MemoryRepositoryView(app.files)), true);
    assert.equal(rails.detect(new MemoryRepositoryView(new Map([['README.md', 'x\n']]))), false);
    assert.equal(stackAdapterFor(new MemoryRepositoryView(app.files)), rails);
  });

  it('recovers every route, guard, sink, table and data policy of all 20 manifests', () => {
    let guardsSeen = 0;
    for (let seed = RAILS_SEEDS.from; seed <= RAILS_SEEDS.to; seed += 1) {
      const app = generateRailsApp(seed);
      const graph = rails.extract(new MemoryRepositoryView(app.files));
      const entries = graph.nodes.filter((node) => node.kind === 'entry');
      assert.deepEqual(entries.map((node) => node.id), app.manifest.routes.map((route) => route.id), `seed ${String(seed)}`);
      for (const node of entries) {
        const route = app.manifest.routes.find((candidate) => candidate.id === node.id);
        assert.ok(route !== undefined);
        assert.deepEqual(node.location, { file: route.file, startLine: route.line, endLine: route.line });
      }
      const handlers = graph.nodes.filter((node) => node.kind === 'guard' && node.guardPlacement === 'handler');
      assert.deepEqual(handlers.map((node) => node.id), app.manifest.guards.map((guard) => guard.id), `seed ${String(seed)}`);
      for (const node of handlers) assert.equal(node.location?.file, 'app/controllers/api_controller.rb');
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
      const policies = graph.nodes.filter((node) => node.kind === 'guard' && node.guardPlacement === 'data');
      assert.deepEqual(policies.map((node) => node.id), app.manifest.dataPolicies.map((policy) => policy.id));
      const assets = graph.nodes.filter((node) => node.kind === 'asset');
      assert.deepEqual(assets.map((node) => node.id), app.manifest.tables.map((table) => `asset:table:${table.name}`));
      for (const node of entries) {
        assert.ok(graph.edges.some((edge) => edge.from === node.id && edge.kind === 'flows-to'), node.id);
      }
      assert.deepEqual(rails.extract(new MemoryRepositoryView(app.files)), graph);
      guardsSeen += handlers.length;
    }
    assert.ok(guardsSeen > 0);
  });

  it('does not call a Django app a Rails app', () => {
    const app = new Map([
      ['requirements.txt', 'django==5.0\n'],
      ['api/views.py', 'from django.shortcuts import render\n'],
    ]);
    assert.equal(rails.detect(new MemoryRepositoryView(app)), false);
  });
});

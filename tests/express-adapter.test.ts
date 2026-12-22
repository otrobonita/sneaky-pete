// The first slice of the Express adapter: detect the stack and recover every route in the
// manifest of its 20 seeded apps, and none else (the route half of SP-ACC-003).

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EXPRESS_SEEDS, generateExpressApp } from '../src/bench/express-apps.js';
import { stackAdapterFor } from '../src/graph/adapters.js';
import { express } from '../src/graph/express.js';
import { MemoryRepositoryView } from '../src/repo/memory-view.js';

describe('the Express adapter, route slice', () => {
  it('detects a seeded Express app and not a folder without the dependency', () => {
    const app = generateExpressApp(1);
    assert.equal(express.detect(new MemoryRepositoryView(app.files)), true);
    assert.equal(express.detect(new MemoryRepositoryView(new Map([['README.md', 'x\n']]))), false);
    assert.equal(stackAdapterFor(new MemoryRepositoryView(app.files)), express);
  });

  it('recovers every route of all 20 manifests, with its location, and adds none', () => {
    for (let seed = EXPRESS_SEEDS.from; seed <= EXPRESS_SEEDS.to; seed += 1) {
      const app = generateExpressApp(seed);
      const view = new MemoryRepositoryView(app.files);
      const graph = express.extract(view);
      const entries = graph.nodes.filter((node) => node.kind === 'entry');
      assert.deepEqual(entries.map((node) => node.id), app.manifest.routes.map((route) => route.id), `seed ${String(seed)}`);
      assert.equal(graph.nodes.length, entries.length);
      for (const node of entries) {
        assert.equal(node.untrusted, true, node.id);
        const route = app.manifest.routes.find((candidate) => candidate.id === node.id);
        assert.ok(route !== undefined);
        assert.deepEqual(node.location, { file: route.file, startLine: route.line, endLine: route.line });
      }
      assert.deepEqual(express.extract(new MemoryRepositoryView(app.files)), graph);
    }
  });

  it('does not call a Next.js app an Express app', () => {
    const next = new Map([
      ['package.json', '{"dependencies":{"next":"15.0.0"}}\n'],
      ['src/app/api/x/route.js', 'export async function GET() {}\n'],
    ]);
    assert.equal(express.detect(new MemoryRepositoryView(next)), false);
  });
});

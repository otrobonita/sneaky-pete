// The security property graph and the nextjs-supabase adapter of sections 4.1 to 4.4.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { generateGraphApp, GRAPH_SEEDS } from '../src/bench/graph-apps.js';
import { canonicalize } from '../src/core/canonical.js';
import { sha256OfCanonical } from '../src/core/hash.js';
import { compareCodeUnits } from '../src/core/text.js';
import { assetId, entryId, guardId, handlerId, sinkId } from '../src/graph/ids.js';
import { nextjsSupabase } from '../src/graph/nextjs-supabase.js';
import { siblingGroupFor, siblingGroups } from '../src/graph/siblings.js';
import type { Graph } from '../src/graph/types.js';
import { MemoryRepositoryView } from '../src/repo/memory-view.js';

const SEEDS = Array.from({ length: GRAPH_SEEDS.to - GRAPH_SEEDS.from + 1 }, (_, index) => GRAPH_SEEDS.from + index);

function graphOf(seed: number): { graph: Graph; manifest: ReturnType<typeof generateGraphApp>['manifest'] } {
  const app = generateGraphApp(seed);
  return { graph: nextjsSupabase.extract(new MemoryRepositoryView(app.files)), manifest: app.manifest };
}

function sorted(values: readonly string[]): string[] {
  return [...values].sort(compareCodeUnits);
}

/** Every node reachable from `from` through flows-to edges. */
function flowsReach(graph: Graph, from: string): Set<string> {
  const outgoing = new Map<string, string[]>();
  for (const edge of graph.edges) {
    if (edge.kind !== 'flows-to') continue;
    const list = outgoing.get(edge.from);
    if (list === undefined) outgoing.set(edge.from, [edge.to]);
    else list.push(edge.to);
  }
  const seen = new Set<string>([from]);
  const queue = [from];
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined) break;
    for (const next of outgoing.get(current) ?? []) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

describe('the security property graph', () => {
  it('builds the stable node identifiers of section 4.2', () => {
    assert.equal(entryId('DELETE', '/api/orders/[id]'), 'entry:DELETE /api/orders/[id]');
    assert.equal(guardId('src/lib/auth.ts', 'requireUser'), 'guard:src/lib/auth.ts#requireUser');
    assert.equal(
      handlerId('src/app/api/orders/[id]/route.ts', 'DELETE'),
      'handler:src/app/api/orders/[id]/route.ts#DELETE',
    );
    assert.equal(sinkId('src/app/api/orders/[id]/route.ts', 42), 'sink:src/app/api/orders/[id]/route.ts:42');
    assert.equal(assetId('table', 'public.orders'), 'asset:table:public.orders');
  });

  it('detects a generated app and not a folder that is not one', () => {
    const app = generateGraphApp(1);
    assert.equal(nextjsSupabase.detect(new MemoryRepositoryView(app.files)), true);
    assert.equal(nextjsSupabase.detect(new MemoryRepositoryView(new Map([['README.md', 'x\n']]))), false);
  });

  it('recovers every route of all 200 manifests, and adds none', () => {
    for (const seed of SEEDS) {
      const { graph, manifest } = graphOf(seed);
      const entries = sorted(graph.nodes.filter((node) => node.kind === 'entry').map((node) => node.id));
      assert.deepEqual(entries, sorted(manifest.routes.map((route) => route.id)), `seed ${String(seed)}`);
      for (const node of graph.nodes) {
        if (node.kind !== 'entry') continue;
        assert.equal(node.untrusted, true, node.id);
      }
    }
  });

  it('recovers every guard and data policy of all 200 manifests, with their kinds', () => {
    for (const seed of SEEDS) {
      const { graph, manifest } = graphOf(seed);
      const byId = new Map(graph.nodes.map((node) => [node.id, node]));
      const guards = sorted(graph.nodes.filter((node) => node.kind === 'guard').map((node) => node.id));
      const wanted = sorted([
        ...manifest.guards.map((guard) => guard.id),
        ...manifest.dataPolicies.map((policy) => policy.id),
      ]);
      assert.deepEqual(guards, wanted, `seed ${String(seed)}`);
      for (const guard of manifest.guards) {
        const node = byId.get(guard.id);
        assert.ok(node !== undefined, `seed ${String(seed)}: ${guard.id}`);
        assert.equal(node.guardKind, guard.kind, guard.id);
        assert.equal(node.guardPlacement, guard.placement, guard.id);
      }
      for (const policy of manifest.dataPolicies) {
        const node = byId.get(policy.id);
        assert.ok(node !== undefined, `seed ${String(seed)}: ${policy.id}`);
        assert.equal(node.kind, 'guard');
        assert.equal(node.guardKind, 'data-policy');
        assert.equal(node.guardPlacement, 'data');
        assert.deepEqual(node.enforces, policy.enforces, policy.id);
        assert.deepEqual(node.policy, {
          command: policy.command,
          roles: policy.roles,
          using: policy.using,
          withCheck: policy.withCheck,
        });
      }
      for (const table of manifest.tables) {
        const node = byId.get(`asset:table:${table.name}`);
        assert.ok(node !== undefined, `seed ${String(seed)}: ${table.name}`);
        assert.equal(node.kind, 'asset');
        assert.equal(node.rowLevelSecurity, table.rowLevelSecurity);
        assert.equal(node.tenantColumn !== null, table.hasTenantColumn);
        assert.equal(node.userColumn !== null, table.hasUserColumn);
      }
    }
  });

  it('wires entries, handlers, guards, sinks and assets with edges that exist', () => {
    for (const seed of SEEDS) {
      const { graph, manifest } = graphOf(seed);
      const ids = new Set(graph.nodes.map((node) => node.id));
      assert.equal(ids.size, graph.nodes.length, `seed ${String(seed)}: duplicate node ids`);
      assert.deepEqual(graph.nodes.map((node) => node.id), sorted([...ids]), `seed ${String(seed)}`);
      for (const edge of graph.edges) {
        assert.ok(ids.has(edge.from), `seed ${String(seed)}: ${edge.from}`);
        assert.ok(ids.has(edge.to), `seed ${String(seed)}: ${edge.to}`);
      }
      for (const route of manifest.routes) {
        const handler = handlerId(route.file, route.method);
        assert.ok(ids.has(handler), handler);
        assert.ok(
          flowsReach(graph, route.id).has(handler),
          `seed ${String(seed)}: ${route.id} does not reach its handler`,
        );
      }
      const sinks = graph.nodes.filter((node) => node.kind === 'sink');
      assert.ok(sinks.length >= manifest.routes.length, `seed ${String(seed)}`);
      for (const sink of sinks) {
        assert.ok(sink.sinkKind !== undefined, sink.id);
        assert.ok(
          graph.edges.some((edge) => edge.from === sink.id && (edge.kind === 'reads' || edge.kind === 'writes')),
          sink.id,
        );
      }
      const assets = graph.nodes.filter((node) => node.kind === 'asset');
      assert.equal(assets.length, manifest.tables.length, `seed ${String(seed)}`);
    }
  });

  it('extracts the same graph for the same app, byte for byte', () => {
    const corpus = SEEDS.map((seed) => graphOf(seed).graph);
    assert.equal(sha256OfCanonical(corpus), '1892a843973aeae189892014651f8b0f77859024399c2a769db74133a21f0950');
    const app = generateGraphApp(5);
    const one = nextjsSupabase.extract(new MemoryRepositoryView(app.files));
    const two = nextjsSupabase.extract(new MemoryRepositoryView(app.files));
    assert.equal(canonicalize(one), canonicalize(two));
  });

  it('groups siblings by parent path and asset, only when the group is large enough', () => {
    for (const seed of SEEDS) {
      const { graph, manifest } = graphOf(seed);
      const groups = siblingGroups(graph);
      assert.equal(groups.length, 1, `seed ${String(seed)}`);
      const group = siblingGroupFor(graph, manifest.siblingSeed.route);
      assert.ok(group !== null, `seed ${String(seed)}`);
      assert.equal(group.parent, manifest.siblingSeed.parent, `seed ${String(seed)}`);
      assert.equal(group.asset, manifest.siblingSeed.asset, `seed ${String(seed)}`);
      const expected = sorted(
        manifest.routes
          .filter((route) => route.path.startsWith(`${manifest.siblingSeed.parent}/`))
          .map((route) => route.id),
      );
      assert.deepEqual(group.entries, expected, `seed ${String(seed)}`);
      assert.ok(group.entries.length >= 5, `seed ${String(seed)}`);
    }
  });
});

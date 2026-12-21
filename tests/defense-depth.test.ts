// Defense depth of section 7.1: the 0-1 breadth-first search must equal the value that an
// exhaustive enumeration of every path from an untrusted entry to a sink gives.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { generateGraphApp, GRAPH_SEEDS } from '../src/bench/graph-apps.js';
import { compareCodeUnits } from '../src/core/text.js';
import type { GuardKind } from '../src/core/types.js';
import { DEFENSE_DEPTH_KINDS, defenseDepth, defenseDepths } from '../src/graph/depth.js';
import { nextjsSupabase } from '../src/graph/nextjs-supabase.js';
import type { Graph, GraphNode } from '../src/graph/types.js';
import { MemoryRepositoryView } from '../src/repo/memory-view.js';

const SEEDS = Array.from({ length: GRAPH_SEEDS.to - GRAPH_SEEDS.from + 1 }, (_, index) => GRAPH_SEEDS.from + index);

function graphOf(seed: number): Graph {
  const app = generateGraphApp(seed);
  return nextjsSupabase.extract(new MemoryRepositoryView(app.files));
}

/** The number of data-policy guards that protect the sink's asset and enforce `kind`. */
function policyContribution(graph: Graph, sink: string, kind: GuardKind): number {
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const assets = new Set(
    graph.edges
      .filter((edge) => edge.from === sink && (edge.kind === 'reads' || edge.kind === 'writes'))
      .map((edge) => edge.to),
  );
  const guards = new Set<string>();
  for (const edge of graph.edges) {
    if (edge.kind !== 'protects' || !assets.has(edge.to)) continue;
    const node = nodes.get(edge.from);
    if (node === undefined || node.kind !== 'guard') continue;
    if (node.guardKind === kind || (node.enforces ?? []).includes(kind)) guards.add(node.id);
  }
  return guards.size;
}

/**
 * Enumerates every simple path from every untrusted entry to every sink and takes, for each
 * sink and guard kind, the smallest number of distinct guard nodes of that kind on a path.
 */
function exhaustiveDepths(graph: Graph): Map<string, Map<GuardKind, number>> {
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const outgoing = new Map<string, string[]>();
  for (const edge of graph.edges) {
    const list = outgoing.get(edge.from);
    if (list === undefined) outgoing.set(edge.from, [edge.to]);
    else list.push(edge.to);
  }
  for (const list of outgoing.values()) list.sort(compareCodeUnits);
  const sinks = new Set(graph.nodes.filter((node) => node.kind === 'sink').map((node) => node.id));
  const best = new Map<string, Map<GuardKind, number>>();
  const path: string[] = [];

  const record = (sink: string): void => {
    let table = best.get(sink);
    if (table === undefined) {
      table = new Map<GuardKind, number>();
      best.set(sink, table);
    }
    for (const kind of DEFENSE_DEPTH_KINDS) {
      const guards = new Set<string>();
      for (const id of path) {
        const node = nodes.get(id);
        if (node !== undefined && node.kind === 'guard' && node.guardKind === kind) guards.add(id);
      }
      if (guards.size < (table.get(kind) ?? Infinity)) table.set(kind, guards.size);
    }
  };

  const seen = new Set<string>();
  const visit = (current: string): void => {
    if (sinks.has(current)) record(current);
    for (const next of outgoing.get(current) ?? []) {
      if (seen.has(next)) continue;
      seen.add(next);
      path.push(next);
      visit(next);
      path.pop();
      seen.delete(next);
    }
  };

  for (const entry of graph.nodes) {
    if (entry.kind !== 'entry' || entry.untrusted !== true) continue;
    seen.add(entry.id);
    path.push(entry.id);
    visit(entry.id);
    path.pop();
    seen.delete(entry.id);
  }
  return best;
}

function node(id: string, kind: GraphNode['kind'], extra: Partial<GraphNode> = {}): GraphNode {
  return { id, kind, location: null, ...extra };
}

describe('defense depth', () => {
  it('counts a guard node on the path, and a protecting policy on the sink asset', () => {
    const graph: Graph = {
      nodes: [
        node('entry:GET /x', 'entry', { untrusted: true }),
        node('guard:lib/auth.ts#requireUser', 'guard', { guardKind: 'authn', guardPlacement: 'handler' }),
        node('guard:db/policy.sql#own_policy', 'guard', {
          guardKind: 'data-policy',
          guardPlacement: 'data',
          enforces: ['ownership'],
        }),
        node('handler:app/route.ts#GET', 'handler'),
        node('sink:app/route.ts:10', 'sink', { sinkKind: 'read' }),
        node('asset:table:public.x', 'asset'),
      ],
      edges: [
        { from: 'entry:GET /x', to: 'guard:lib/auth.ts#requireUser', kind: 'flows-to' },
        { from: 'guard:lib/auth.ts#requireUser', to: 'handler:app/route.ts#GET', kind: 'flows-to' },
        { from: 'handler:app/route.ts#GET', to: 'sink:app/route.ts:10', kind: 'flows-to' },
        { from: 'sink:app/route.ts:10', to: 'asset:table:public.x', kind: 'reads' },
        { from: 'guard:db/policy.sql#own_policy', to: 'asset:table:public.x', kind: 'protects' },
      ],
    };
    const authn = defenseDepths(graph, 'authn');
    assert.equal(authn.get('sink:app/route.ts:10')?.depth, 1);
    assert.deepEqual(authn.get('sink:app/route.ts:10')?.path, [
      'entry:GET /x',
      'guard:lib/auth.ts#requireUser',
      'handler:app/route.ts#GET',
      'sink:app/route.ts:10',
    ]);
    // A policy that enforces ownership adds one to that kind, although it is not on the path.
    assert.equal(defenseDepth(graph, 'sink:app/route.ts:10', 'ownership').depth, 1);
    assert.equal(defenseDepth(graph, 'sink:app/route.ts:10', 'role').depth, 0);
  });

  it('is Infinity for a sink no untrusted entry reaches', () => {
    const graph: Graph = {
      nodes: [
        node('entry:GET /x', 'entry', { untrusted: false }),
        node('sink:app/route.ts:10', 'sink', { sinkKind: 'read' }),
      ],
      edges: [],
    };
    assert.equal(defenseDepth(graph, 'sink:app/route.ts:10', 'authn').depth, Infinity);
    assert.deepEqual(defenseDepth(graph, 'sink:app/route.ts:10', 'authn').path, []);
  });

  it('equals exhaustive path enumeration for every sink and guard kind in the 200 apps', () => {
    let comparisons = 0;
    for (const seed of SEEDS) {
      const graph = graphOf(seed);
      const exhaustive = exhaustiveDepths(graph);
      for (const kind of DEFENSE_DEPTH_KINDS) {
        const depths = defenseDepths(graph, kind);
        for (const sink of graph.nodes) {
          if (sink.kind !== 'sink') continue;
          const base = exhaustive.get(sink.id)?.get(kind) ?? Infinity;
          const expected =
            base === Infinity ? Infinity : base + policyContribution(graph, sink.id, kind);
          const actual = depths.get(sink.id)?.depth ?? Infinity;
          assert.equal(actual, expected, `seed ${String(seed)} ${kind} ${sink.id}`);
          comparisons += 1;
        }
      }
    }
    assert.ok(comparisons >= 2000, `only ${String(comparisons)} comparisons were made`);
  });

  it('gives the same depths and the same path every time', () => {
    const one = graphOf(7);
    const two = nextjsSupabase.extract(new MemoryRepositoryView(generateGraphApp(7).files));
    for (const kind of DEFENSE_DEPTH_KINDS) {
      assert.deepEqual([...defenseDepths(one, kind)], [...defenseDepths(two, kind)]);
    }
  });
});

// Defense depth of section 7.1 of the specification:
//
//   delta_k(s) = min over all paths p from an untrusted entry to sink s
//                of the number of distinct guard nodes of kind k on p
//
// It is computed with a 0-1 breadth-first search from a virtual source joined to every untrusted
// entry. A guard node of kind k has weight 1 and every other node has weight 0. Nodes are
// visited in order of identifier, so the result and the reported path are deterministic. A
// protects edge on the sink's asset adds 1 for the kinds the policy enforces.

import type { GuardKind } from '../core/types.js';
import { compareCodeUnits } from '../core/text.js';
import type { Graph, GraphNode } from './types.js';

export const DEFENSE_DEPTH_KINDS: readonly GuardKind[] = [
  'authn',
  'ownership',
  'role',
  'tenant',
  'validation',
  'rate-limit',
  'csrf',
  'signature',
  'quota',
  'data-policy',
];

export interface DefenseDepth {
  /** Infinity when no untrusted entry reaches the sink. */
  depth: number;
  /** Node ids of one shortest path, from an untrusted entry to the sink; empty when none. */
  path: string[];
}

function weight(node: GraphNode | undefined, guardKind: GuardKind): number {
  return node !== undefined && node.kind === 'guard' && node.guardKind === guardKind ? 1 : 0;
}

function policyContribution(
  graph: Graph,
  sink: string,
  guardKind: GuardKind,
  nodes: ReadonlyMap<string, GraphNode>,
): number {
  const assets = new Set<string>();
  for (const edge of graph.edges) {
    if (edge.from === sink && (edge.kind === 'reads' || edge.kind === 'writes')) assets.add(edge.to);
  }
  const guards = new Set<string>();
  for (const edge of graph.edges) {
    if (edge.kind !== 'protects' || !assets.has(edge.to)) continue;
    const node = nodes.get(edge.from);
    if (node === undefined || node.kind !== 'guard') continue;
    if (node.guardKind === guardKind || (node.enforces ?? []).includes(guardKind)) guards.add(node.id);
  }
  return guards.size;
}

/** delta_k(s) for every sink s, keyed by sink node id, in node-id order. */
export function defenseDepths(graph: Graph, guardKind: GuardKind): Map<string, DefenseDepth> {
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const outgoing = new Map<string, string[]>();
  for (const edge of graph.edges) {
    const list = outgoing.get(edge.from);
    if (list === undefined) outgoing.set(edge.from, [edge.to]);
    else if (!list.includes(edge.to)) list.push(edge.to);
  }
  for (const list of outgoing.values()) list.sort(compareCodeUnits);

  const distance = new Map<string, number>();
  const previous = new Map<string, string | null>();
  for (const node of graph.nodes) {
    if (node.kind === 'entry' && node.untrusted === true) {
      distance.set(node.id, 0);
      previous.set(node.id, null);
    }
  }

  // The 0-1 breadth-first search. Among nodes with the same distance the smaller identifier is
  // visited first, which makes the recorded path deterministic.
  const unsettled = new Set<string>(graph.nodes.map((node) => node.id));
  while (unsettled.size > 0) {
    let chosen: string | null = null;
    let chosenDistance = Infinity;
    for (const id of unsettled) {
      const value = distance.get(id) ?? Infinity;
      if (
        value < chosenDistance ||
        (value === chosenDistance && chosen !== null && compareCodeUnits(id, chosen) < 0)
      ) {
        chosen = id;
        chosenDistance = value;
      }
    }
    if (chosen === null || chosenDistance === Infinity) break;
    unsettled.delete(chosen);
    for (const next of outgoing.get(chosen) ?? []) {
      if (!unsettled.has(next)) continue;
      const candidate = chosenDistance + weight(nodes.get(next), guardKind);
      if (candidate < (distance.get(next) ?? Infinity)) {
        distance.set(next, candidate);
        previous.set(next, chosen);
      }
    }
  }

  const result = new Map<string, DefenseDepth>();
  for (const node of graph.nodes) {
    if (node.kind !== 'sink') continue;
    const base = distance.get(node.id) ?? Infinity;
    if (base === Infinity) {
      result.set(node.id, { depth: Infinity, path: [] });
      continue;
    }
    const reversed: string[] = [];
    let at: string | null | undefined = node.id;
    while (at !== null && at !== undefined) {
      reversed.push(at);
      at = previous.get(at);
    }
    result.set(node.id, {
      depth: base + policyContribution(graph, node.id, guardKind, nodes),
      path: reversed.reverse(),
    });
  }
  return result;
}

/** delta_k(s) for one sink. */
export function defenseDepth(graph: Graph, sink: string, guardKind: GuardKind): DefenseDepth {
  return defenseDepths(graph, guardKind).get(sink) ?? { depth: Infinity, path: [] };
}

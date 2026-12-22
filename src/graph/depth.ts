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

  const handlerOfEntry = (entry: GraphNode): string | null => {
    const file = entry.location?.file;
    if (file === undefined) return null;
    const space = entry.id.indexOf(' ');
    if (!entry.id.startsWith('entry:') || space < 0) return null;
    const candidate = `handler:${file}#${entry.id.slice('entry:'.length, space)}`;
    return nodes.get(candidate)?.kind === 'handler' ? candidate : null;
  };

  interface Search {
    distance: Map<string, number>;
    previous: Map<string, string | null>;
  }

  // The 0-1 breadth-first search. Among nodes with the same distance the smaller identifier is
  // visited first, which makes the recorded path deterministic. For a route that has a handler
  // node of its own, another route's handler is not a legal continuation: two routes may share
  // a guard node (a validation schema, for example) without sharing each other's handlers.
  const search = (sources: readonly string[], allowedHandler: string | null): Search => {
    const distance = new Map<string, number>();
    const previous = new Map<string, string | null>();
    for (const source of sources) {
      distance.set(source, 0);
      previous.set(source, null);
    }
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
        const nextNode = nodes.get(next);
        if (allowedHandler !== null && nextNode?.kind === 'handler' && next !== allowedHandler) continue;
        const candidate = chosenDistance + weight(nextNode, guardKind);
        if (candidate < (distance.get(next) ?? Infinity)) {
          distance.set(next, candidate);
          previous.set(next, chosen);
        }
      }
    }
    return { distance, previous };
  };

  const best = new Map<string, { base: number; path: string[] }>();
  const absorb = (found: Search): void => {
    for (const node of graph.nodes) {
      if (node.kind !== 'sink') continue;
      const base = found.distance.get(node.id) ?? Infinity;
      if (base === Infinity) continue;
      const reversed: string[] = [];
      let at: string | null | undefined = node.id;
      while (at !== null && at !== undefined) {
        reversed.push(at);
        at = found.previous.get(at);
      }
      const path = reversed.reverse();
      const current = best.get(node.id);
      if (
        current === undefined ||
        base < current.base ||
        (base === current.base && compareCodeUnits(path.join('\u0000'), current.path.join('\u0000')) < 0)
      ) {
        best.set(node.id, { base, path });
      }
    }
  };

  const entries = graph.nodes.filter((node) => node.kind === 'entry' && node.untrusted === true);
  const unownedSources: string[] = [];
  for (const entry of entries) {
    const owner = handlerOfEntry(entry);
    if (owner === null) unownedSources.push(entry.id);
    else absorb(search([entry.id], owner));
  }
  if (unownedSources.length > 0) absorb(search(unownedSources, null));

  const result = new Map<string, DefenseDepth>();
  for (const node of graph.nodes) {
    if (node.kind !== 'sink') continue;
    const found = best.get(node.id);
    if (found === undefined) {
      result.set(node.id, { depth: Infinity, path: [] });
      continue;
    }
    result.set(node.id, {
      depth: found.base + policyContribution(graph, node.id, guardKind, nodes),
      path: found.path,
    });
  }
  return result;
}

/** delta_k(s) for one sink. */
export function defenseDepth(graph: Graph, sink: string, guardKind: GuardKind): DefenseDepth {
  return defenseDepths(graph, guardKind).get(sink) ?? { depth: Infinity, path: [] };
}

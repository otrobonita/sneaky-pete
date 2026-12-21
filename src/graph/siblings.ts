// Sibling groups of section 4.4 of the specification: routes with the same parent path
// segment that touch the same asset. A group is used for sibling surprise only when it has at
// least four members besides the route in question.

import { compareCodeUnits } from '../core/text.js';
import type { GuardKind } from '../core/types.js';
import { DEFENSE_DEPTH_KINDS } from './depth.js';
import { handlerId } from './ids.js';
import type { Graph } from './types.js';

export interface SiblingGroup {
  parent: string; // '/api/orders'
  asset: string; // 'asset:table:public.orders'
  entries: string[]; // entry node ids, sorted by code units
}

function routePathOf(entry: string): string | null {
  const space = entry.indexOf(' ');
  if (!entry.startsWith('entry:') || space < 0) return null;
  return entry.slice(space + 1);
}

function parentOf(route: string): string | null {
  const at = route.lastIndexOf('/');
  if (at <= 0) return null;
  return route.slice(0, at);
}

/** The assets an entry reaches through flows-to, reads and writes edges. */
function assetsTouched(graph: Graph, from: string): Set<string> {
  const outgoing = new Map<string, string[]>();
  for (const edge of graph.edges) {
    if (edge.kind !== 'flows-to' && edge.kind !== 'reads' && edge.kind !== 'writes') continue;
    const list = outgoing.get(edge.from);
    if (list === undefined) outgoing.set(edge.from, [edge.to]);
    else if (!list.includes(edge.to)) list.push(edge.to);
  }
  const assets = new Set(graph.nodes.filter((node) => node.kind === 'asset').map((node) => node.id));
  const found = new Set<string>();
  const seen = new Set<string>([from]);
  const queue = [from];
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined) break;
    for (const next of outgoing.get(current) ?? []) {
      if (assets.has(next)) found.add(next);
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return found;
}

/**
 * The sibling groups used for sibling surprise: same parent path, same asset, and at least
 * five entries, so that every member has at least four siblings. Sorted by parent, then asset.
 */
export function siblingGroups(graph: Graph): SiblingGroup[] {
  const buckets = new Map<string, { parent: string; asset: string; entries: Set<string> }>();
  for (const node of graph.nodes) {
    if (node.kind !== 'entry') continue;
    const route = routePathOf(node.id);
    if (route === null) continue;
    const parent = parentOf(route);
    if (parent === null) continue;
    for (const asset of assetsTouched(graph, node.id)) {
      const key = `${parent}\u0000${asset}`;
      let bucket = buckets.get(key);
      if (bucket === undefined) {
        bucket = { parent, asset, entries: new Set<string>() };
        buckets.set(key, bucket);
      }
      bucket.entries.add(node.id);
    }
  }
  return [...buckets.values()]
    .filter((bucket) => bucket.entries.size >= 5)
    .map((bucket) => ({
      parent: bucket.parent,
      asset: bucket.asset,
      entries: [...bucket.entries].sort(compareCodeUnits),
    }))
    .sort((a, b) => compareCodeUnits(a.parent, b.parent) || compareCodeUnits(a.asset, b.asset));
}

/** The sibling group of one entry, or null when its group has fewer than four siblings. */
export function siblingGroupFor(graph: Graph, entry: string): SiblingGroup | null {
  return siblingGroups(graph).find((group) => group.entries.includes(entry)) ?? null;
}

/** The calibrated sibling-surprise threshold of section 7.2. */
export const SIBLING_SURPRISE_THRESHOLD = 3.0;

export interface SiblingSurprise {
  parent: string;
  asset: string;
  route: string;
  guardKind: GuardKind;
  siblings: number;
  carrying: number;
  bits: number;
}

/** surprise(r, k) = −log2((n − c + 1) / (n + 2)), in bits. */
export function siblingSurpriseBits(siblings: number, carrying: number): number {
  return -Math.log2((siblings - carrying + 1) / (siblings + 2));
}

/**
 * The guard kinds that sit on a path from the entry to one of its sinks: guard nodes on the
 * path, and the guard kinds a data policy that protects the sink's asset enforces.
 */
export function guardKindsOnEntry(graph: Graph, entry: string): Set<GuardKind> {
  const out = new Map<string, string[]>();
  const back = new Map<string, string[]>();
  for (const edge of graph.edges) {
    if (edge.kind !== 'flows-to') continue;
    out.set(edge.from, [...(out.get(edge.from) ?? []), edge.to]);
    back.set(edge.to, [...(back.get(edge.to) ?? []), edge.from]);
  }
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const forward = new Set<string>([entry]);
  const queue = [entry];
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined) break;
    for (const next of out.get(current) ?? []) {
      if (!forward.has(next)) {
        forward.add(next);
        queue.push(next);
      }
    }
  }
  const kinds = new Set<GuardKind>();
  // The route's own handler, so that shared guard nodes do not lend a guard from another
  // route through a merged chain. From the entry the handler is one hop from its last guard.
  const entryNode = byId.get(entry);
  const method = entry.startsWith('entry:') ? entry.slice(6, entry.indexOf(' ')) : '';
  const ownHandler =
    entryNode?.location?.file !== undefined && method !== '' ? handlerId(entryNode.location.file, method) : undefined;
  const ownSinks = new Set<string>();
  if (ownHandler !== undefined && byId.has(ownHandler)) {
    const seen = new Set<string>([ownHandler]);
    const walk = [ownHandler];
    while (walk.length > 0) {
      const current = walk.shift();
      if (current === undefined) break;
      const current_node = byId.get(current);
      if (current_node?.kind === 'sink') ownSinks.add(current);
      for (const next of out.get(current) ?? []) {
        if (!seen.has(next)) { seen.add(next); walk.push(next); }
      }
    }
  }
  for (const id of forward) {
    const node = byId.get(id);
    if (node?.kind !== 'sink' || !ownSinks.has(id)) continue;
    const behind = new Set<string>([id]);
    const walk = [id];
    while (walk.length > 0) {
      const current = walk.shift();
      if (current === undefined) break;
      for (const previous of back.get(current) ?? []) {
        if (forward.has(previous) && !behind.has(previous)) {
          behind.add(previous);
          walk.push(previous);
        }
      }
    }
    for (const id2 of behind) {
      const guard = byId.get(id2);
      if (guard?.kind !== 'guard') continue;
      if (guard.guardKind !== undefined) kinds.add(guard.guardKind);
      for (const kind of guard.enforces ?? []) kinds.add(kind);
    }
    for (const edge of graph.edges) {
      if (edge.from !== id || (edge.kind !== 'reads' && edge.kind !== 'writes')) continue;
      for (const protect of graph.edges) {
        if (protect.kind !== 'protects' || protect.to !== edge.to) continue;
        const guard = byId.get(protect.from);
        if (guard?.kind !== 'guard') continue;
        if (guard.guardKind !== undefined) kinds.add(guard.guardKind);
        for (const kind of guard.enforces ?? []) kinds.add(kind);
      }
    }
  }
  return kinds;
}

/**
 * Routes that lack a guard kind their siblings carry, scored with the sibling-surprise
 * formula of section 7.2. Only kinds from the guard table take part; data-policy is not a
 * guard on a route path. Sorted by parent, asset, route and guard kind.
 */
export function siblingSurprises(graph: Graph, threshold = SIBLING_SURPRISE_THRESHOLD): SiblingSurprise[] {
  const surprises: SiblingSurprise[] = [];
  for (const group of siblingGroups(graph)) {
    const kinds = new Map(
      group.entries.map((entry): [string, Set<GuardKind>] => {
        const node = graph.nodes.find((candidate) => candidate.id === entry);
        if (node?.guardKinds !== undefined) return [entry, new Set<GuardKind>(node.guardKinds)];
        return [entry, guardKindsOnEntry(graph, entry)];
      }),
    );
    for (const route of group.entries) {
      const own = kinds.get(route) ?? new Set<GuardKind>();
      for (const guardKind of DEFENSE_DEPTH_KINDS) {
        if (guardKind === 'data-policy' || own.has(guardKind)) continue;
        const siblings = group.entries.length - 1;
        const carrying = group.entries.filter(
          (other) => other !== route && (kinds.get(other)?.has(guardKind) ?? false),
        ).length;
        const bits = siblingSurpriseBits(siblings, carrying);
        if (bits < threshold) continue;
        surprises.push({ parent: group.parent, asset: group.asset, route, guardKind, siblings, carrying, bits });
      }
    }
  }
  return surprises.sort(
    (a, b) =>
      compareCodeUnits(a.parent, b.parent) ||
      compareCodeUnits(a.asset, b.asset) ||
      compareCodeUnits(a.route, b.route) ||
      compareCodeUnits(a.guardKind, b.guardKind),
  );
}

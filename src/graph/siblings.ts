// Sibling groups of section 4.4 of the specification: routes with the same parent path
// segment that touch the same asset. A group is used for sibling surprise only when it has at
// least four members besides the route in question.

import { compareCodeUnits } from '../core/text.js';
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

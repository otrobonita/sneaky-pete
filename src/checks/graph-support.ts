// Helpers that read a security property graph for a lane 0 check. They only walk the graph
// that the stack adapter built from a RepositoryView.

import type { Graph, GraphNode } from '../graph/types.js';

export interface EntryInfo {
  id: string;
  method: string;
  path: string;
}

/** `entry:<METHOD> <route pattern>`, split into method and path. */
export function entryInfo(id: string): EntryInfo | null {
  const space = id.indexOf(' ');
  if (!id.startsWith('entry:') || space < 0) return null;
  return { id, method: id.slice('entry:'.length, space), path: id.slice(space + 1) };
}

function flowsAdjacency(graph: Graph): Map<string, string[]> {
  const outgoing = new Map<string, string[]>();
  for (const edge of graph.edges) {
    if (edge.kind !== 'flows-to') continue;
    const list = outgoing.get(edge.from);
    if (list === undefined) outgoing.set(edge.from, [edge.to]);
    else if (!list.includes(edge.to)) list.push(edge.to);
  }
  return outgoing;
}

function reachable(outgoing: ReadonlyMap<string, string[]>, from: string): Set<string> {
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

/** The sinks reachable from an entry through flows-to edges. */
export function sinksFrom(graph: Graph, entry: string): string[] {
  const outgoing = flowsAdjacency(graph);
  const entryNode = graph.nodes.find((node) => node.id === entry);
  let start = entry;
  if (entryNode?.location?.file !== undefined) {
    const space = entry.indexOf(' ');
    if (entry.startsWith('entry:') && space >= 0) {
      const handler = `handler:${entryNode.location.file}#${entry.slice('entry:'.length, space)}`;
      if (graph.nodes.some((node) => node.id === handler && node.kind === 'handler')) start = handler;
    }
  }
  const seen = reachable(outgoing, start);
  return graph.nodes
    .filter((node) => node.kind === 'sink' && seen.has(node.id))
    .map((node) => node.id)
    .sort();
}

/** True when some flows-to path from the entry goes through a guard placed at the edge. */
export function hasEdgeGuard(graph: Graph, entry: string): boolean {
  const seen = reachable(flowsAdjacency(graph), entry);
  return graph.nodes.some((node) => seen.has(node.id) && node.kind === 'guard' && node.guardPlacement === 'edge');
}

/** The guard nodes that lie on some flows-to path from the entry to the sink. */
export function guardsOnPathsTo(graph: Graph, entry: string, sink: string): GraphNode[] {
  const outgoing = flowsAdjacency(graph);
  const incoming = new Map<string, string[]>();
  for (const [from, tos] of outgoing) {
    for (const to of tos) {
      const list = incoming.get(to);
      if (list === undefined) incoming.set(to, [from]);
      else list.push(from);
    }
  }
  const forward = reachable(outgoing, entry);
  const backward = reachable(incoming, sink);
  return graph.nodes.filter((node) => node.kind === 'guard' && forward.has(node.id) && backward.has(node.id));
}

/** The assets a sink reads or writes. */
export function assetsOfSink(graph: Graph, sink: string): string[] {
  return graph.edges
    .filter((edge) => edge.from === sink && (edge.kind === 'reads' || edge.kind === 'writes'))
    .map((edge) => edge.to)
    .sort();
}

/** True when a data policy protects the asset. */
export function assetHasPolicy(graph: Graph, asset: string): boolean {
  return graph.edges.some((edge) => edge.kind === 'protects' && edge.to === asset);
}

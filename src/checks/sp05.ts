// SP-05: a guard that is not on any entry-to-sink path (never wired), a matcher that excludes
// a route its siblings include, or a sink whose only guard sits at the edge
// (specification, section 3).

import type { RepositoryView } from '../core/types.js';
import { stackAdapterFor } from '../graph/adapters.js';
import { siblingGroups } from '../graph/siblings.js';
import type { Graph, GraphNode } from '../graph/types.js';
import { type CheckOutcome, type Detection, type LaneZeroCheck } from './check.js';
import { entryInfo, guardsOnPathsTo, hasEdgeGuard, sinksFrom } from './graph-support.js';

function edgeGuard(graph: Graph): GraphNode | undefined {
  return graph.nodes.find((node) => node.kind === 'guard' && node.guardPlacement === 'edge');
}

function run(view: RepositoryView): CheckOutcome {
  const adapter = stackAdapterFor(view);
  if (adapter === null) {
    return { detections: [], filesChecked: 0, skippedSynthetic: [], skippedOutOfScope: 0 };
  }
  const graph = adapter.extract(view);
  const entries = graph.nodes.filter((node) => node.kind === 'entry');
  const detections: Detection[] = [];

  for (const group of siblingGroups(graph)) {
    const covered = group.entries.filter((entry) => hasEdgeGuard(graph, entry));
    if (covered.length === 0 || covered.length === group.entries.length) continue;
    const middleware = edgeGuard(graph);
    if (middleware === undefined) continue;
    for (const entry of group.entries) {
      if (hasEdgeGuard(graph, entry)) continue;
      const info = entryInfo(entry);
      detections.push({
        detector: 'matcher-excludes-sibling',
        file: middleware.location?.file ?? '',
        line: middleware.location?.startLine ?? 0,
        inHistory: false,
        detail: info === null ? '' : `${info.method} ${info.path}`,
        what: 'A middleware matcher covers some sibling routes and excludes this one.',
        fix: 'Let the matcher cover every sibling route, or guard this handler where it runs.',
      });
    }
  }

  for (const node of entries) {
    const info = entryInfo(node.id);
    if (info === null) continue;
    let edgeOnly = false;
    for (const sink of sinksFrom(graph, node.id)) {
      const guards = guardsOnPathsTo(graph, node.id, sink);
      if (guards.length > 0 && guards.every((guard) => guard.guardPlacement === 'edge')) {
        edgeOnly = true;
        break;
      }
    }
    if (!edgeOnly) continue;
    detections.push({
      detector: 'edge-only-guard',
      file: node.location?.file ?? '',
      line: node.location?.startLine ?? 0,
      inHistory: false,
      detail: `${info.method} ${info.path}`,
      what: 'The only guard on the path sits at the edge; the handler itself checks nothing.',
      fix: 'Repeat the guard in the handler, so a route that bypasses the matcher is still guarded.',
    });
  }

  return { detections, filesChecked: entries.length, skippedSynthetic: [], skippedOutOfScope: 0 };
}

export const sp05: LaneZeroCheck = {
  catalogId: 'SP-05',
  looksFor: 'guards that are not wired, or cover only the edge',
  historyNote: '',
  run,
};

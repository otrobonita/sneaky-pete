// SP-01: a state-changing route with no authentication (specification, section 3).

import type { RepositoryView } from '../core/types.js';
import { defenseDepths } from '../graph/depth.js';
import { stackAdapterFor } from '../graph/adapters.js';
import { type CheckOutcome, type Detection, type LaneZeroCheck } from './check.js';
import { entryInfo, sinksFrom } from './graph-support.js';

const STATE_CHANGING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const WHAT = 'A state-changing route has no authentication guard on its path to the data.';
const FIX = 'Add an authentication guard before the handler reads the request.';

function run(view: RepositoryView): CheckOutcome {
  const adapter = stackAdapterFor(view);
  if (adapter === null) {
    return { detections: [], filesChecked: 0, skippedSynthetic: [], skippedOutOfScope: 0 };
  }
  const graph = adapter.extract(view);
  const depths = defenseDepths(graph, 'authn');
  const entries = graph.nodes.filter((node) => node.kind === 'entry');
  const detections: Detection[] = [];
  for (const node of entries) {
    const info = entryInfo(node.id);
    if (info === null || !STATE_CHANGING.has(info.method)) continue;
    let depth = Infinity;
    for (const sink of sinksFrom(graph, node.id)) {
      depth = Math.min(depth, depths.get(sink)?.depth ?? Infinity);
    }
    if (depth !== 0) continue;
    detections.push({
      detector: 'state-change-without-authn',
      file: node.location?.file ?? '',
      line: node.location?.startLine ?? 0,
      inHistory: false,
      detail: `${info.method} ${info.path}`,
      what: WHAT,
      fix: FIX,
    });
  }
  return { detections, filesChecked: entries.length, skippedSynthetic: [], skippedOutOfScope: 0 };
}

export const sp01: LaneZeroCheck = {
  catalogId: 'SP-01',
  looksFor: 'state-changing routes without authentication',
  historyNote: '',
  run,
};

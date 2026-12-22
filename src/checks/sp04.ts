// SP-04: a role condition exists only in client code, and the server route it calls has no
// role guard (specification, section 3).

import type { RepositoryView } from '../core/types.js';
import { defenseDepths } from '../graph/depth.js';
import { stackAdapterFor } from '../graph/adapters.js';
import { type CheckOutcome, type Detection, type LaneZeroCheck } from './check.js';
import { entryInfo, sinksFrom } from './graph-support.js';

const WHAT = 'A role condition is checked only in client code, and the server route has no role guard on its path.';
const FIX = 'Check the role on the server, before the handler reads or changes the data.';

function run(view: RepositoryView): CheckOutcome {
  const adapter = stackAdapterFor(view);
  if (adapter === null) {
    return { detections: [], filesChecked: 0, skippedSynthetic: [], skippedOutOfScope: 0 };
  }
  const graph = adapter.extract(view);
  const depths = defenseDepths(graph, 'role');
  const entries = graph.nodes.filter((node) => node.kind === 'entry');
  const detections: Detection[] = [];
  for (const node of entries) {
    if (node.clientRoleCheck !== true) continue;
    const info = entryInfo(node.id);
    if (info === null) continue;
    let depth = Infinity;
    for (const sink of sinksFrom(graph, node.id)) {
      depth = Math.min(depth, depths.get(sink)?.depth ?? Infinity);
    }
    if (depth !== 0) continue;
    detections.push({
      detector: 'role-check-only-in-client',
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

export const sp04: LaneZeroCheck = {
  catalogId: 'SP-04',
  looksFor: 'role checks that exist only in client code',
  historyNote: '',
  run,
};

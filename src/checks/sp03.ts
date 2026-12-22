// SP-03: an update or a delete selected by a tainted identifier without an owner check
// (specification, section 3).

import type { RepositoryView } from '../core/types.js';
import { defenseDepths } from '../graph/depth.js';
import { stackAdapterFor } from '../graph/adapters.js';
import { type CheckOutcome, type Detection, type LaneZeroCheck } from './check.js';
import { assetsOfSink, assetHasPolicy, entryInfo, sinksFrom } from './graph-support.js';

const WHAT = 'A record is changed or deleted by a request identifier without an owner check on its path.';
const FIX = 'Check that the record belongs to the caller, in the handler or in a data policy.';

function run(view: RepositoryView): CheckOutcome {
  const adapter = stackAdapterFor(view);
  if (adapter === null) {
    return { detections: [], filesChecked: 0, skippedSynthetic: [], skippedOutOfScope: 0 };
  }
  const graph = adapter.extract(view);
  const depths = defenseDepths(graph, 'ownership');
  const entries = graph.nodes.filter((node) => node.kind === 'entry');
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const detections: Detection[] = [];
  for (const node of entries) {
    const info = entryInfo(node.id);
    if (info === null) continue;
    for (const sink of sinksFrom(graph, node.id)) {
      const sinkNode = byId.get(sink);
      if (sinkNode === undefined || sinkNode.taintedIdentifier !== true) continue;
      if (sinkNode.operation !== 'update' && sinkNode.operation !== 'delete') continue;
      if ((depths.get(sink)?.depth ?? Infinity) !== 0) continue;
      if (assetsOfSink(graph, sink).some((asset) => assetHasPolicy(graph, asset))) continue;
      detections.push({
        detector: 'update-or-delete-without-owner-check',
        file: node.location?.file ?? '',
        line: node.location?.startLine ?? 0,
        inHistory: false,
        detail: `${info.method} ${info.path}`,
        what: WHAT,
        fix: FIX,
      });
      break;
    }
  }
  return { detections, filesChecked: entries.length, skippedSynthetic: [], skippedOutOfScope: 0 };
}

export const sp03: LaneZeroCheck = {
  catalogId: 'SP-03',
  looksFor: 'object changes without an owner check',
  historyNote: '',
  run,
};

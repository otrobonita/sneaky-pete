// SP-02: a read sink selects a record by a tainted identifier without an owner check
// (specification, section 3).

import type { RepositoryView } from '../core/types.js';
import { defenseDepths } from '../graph/depth.js';
import { stackAdapterFor } from '../graph/adapters.js';
import { type CheckOutcome, type Detection, type LaneZeroCheck } from './check.js';
import { assetsOfSink, assetHasPolicy, entryInfo, sinksFrom } from './graph-support.js';

const WHAT = 'A record is read by a request identifier without an owner check on its path.';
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
      if (sinkNode === undefined || sinkNode.sinkKind !== 'read' || sinkNode.taintedIdentifier !== true) continue;
      if ((depths.get(sink)?.depth ?? Infinity) !== 0) continue;
      if (assetsOfSink(graph, sink).some((asset) => assetHasPolicy(graph, asset))) continue;
      detections.push({
        detector: 'read-without-owner-check',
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

export const sp02: LaneZeroCheck = {
  catalogId: 'SP-02',
  looksFor: 'object reads without an owner check',
  historyNote: '',
  run,
};

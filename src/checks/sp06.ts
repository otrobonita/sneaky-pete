// SP-06: a table that holds user data has no row-level security (specification, section 3).

import type { RepositoryView } from '../core/types.js';
import { stackAdapterFor } from '../graph/adapters.js';
import { type CheckOutcome, type Detection, type LaneZeroCheck } from './check.js';

const WHAT = 'A table with a user column has no row-level security enabled.';
const FIX = 'Enable row-level security on the table and add a policy for the caller.';

function run(view: RepositoryView): CheckOutcome {
  const adapter = stackAdapterFor(view);
  if (adapter === null) {
    return { detections: [], filesChecked: 0, skippedSynthetic: [], skippedOutOfScope: 0 };
  }
  const graph = adapter.extract(view);
  const assets = graph.nodes.filter((node) => node.kind === 'asset');
  const detections: Detection[] = [];
  for (const node of assets) {
    if (node.rowLevelSecurity !== false) continue;
    const userData = node.userColumn !== null && node.userColumn !== undefined;
    const tenantData = node.tenantColumn !== null && node.tenantColumn !== undefined;
    if (!userData && !tenantData) continue;
    detections.push({
      detector: 'table-without-row-level-security',
      file: node.location?.file ?? '',
      line: node.location?.startLine ?? 0,
      inHistory: false,
      detail: node.id.replace(/^asset:table:/, ''),
      what: WHAT,
      fix: FIX,
    });
  }
  return { detections, filesChecked: assets.length, skippedSynthetic: [], skippedOutOfScope: 0 };
}

export const sp06: LaneZeroCheck = {
  catalogId: 'SP-06',
  looksFor: 'tables without row-level security',
  historyNote: '',
  run,
};

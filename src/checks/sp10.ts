// SP-10: a query on a table with a tenant column, with no tenant guard and no policy that
// enforces the tenant (specification, section 3).

import type { RepositoryView } from '../core/types.js';
import { defenseDepths } from '../graph/depth.js';
import { stackAdapterFor } from '../graph/adapters.js';
import { type CheckOutcome, type Detection, type LaneZeroCheck } from './check.js';
import { assetsOfSink, entryInfo, sinksFrom } from './graph-support.js';

const WHAT = 'A query reads a table with a tenant column without a tenant guard or policy.';
const FIX = 'Filter by the caller’s tenant and add a data policy that enforces it.';

function run(view: RepositoryView): CheckOutcome {
  const adapter = stackAdapterFor(view);
  if (adapter === null) {
    return { detections: [], filesChecked: 0, skippedSynthetic: [], skippedOutOfScope: 0 };
  }
  const graph = adapter.extract(view);
  const depths = defenseDepths(graph, 'tenant');
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const entries = graph.nodes.filter((node) => node.kind === 'entry');
  const detections: Detection[] = [];
  for (const node of entries) {
    const info = entryInfo(node.id);
    if (info === null) continue;
    for (const sink of sinksFrom(graph, node.id)) {
      const tenantAssets = assetsOfSink(graph, sink).filter((assetId) => {
        const asset = byId.get(assetId);
        return asset !== undefined && asset.tenantColumn !== null && asset.tenantColumn !== undefined;
      });
      if (tenantAssets.length === 0) continue;
      if ((depths.get(sink)?.depth ?? Infinity) !== 0) continue;
      const enforced = tenantAssets.some((assetId) =>
        graph.edges.some((edge) => {
          if (edge.kind !== 'protects' || edge.to !== assetId) return false;
          const guard = byId.get(edge.from);
          return guard !== undefined && (guard.guardKind === 'tenant' || (guard.enforces ?? []).includes('tenant'));
        }),
      );
      if (enforced) continue;
      detections.push({
        detector: 'query-without-tenant-filter',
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

export const sp10: LaneZeroCheck = {
  catalogId: 'SP-10',
  looksFor: 'queries without a tenant filter',
  historyNote: '',
  run,
};

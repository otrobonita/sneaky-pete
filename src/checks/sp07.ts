// SP-07: row-level security is on, but a client policy allows everyone or does not tie the
// caller to the row (specification, section 3).

import type { RepositoryView } from '../core/types.js';
import { stackAdapterFor } from '../graph/adapters.js';
import { type CheckOutcome, type Detection, type LaneZeroCheck } from './check.js';

const WHAT = 'A policy for a client role is always true, or does not refer to the caller’s identity.';
const FIX = 'Make the policy compare the row with auth.uid() or the caller’s JWT claims.';
const IDENTITY = /auth\.uid|auth\.jwt|user_id|owner_id|created_by|auth\.users/i;

function constantTrue(expression: string): boolean {
  let text = expression.trim();
  while (text.startsWith('(') && text.endsWith(')')) text = text.slice(1, -1).trim();
  return text.toLowerCase() === 'true';
}

function clientRole(policy: { roles: string[] }): boolean {
  return policy.roles.some((role) => role === 'anon' || role === 'authenticated' || role === 'public');
}

function run(view: RepositoryView): CheckOutcome {
  const adapter = stackAdapterFor(view);
  if (adapter === null) {
    return { detections: [], filesChecked: 0, skippedSynthetic: [], skippedOutOfScope: 0 };
  }
  const graph = adapter.extract(view);
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const policies = graph.nodes.filter((node) => node.kind === 'guard' && node.guardPlacement === 'data');
  const detections: Detection[] = [];
  for (const node of policies) {
    const policy = node.policy;
    if (policy === undefined || !clientRole(policy)) continue;
    const protects = graph.edges.find((edge) => edge.kind === 'protects' && edge.from === node.id);
    const asset = protects === undefined ? undefined : byId.get(protects.to);
    if (asset === undefined || asset.rowLevelSecurity !== true) continue;
    const expressions = [policy.using, policy.withCheck].filter((value): value is string => value !== null);
    const suspicious =
      expressions.length === 0 ||
      expressions.some((expression) => constantTrue(expression)) ||
      !expressions.some((expression) => IDENTITY.test(expression));
    if (!suspicious) continue;
    detections.push({
      detector: 'policy-allows-everyone',
      file: node.location?.file ?? '',
      line: node.location?.startLine ?? 0,
      inHistory: false,
      detail: node.id.slice(node.id.indexOf('#') + 1),
      what: WHAT,
      fix: FIX,
    });
  }
  return { detections, filesChecked: policies.length, skippedSynthetic: [], skippedOutOfScope: 0 };
}

export const sp07: LaneZeroCheck = {
  catalogId: 'SP-07',
  looksFor: 'row-level policies that allow everyone',
  historyNote: '',
  run,
};

// SP-08: a privileged database key is reachable from client code or exposed under a public
// environment prefix (specification, section 3).

import type { RepositoryView } from '../core/types.js';
import { nextjsSupabase } from '../graph/nextjs-supabase.js';
import { type CheckOutcome, type Detection, type LaneZeroCheck } from './check.js';
import { findKeyExposures } from './key-usage.js';

const WHAT = 'A privileged database key is reachable from client code, or is exposed under a public environment prefix.';
const FIX = 'Keep the privileged key on the server and read it from a server-only environment name.';

function run(view: RepositoryView): CheckOutcome {
  if (!nextjsSupabase.detect(view)) {
    return { detections: [], filesChecked: 0, skippedSynthetic: [], skippedOutOfScope: 0 };
  }
  const exposures = findKeyExposures(view);
  const files = view.list('**').filter((file) => !file.startsWith('.git/')).length;
  const detections: Detection[] = exposures.map((exposure) => ({
    detector: exposure.detector,
    file: exposure.file,
    line: exposure.line,
    inHistory: false,
    detail: exposure.detail,
    what: WHAT,
    fix: FIX,
  }));
  return { detections, filesChecked: files, skippedSynthetic: [], skippedOutOfScope: 0 };
}

export const sp08: LaneZeroCheck = {
  catalogId: 'SP-08',
  looksFor: 'privileged database keys reachable from client code',
  historyNote: '',
  run,
};

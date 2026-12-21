// SP-09: a storage bucket or rules file lets anyone list or write without an identity
// (specification, section 3).

import type { RepositoryView } from '../core/types.js';
import { nextjsSupabase } from '../graph/nextjs-supabase.js';
import { type CheckOutcome, type Detection, type LaneZeroCheck } from './check.js';
import { findOpenStorage } from './storage-rules.js';

const WHAT = 'A storage bucket or policy allows listing or writing without an identity.';
const FIX = 'Make the bucket private and write the policy for an authenticated identity.';

function run(view: RepositoryView): CheckOutcome {
  if (!nextjsSupabase.detect(view)) {
    return { detections: [], filesChecked: 0, skippedSynthetic: [], skippedOutOfScope: 0 };
  }
  const exposures = findOpenStorage(view);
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

export const sp09: LaneZeroCheck = {
  catalogId: 'SP-09',
  looksFor: 'storage buckets and policies open to anyone',
  historyNote: '',
  run,
};

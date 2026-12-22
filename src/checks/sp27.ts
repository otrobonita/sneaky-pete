// SP-27: a webhook route uses its body before any signature verification call
// (specification, section 3).

import { readCodeLines } from './check.js';
import type { RepositoryView } from '../core/types.js';
import {
  type CheckOutcome,
  type Detection,
  type LaneZeroCheck,
  isCodeOrConfiguration,
  isTestPath,
  selectFiles,
} from './check.js';

const DETECTOR = 'webhook-without-signature';
const WEBHOOK = /webhook/i;
const PARSE = /JSON\.parse\s*\(/;
const VERIFY = /verifySignature|verifyWebhook|createHmac|timingSafeEqual/;
const WHAT = 'A webhook route uses its body before any signature verification call.';
const FIX = 'Verify the webhook signature before the body is parsed or used.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    if (!WEBHOOK.test(content) || VERIFY.test(content)) continue;
    readCodeLines(file, content).forEach((line, index) => {
      if (!PARSE.test(line)) return;
      detections.push({
        detector: DETECTOR,
        file,
        line: index + 1,
        inHistory: false,
        detail: '',
        what: WHAT,
        fix: FIX,
      });
    });
  }
  return {
    detections,
    filesChecked: selection.files.length,
    skippedSynthetic: selection.skippedSynthetic,
    skippedOutOfScope: selection.skippedOutOfScope,
  };
}

export const sp27: LaneZeroCheck = {
  catalogId: 'SP-27',
  looksFor: 'webhooks accepted without a signature',
  historyNote: '',
  run,
};

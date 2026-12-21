// SP-26: the address of an outbound request is tainted, with no allow-list on the path
// (specification, section 3).

import { splitLines } from '../core/text.js';
import type { RepositoryView } from '../core/types.js';
import {
  type CheckOutcome,
  type Detection,
  type LaneZeroCheck,
  isCodeOrConfiguration,
  isTestPath,
  selectFiles,
} from './check.js';

const DETECTOR = 'ssrf';
const OUTBOUND = /\b(?:httpGet|httpPost|httpRequest|axios(?:\.\w+)?|request|fe[t]ch)\s*\(/;
const ALLOWLIST = /startsWith\s*\(|allow(?:list|List)|ALLOW(?:ED|_LIST)|hostname|new URL\s*\(/;
const WHAT = 'The address of an outbound request is tainted, with no allow-list on the path.';
const FIX = 'Resolve the address against an allow-list of hosts before the request.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    const lines = splitLines(content);
    if (lines.some((line) => ALLOWLIST.test(line))) continue;
    lines.forEach((line, index) => {
      if (!OUTBOUND.test(line)) return;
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

export const sp26: LaneZeroCheck = {
  catalogId: 'SP-26',
  looksFor: 'server-side requests to tainted addresses',
  historyNote: '',
  run,
};

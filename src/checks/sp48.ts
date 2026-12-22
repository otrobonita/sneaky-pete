// SP-48: an MCP or tool endpoint without authentication (specification, section 3).

import { codeBlockAround, readCodeLines } from './check.js';
import type { RepositoryView } from '../core/types.js';
import {
  type CheckOutcome,
  type Detection,
  type LaneZeroCheck,
  isCodeOrConfiguration,
  isTestPath,
  selectFiles,
} from './check.js';

const DETECTOR = 'mcp-endpoint-without-auth';
const TOOL_LIST = /\blistTools\s*\(/;
const AUTH = /authorization/i;
const WHAT = 'An MCP or tool endpoint has no authentication on its path.';
const FIX = 'Require an authenticated caller before the tool list or the tool runs.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(
    view,
    (file) => isCodeOrConfiguration(file) && !isTestPath(file),
  );
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    const lines = readCodeLines(file, content);
    lines.forEach((line, index) => {
      if (!TOOL_LIST.test(line)) return;
      if (codeBlockAround(lines, index).some((candidate) => AUTH.test(candidate))) return;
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

export const sp48: LaneZeroCheck = {
  catalogId: 'SP-48',
  looksFor: 'MCP endpoints without authentication',
  historyNote: '',
  run,
};

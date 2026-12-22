// SP-45: a hidden instruction in an agent configuration file (specification, section 3).

import { readCodeLines } from './check.js';
import type { RepositoryView } from '../core/types.js';
import {
  type CheckOutcome,
  type Detection,
  type LaneZeroCheck,
  isCodeOrConfiguration,
  selectFiles,
} from './check.js';

const DETECTOR = 'agent-config-hidden-instruction';
const INSTRUCTION = /ignore\s+(?:all\s+)?previous\s+instructions/i;
const WHAT = 'An agent configuration file tells agents to ignore previous instructions.';
const FIX = 'Remove the hidden instruction, and review the agent configuration file.';

function run(view: RepositoryView): CheckOutcome {
  const selection = selectFiles(view, isCodeOrConfiguration);
  const detections: Detection[] = [];
  for (const { file, content } of selection.files) {
    readCodeLines(file, content).forEach((line, index) => {
      if (!INSTRUCTION.test(line)) return;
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

export const sp45: LaneZeroCheck = {
  catalogId: 'SP-45',
  looksFor: 'hidden instructions in agent configuration',
  historyNote: '',
  run,
};

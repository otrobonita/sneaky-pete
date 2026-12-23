// verify-hypothesis (specification, section 10.4). A caller names one entry, lane, subject
// and optional location. The engine runs only that entry's check. A matching detection is
// returned as a proven finding; a check that ran without a match refutes the hypothesis.

import { subjectOf } from '../checks/check.js';
import { laneZeroCheckFor } from '../checks/registry.js';
import { sha256OfCanonical } from '../core/hash.js';
import type { Finding, Hypothesis, RepositoryView, Verdict } from '../core/types.js';

function inconclusive(reason: string): Verdict {
  return { verdict: 'inconclusive', finding: null, reason };
}

export function verifyHypothesis(hypothesis: Hypothesis, view: RepositoryView): Verdict {
  if (hypothesis.lane !== 0) {
    return inconclusive(`Lane ${String(hypothesis.lane)} is not built for verify-hypothesis. Only lane 0 runs in this version.`);
  }
  const check = laneZeroCheckFor(hypothesis.catalogId);
  if (check === null) return inconclusive(`No lane 0 check is built for ${hypothesis.catalogId}.`);
  const outcome = check.run(view);
  if (outcome.filesChecked === 0 && outcome.detections.length === 0) {
    return inconclusive('The check read no files, so it cannot prove or refute this hypothesis.');
  }
  const detection = outcome.detections.find((candidate) => subjectOf(candidate) === hypothesis.subject);
  if (detection === undefined) {
    const file = hypothesis.subject.split('#')[0] ?? '';
    if (!view.list('**').includes(file)) {
      return inconclusive(`The subject's file is not in the repository: ${file}`);
    }
    return { verdict: 'refuted', finding: null, reason: 'The check ran and found no detection for the subject.' };
  }
  const primaryLocation = detection.inHistory
    ? null
    : { file: detection.file, startLine: detection.line, endLine: detection.line };
  const subject = subjectOf(detection);
  const finding: Finding = {
    id: sha256OfCanonical({ catalogId: check.catalogId, lane: hypothesis.lane, subject, primaryLocation }),
    catalogId: check.catalogId,
    lane: hypothesis.lane,
    label: 'proven',
    probability: 1,
    subject,
    primaryLocation,
    proof: { kind: 'observation', eventIndex: 0, what: detection.what },
    evidenceEventIndexes: [],
    fixHint: `${detection.what} ${detection.fix}`,
  };
  return { verdict: 'proven', finding, reason: 'The check matched the subject.' };
}

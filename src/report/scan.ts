// The lane 0 scan: read a repository, run the built checks, and write a report that carries
// its own evidence chain (specification, sections 2.6, 7.7 and 9.2).
//
// Everything this function uses is an explicit input. It reads no clock and no file, so the
// same inputs give the same bytes.

import { type LaneZeroCheck, subjectOf } from '../checks/check.js';
import { LANE_ZERO_CHECKS } from '../checks/registry.js';
import { roundSix } from '../core/canonical.js';
import { FAMILY_IDS, catalogDigest, lanesOf } from '../core/catalog.js';
import { UNCALIBRATED_PRIOR, fuse, labelFor } from '../core/formulas.js';
import { sha256OfCanonical } from '../core/hash.js';
import { compareCodeUnits } from '../core/text.js';
import type {
  Catalog,
  CatalogId,
  ContentStamp,
  CoverageRow,
  FamilyEstimate,
  Finding,
  JsonValue,
  Lane,
  RecallMatrix,
  RunHeader,
  RunReport,
  RunSummary,
  SourceLocation,
  Trigger,
} from '../core/types.js';
import type { RepositoryReader } from '../repo/reader.js';
import { Ledger } from './ledger.js';

export const LANE: Lane = 0;

export const NOT_BUILT_REASON = 'The lane 0 check for this entry is not built yet.';
export const NO_LANE_ZERO_RULE_REASON = 'This entry has no lane 0 rule in version 1.';
export const NO_FILES_CHECKED_REASON = 'The lane 0 check read 0 files.';

export interface ScanInput {
  reader: RepositoryReader;
  catalog: Catalog;
  recall: RecallMatrix;
  seed: number;
  /** A full date and time in UTC with milliseconds. The only clock value in the report. */
  now: string;
  repositoryCommit: string | null;
  trigger: Trigger;
  /** The gate steps the caller ran before the scan, by name. Recorded as they are. */
  gateSteps: readonly string[];
  checks?: readonly LaneZeroCheck[];
  /** Receives one line in words before each check. */
  onProgress?: (line: string) => void;
}

/** Raised when the content does not fit together. The run is refused. */
export class StaleContentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StaleContentError';
  }
}

function asPayload(value: unknown): Record<string, JsonValue> {
  return value as Record<string, JsonValue>;
}

function compareFindings(a: Finding, b: Finding): number {
  return (
    compareCodeUnits(a.catalogId, b.catalogId) ||
    compareCodeUnits(a.subject, b.subject) ||
    compareCodeUnits(a.id, b.id)
  );
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? `1 ${one}` : `${String(count)} ${many}`;
}

export function scanLaneZero(input: ScanInput): RunReport {
  const { reader, catalog, recall, seed, now, repositoryCommit, trigger } = input;
  const checks = input.checks ?? LANE_ZERO_CHECKS;

  // The likelihood ratio of every check must come from a count on this catalog version.
  if (recall.catalogVersion !== catalog.catalogVersion) {
    throw new StaleContentError(
      `The recall matrix was counted for catalog ${recall.catalogVersion}, and the catalog is ${catalog.catalogVersion}.`,
    );
  }
  const ratios = new Map<CatalogId, number>();
  for (const check of checks) {
    const row = recall.rows.find((r) => r.catalogId === check.catalogId && r.lane === LANE);
    if (row === undefined) {
      throw new StaleContentError(`The recall matrix has no lane 0 row for ${check.catalogId}.`);
    }
    ratios.set(check.catalogId, row.likelihoodRatio);
  }

  const content: ContentStamp = {
    catalogVersion: catalog.catalogVersion,
    catalogDigest: catalogDigest(catalog),
    snapshots: [],
    override: null,
  };
  const run: RunHeader = {
    runId: sha256OfCanonical({ seed, now, repositoryCommit, trigger }),
    mode: 'manual',
    trigger,
    content,
    seed,
    now,
    lanes: [LANE],
    repositoryCommit,
    scopeTokenId: null,
    jurisdictionPack: null,
    priors: 'uncalibrated',
  };

  const ledger = new Ledger();
  ledger.append('run-started', asPayload(run));
  ledger.append('trigger-received', asPayload(trigger));
  ledger.append('scope-checked', { lanes: [LANE], decision: 'allowed', steps: [...input.gateSteps] });

  const records = reader.fileRecords();
  const fileEvent = new Map<string, number>();
  for (const record of records) {
    fileEvent.set(record.file, ledger.append('file-read', asPayload(record)));
  }

  const findings: Finding[] = [];
  const seen = new Set<string>();
  const coverageNotes = new Map<CatalogId, string>();
  const noFilesChecked = new Set<CatalogId>();
  for (const entry of catalog.entries) {
    const check = checks.find((candidate) => candidate.catalogId === entry.id);
    if (check === undefined) continue;
    input.onProgress?.(
      `Checking ${plural(records.length, 'file', 'files')} for ${check.looksFor} · lane 0 · read-only`,
    );
    const outcome = check.run(reader);
    if (outcome.filesChecked === 0 && outcome.detections.length === 0 && outcome.skippedSynthetic.length === 0) {
      noFilesChecked.add(check.catalogId);
    }
    const checkEvent = ledger.nextIndex;
    const ratio = ratios.get(check.catalogId) ?? 1;
    const probability = roundSix(fuse(UNCALIBRATED_PRIOR, new Map([[LANE, [ratio]]])));
    let recorded = 0;
    for (const detection of outcome.detections) {
      const subject = subjectOf(detection);
      const primaryLocation: SourceLocation | null = detection.inHistory
        ? null
        : { file: detection.file, startLine: detection.line, endLine: detection.line };
      const id = sha256OfCanonical({ catalogId: check.catalogId, lane: LANE, subject, primaryLocation });
      if (seen.has(id)) continue;
      seen.add(id);
      const fileIndex = fileEvent.get(detection.file);
      findings.push({
        id,
        catalogId: check.catalogId,
        lane: LANE,
        label: labelFor(probability, false),
        probability,
        subject,
        primaryLocation,
        proof: null, // a rule that reads text gives no proof (section 6.6)
        evidenceEventIndexes: fileIndex === undefined ? [checkEvent] : [fileIndex, checkEvent],
        fixHint: `${detection.what} ${detection.fix}`,
      });
      recorded++;
    }
    ledger.append('check-ran', {
      catalogId: check.catalogId,
      lane: LANE,
      filesChecked: outcome.filesChecked,
      skippedOutOfScope: outcome.skippedOutOfScope,
      skippedSynthetic: [...outcome.skippedSynthetic].sort(compareCodeUnits),
      historyRead: reader.historyAvailable,
      findings: recorded,
    });
    const notes: string[] = [];
    if (!reader.historyAvailable && check.historyNote !== '') notes.push(check.historyNote);
    if (outcome.skippedSynthetic.length > 0) {
      notes.push(
        outcome.skippedSynthetic.length === 1
          ? '1 file carries the synthetic-fixture marker and was left out.'
          : `${String(outcome.skippedSynthetic.length)} files carry the synthetic-fixture marker and were left out.`,
      );
    }
    coverageNotes.set(check.catalogId, notes.join(' '));
  }

  findings.sort(compareFindings);
  for (const finding of findings) {
    ledger.append('finding-recorded', {
      findingId: finding.id,
      catalogId: finding.catalogId,
      label: finding.label,
      digest: sha256OfCanonical(finding),
    });
  }

  const coverage: CoverageRow[] = catalog.entries.map((entry) => {
    if (noFilesChecked.has(entry.id)) {
      return { catalogId: entry.id, lane: LANE, state: 'not tested', reason: NO_FILES_CHECKED_REASON };
    }
    const note = coverageNotes.get(entry.id);
    if (note !== undefined) return { catalogId: entry.id, lane: LANE, state: 'tested', reason: note };
    if (!lanesOf(entry).includes(LANE)) {
      return { catalogId: entry.id, lane: LANE, state: 'cannot test', reason: NO_LANE_ZERO_RULE_REASON };
    }
    return { catalogId: entry.id, lane: LANE, state: 'not tested', reason: NOT_BUILT_REASON };
  });

  const summary: RunSummary = {
    proven: findings.filter((finding) => finding.label === 'proven').length,
    probable: findings.filter((finding) => finding.label === 'probable').length,
    indicators: findings.filter((finding) => finding.label === 'indicator').length,
    notTested: coverage.filter((row) => row.state !== 'tested').length,
  };

  const familyOf = new Map(catalog.entries.map((entry) => [entry.id, entry.family]));
  const estimates: FamilyEstimate[] = FAMILY_IDS.map((family) => ({
    family,
    // Indicators are listed apart and never counted.
    found: findings.filter((finding) => familyOf.get(finding.catalogId) === family && finding.label !== 'indicator')
      .length,
    recall: null,
    recallInterval: null,
    estimatedMissed: null,
  }));

  const fixSet: RunReport['fixSet'] = null; // needs the attack paths of the graph (section 7.9)

  // The counts of what the reader took in and left out. A folder without a git directory keeps
  // exactly the keys it had before, so its report stays byte for byte the same.
  const files: Record<string, JsonValue> = {
    read: records.length,
    binary: reader.skipped.binary,
    tooLarge: reader.skipped.tooLarge,
    links: reader.skipped.links,
  };
  if ((reader.skipped.ignored ?? 0) > 0) files['ignored'] = reader.skipped.ignored ?? 0;
  if ((reader.skipped.invalidNames ?? 0) > 0) files['invalidNames'] = reader.skipped.invalidNames ?? 0;
  if (reader.gitIndex !== null) {
    files['trackedIgnored'] = reader.gitIndex.trackedIgnored;
    if (reader.gitIndex.note !== null) files['note'] = reader.gitIndex.note;
  }
  if (reader.historyNote !== null) files['historyNote'] = reader.historyNote;

  ledger.append('run-finished', {
    summary: asPayload(summary),
    findingsDigest: sha256OfCanonical(findings),
    coverageDigest: sha256OfCanonical(coverage),
    estimatesDigest: sha256OfCanonical(estimates),
    fixSetDigest: sha256OfCanonical(fixSet),
    files,
  });

  return {
    version: 'sneaky-pete.report.v1',
    run,
    summary,
    findings,
    coverage,
    estimates,
    fixSet,
    evidence: ledger.all(),
    evidenceRoot: ledger.root,
    signature: null,
  };
}

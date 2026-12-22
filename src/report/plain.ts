// The plain-language report of section 9.4 of the specification: seven sections, verdict first.
// It is written from the report and the catalog alone, so the same report gives the same text.

import { FAMILY_IDS, FAMILY_TITLES } from '../core/catalog.js';
import { compareCodeUnits } from '../core/text.js';
import type { Catalog, CatalogEntry, CoverageRow, Finding, FindingLabel, RunReport } from '../core/types.js';

const LABEL_ORDER: readonly FindingLabel[] = ['proven', 'probable', 'indicator'];

/** How many marked files the plain report lists by name. The JSON report names all of them. */
export const MARKED_FILES_SHOWN = 20;

function count(n: number, one: string, many: string): string {
  return n === 1 ? `1 ${one}` : `${String(n)} ${many}`;
}

function placeOf(finding: Finding): string {
  if (finding.primaryLocation === null) {
    const file = finding.subject.split('#')[0] ?? '';
    return `${file} (in git history only)`;
  }
  return `${finding.primaryLocation.file}:${String(finding.primaryLocation.startLine)}`;
}

function idList(rows: readonly CoverageRow[]): string {
  return rows.map((row) => row.catalogId).join(', ');
}

export function renderPlain(report: RunReport, catalog: Catalog): string {
  const entries = new Map<string, CatalogEntry>(catalog.entries.map((entry) => [entry.id, entry]));
  const titleOf = (id: string): string => entries.get(id)?.title ?? '(not in the catalog)';
  const { summary, findings, coverage, run } = report;
  const tested = coverage.filter((row) => row.state === 'tested');
  const notTested = coverage.filter((row) => row.state === 'not tested');
  const cannotTest = coverage.filter((row) => row.state === 'cannot test');
  const counted = findings.filter((finding) => finding.label !== 'indicator');
  const total = coverage.length;
  const out: string[] = [];
  const line = (text = ''): void => {
    out.push(text);
  };

  line('SNEAKY PETE REPORT');
  line();

  // 1. The verdict.
  line('1. Verdict');
  line();
  const share = `${String(tested.length)} of the ${String(total)} catalog entries were tested, and ${String(summary.notTested)} ${summary.notTested === 1 ? 'was' : 'were'} not.`;
  if (counted.length === 0) {
    line(`No proven or probable finding. ${share}`);
    line('This is not a clean bill of health: it says nothing about the entries that were not tested.');
  } else {
    line(
      `${count(summary.proven, 'proven finding', 'proven findings')} and ${count(summary.probable, 'probable finding', 'probable findings')}. ${share}`,
    );
    const first = counted[0];
    if (first !== undefined) {
      line(`Fix first: ${first.catalogId} at ${placeOf(first)}. ${first.fixHint}`);
    }
  }
  if (summary.indicators > 0) {
    line(`${count(summary.indicators, 'indicator is', 'indicators are')} listed apart and not counted.`);
  }
  line();

  // 2. What was tested, and what was not.
  line('2. What was tested, and what was not');
  line();
  const files = report.evidence.filter((event) => event.kind === 'file-read').length;
  line(
    `Lane 0 only: the repository was read. Nothing was run and no request was sent. ${count(files, 'file was', 'files were')} read.`,
  );
  const finished = report.evidence[report.evidence.length - 1];
  const left = finished?.payload['files'];
  if (typeof left === 'object' && left !== null && !Array.isArray(left)) {
    const binary = Number(left['binary'] ?? 0);
    const tooLarge = Number(left['tooLarge'] ?? 0);
    const links = Number(left['links'] ?? 0);
    if (binary + tooLarge + links > 0) {
      line(
        `Left out: ${count(binary, 'binary file', 'binary files')}, ${count(tooLarge, 'file over the size limit', 'files over the size limit')} and ${count(links, 'link', 'links')}.`,
      );
    }
    const ignored = Number(left['ignored'] ?? 0);
    if (ignored > 0) {
      line(`Left out by ignore rules or a skipped folder: ${count(ignored, 'file', 'files')}.`);
    }
    const invalidNames = Number(left['invalidNames'] ?? 0);
    if (invalidNames > 0) {
      line(`Left out because the file name could not be decoded: ${count(invalidNames, 'file', 'files')}.`);
    }
    const trackedIgnored = Number(left['trackedIgnored'] ?? 0);
    if (trackedIgnored > 0) {
      line(
        `Read despite an ignore rule, because the git index tracks ${count(trackedIgnored, 'file', 'files')}.`,
      );
    }
    const note = left['note'];
    if (typeof note === 'string' && note !== '') line(note);
    const historyNote = left['historyNote'];
    if (typeof historyNote === 'string' && historyNote !== '') line(historyNote);
  }
  line();
  line(`Tested (${String(tested.length)}):`);
  for (const row of tested) {
    line(`  ${row.catalogId}  ${titleOf(row.catalogId)}`);
    if (row.reason !== '') line(`         Left out: ${row.reason}`);
  }
  // The marker takes a file out of every check, so the report names each file that carries it.
  const marked = new Set<string>();
  for (const event of report.evidence) {
    const names = event.kind === 'check-ran' ? event.payload['skippedSynthetic'] : undefined;
    if (Array.isArray(names)) for (const name of names) marked.add(String(name));
  }
  if (marked.size > 0) {
    const names = [...marked].sort(compareCodeUnits);
    const shown = names.slice(0, MARKED_FILES_SHOWN);
    line();
    line(`Left out because of the synthetic-fixture marker (${count(names.length, 'file', 'files')}):`);
    for (const name of shown) line(`  ${name}`);
    if (names.length > shown.length) {
      line(`  and ${String(names.length - shown.length)} more, each named in a check-ran event of the JSON report`);
    }
    line('  Anyone can put that marker in a file. Check that each of these is a fixture.');
  }
  line();
  line(`Not tested (${String(notTested.length)}):`);
  const reasons = [...new Set(notTested.map((row) => row.reason))];
  for (const reason of reasons) {
    line(`  ${reason}`);
    line(`  ${idList(notTested.filter((row) => row.reason === reason))}`);
  }
  line();
  line(`Cannot test (${String(cannotTest.length)}):`);
  for (const row of cannotTest) {
    line(`  ${row.catalogId}  ${titleOf(row.catalogId)}. ${row.reason}`);
  }
  line();

  // 3. Fix these first.
  line('3. Fix these first');
  line();
  if (report.fixSet === null) {
    line('The minimum fix set is not built yet. It needs the attack paths of the security property graph.');
    line(
      counted.length === 0
        ? 'There is no finding to order.'
        : 'Until then, the findings are listed in catalog order below.',
    );
  } else {
    line(
      `${count(report.fixSet.findingIds.length, 'fix closes', 'fixes close')} ${String(report.fixSet.pathsClosed)} of ${String(report.fixSet.pathsTotal)} attack paths.`,
    );
    for (const id of report.fixSet.findingIds) line(`  ${id}`);
  }
  line();

  // 4. Findings by family, proven first.
  line('4. Findings by family');
  line();
  if (findings.length === 0) line('None.');
  for (const family of FAMILY_IDS) {
    const inFamily = findings.filter((finding) => entries.get(finding.catalogId)?.family === family);
    if (inFamily.length === 0) continue;
    line(`${family}. ${FAMILY_TITLES[family]}`);
    for (const label of LABEL_ORDER) {
      for (const finding of inFamily.filter((candidate) => candidate.label === label)) {
        line();
        line(`  ${finding.label} (${finding.probability.toFixed(6)})  ${finding.catalogId}  ${titleOf(finding.catalogId)}`);
        line(`  Where: ${placeOf(finding)}`);
        line(`  ${finding.fixHint}`);
        line(`  Finding ${finding.id}`);
      }
    }
    line();
  }
  if (findings.length === 0) line();
  if (findings.some((finding) => finding.label !== 'proven')) {
    line(
      run.priors === 'uncalibrated'
        ? 'The probabilities use uncalibrated priors: 0.5 for every entry, because no base rate has been measured yet.'
        : 'The probabilities use measured priors.',
    );
    line('A probable finding is a pattern match with no proof. Read the line before acting on it.');
    line();
  }

  // 5. What was probably missed.
  line('5. What was probably missed');
  line();
  const withEstimate = report.estimates.filter((estimate) => estimate.estimatedMissed !== null);
  if (withEstimate.length === 0) {
    line('No estimate is given. The bench has no recall figure for a whole family yet.');
  }
  for (const estimate of withEstimate) {
    const interval = estimate.recallInterval;
    line(
      `  ${estimate.family}. ${FAMILY_TITLES[estimate.family]}: found ${String(estimate.found)}, estimated missed ${String(estimate.estimatedMissed)}` +
        (interval === null ? '' : `, recall between ${interval[0].toFixed(6)} and ${interval[1].toFixed(6)}`),
    );
  }
  line('Recall is counted on synthetic fixtures written by this project. It is an upper bound for recall on real code.');
  line();

  // 6. When a manual pen-test is needed.
  line('6. When a manual pen-test is needed');
  line();
  const untouched = FAMILY_IDS.filter(
    (family) => !tested.some((row) => entries.get(row.catalogId)?.family === family),
  );
  if (untouched.length === 0 && cannotTest.length === 0 && notTested.length === 0) {
    line('Every entry was tested in this lane. A manual test is still needed for what no catalog covers.');
  } else {
    line('Now, for anything this run did not test. This run does not replace a penetration test.');
    if (untouched.length > 0) {
      line(`  Families with no tested entry: ${untouched.map((family) => `${family} (${FAMILY_TITLES[family]})`).join(', ')}.`);
    }
    if (cannotTest.length > 0) {
      line(`  Entries this lane cannot test: ${idList(cannotTest)}.`);
    }
    line('  Nothing was confirmed by a request. Lanes 1 and 2 are not built.');
  }
  line();

  // 7. The evidence.
  line('7. Evidence');
  line();
  line(`Evidence root:  ${report.evidenceRoot}`);
  line(`Run:            ${run.runId}`);
  line(`Trigger:        ${run.trigger.kind}, from ${run.trigger.source}`);
  line(`Time (now):     ${run.now}`);
  line(`Seed:           ${String(run.seed)}`);
  line(`Commit:         ${run.repositoryCommit ?? 'none (not a git repository, or no commit yet)'}`);
  line(`Catalog:        version ${run.content.catalogVersion}, digest ${run.content.catalogDigest}`);
  line(
    `Snapshots:      ${run.content.snapshots.length === 0 ? 'none' : run.content.snapshots.map((snapshot) => `${snapshot.name} (cut-off ${snapshot.cutoff}, ${String(snapshot.ageDays)} of ${String(snapshot.maxAgeDays)} days)`).join(', ')}`,
  );
  line(`Signature:      ${report.signature ?? 'none (unsigned report)'}`);
  line();
  line('To verify: run the scan again on the same commit with the same seed and the same time.');
  line('The JSON report is then identical, byte for byte. The report holds its whole evidence chain:');
  line(`${count(report.evidence.length, 'event', 'events')}, each hashed together with the one before it.`);
  return `${out.join('\n')}\n`;
}

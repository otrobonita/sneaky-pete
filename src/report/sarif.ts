// SARIF 2.1.0 for a run report (specification, section 9.3).
// One rule per catalog entry, one result per finding. A structural proof becomes a code flow.

import type { Catalog, JsonValue, RunReport, SourceLocation } from '../core/types.js';

function physicalLocation(location: SourceLocation): Record<string, JsonValue> {
  return {
    physicalLocation: {
      artifactLocation: { uri: location.file },
      region: { startLine: location.startLine, endLine: location.endLine },
    },
  };
}

function codeFlows(report: RunReport): Record<string, JsonValue>[] {
  const flows: Record<string, JsonValue>[] = [];
  for (const finding of report.findings) {
    if (finding.proof?.kind !== 'structural' || finding.proof.path.length === 0) continue;
    flows.push({
      findingId: finding.id,
      codeFlow: {
        threadFlows: [
          {
            locations: finding.proof.path.map((step) => {
              const location: Record<string, JsonValue> = {};
              if (step.location !== null) {
                location['physicalLocation'] = physicalLocation(step.location)['physicalLocation'] as JsonValue;
              }
              location['message'] = { text: step.nodeId };
              return { location };
            }),
          },
        ],
      },
    });
  }
  return flows;
}

/** The SARIF log object for a run report. */
export function sarifLog(report: RunReport, catalog: Catalog): Record<string, JsonValue> {
  const flowById = new Map<string, Record<string, JsonValue>>();
  for (const flow of codeFlows(report)) flowById.set(String(flow['findingId']), flow['codeFlow'] as Record<string, JsonValue>);
  const rules = catalog.entries.map((entry) => ({
    id: entry.id,
    name: entry.title,
    shortDescription: { text: entry.title },
    fullDescription: { text: `${entry.title}. ${entry.whyRulesMissIt}` },
    properties: {
      family: entry.family,
      cwe: entry.cwe,
      owaspTop10_2025: entry.owaspTop10_2025,
    },
  }));
  const ruleIndex = new Map(catalog.entries.map((entry, index) => [entry.id, index]));
  const results = report.findings.map((finding) => {
    const result: Record<string, JsonValue> = {
      ruleId: finding.catalogId,
      ruleIndex: ruleIndex.get(finding.catalogId) ?? 0,
      level: finding.label === 'proven' ? 'error' : finding.label === 'probable' ? 'warning' : 'note',
      message: { text: finding.fixHint },
      partialFingerprints: { 'sneaky-pete/finding': finding.id },
      properties: {
        label: finding.label,
        probability: finding.probability,
        lane: finding.lane,
        evidenceRoot: report.evidenceRoot,
      },
    };
    if (finding.primaryLocation !== null) result['locations'] = [physicalLocation(finding.primaryLocation)];
    const flow = flowById.get(finding.id);
    if (flow !== undefined) result['codeFlows'] = [flow];
    return result;
  });
  const run: Record<string, JsonValue> = {
    tool: { driver: { name: 'sneaky-pete', version: '0.3.0', rules } },
    results,
    properties: {
      runId: report.run.runId,
      evidenceRoot: report.evidenceRoot,
      catalogVersion: report.run.content.catalogVersion,
    },
  };
  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [run],
  };
}

export function renderSarif(report: RunReport, catalog: Catalog): string {
  const log = sarifLog(report, catalog);
  return `${JSON.stringify(log, null, 2)}\n`;
}

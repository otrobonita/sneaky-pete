// SP-ACC-016 (second part): rendered SARIF 2.1.0 validates against the official schema, and
// every report has a coverage row for each catalog entry and requested lane (section 9.3).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { generateTwin, TWIN_ENTRIES } from '../src/bench/twins.js';
import { canonicalize } from '../src/core/canonical.js';
import type { Finding, RunReport } from '../src/core/types.js';
import { renderSarif, sarifLog } from '../src/report/sarif.js';
import { CATALOG, ROOT, scanTree } from './helpers.js';

type Obj = Record<string, unknown>;

const schema = JSON.parse(readFileSync(join(ROOT, 'schemas/sarif-2.1.0.json'), 'utf8')) as Obj;

function isObject(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function lookupRef(ref: string): unknown {
  const parts = ref.replace(/^#\//, '').split('/');
  let node: unknown = schema;
  for (const part of parts) node = isObject(node) ? node[part] : undefined;
  return node;
}

function typeMatches(type: string, value: unknown): boolean {
  if (type === 'null') return value === null;
  if (type === 'array') return Array.isArray(value);
  if (type === 'object') return isObject(value);
  if (type === 'integer') return typeof value === 'number' && Number.isInteger(value);
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value);
  return typeof value === type;
}

function validate(value: unknown, rule: unknown, path: string, errors: string[]): void {
  if (rule === true) return;
  if (rule === false) {
    errors.push(`${path}: no value is allowed here`);
    return;
  }
  if (!isObject(rule)) {
    errors.push(`${path}: not a schema`);
    return;
  }
  if (typeof rule['$ref'] === 'string') {
    validate(value, lookupRef(rule['$ref']), path, errors);
    return;
  }
  const declared = rule['type'];
  if (typeof declared === 'string' && !typeMatches(declared, value)) {
    errors.push(`${path}: expected ${declared}`);
    return;
  }
  if (Array.isArray(declared) && !declared.some((type) => typeof type === 'string' && typeMatches(type, value))) {
    errors.push(`${path}: expected one of ${declared.join(', ')}`);
    return;
  }
  if (Array.isArray(rule['enum']) && !rule['enum'].some((option) => canonicalize(option) === canonicalize(value))) {
    errors.push(`${path}: not one of the allowed values`);
  }
  if (Array.isArray(rule['anyOf'])) {
    const valid = rule['anyOf'].filter((option) => {
      const local: string[] = [];
      validate(value, option, path, local);
      return local.length === 0;
    });
    if (valid.length === 0) errors.push(`${path}: no anyOf branch matched`);
  }
  if (Array.isArray(rule['oneOf'])) {
    const valid = rule['oneOf'].filter((option) => {
      const local: string[] = [];
      validate(value, option, path, local);
      return local.length === 0;
    });
    if (valid.length !== 1) errors.push(`${path}: expected exactly one oneOf branch`);
  }
  if (typeof value === 'string') {
    if (typeof rule['pattern'] === 'string' && !new RegExp(rule['pattern']).test(value)) {
      errors.push(`${path}: pattern ${rule['pattern']} did not match`);
    }
    if (rule['format'] === 'date-time' && Number.isNaN(Date.parse(value))) errors.push(`${path}: not a date-time`);
    if (rule['format'] === 'uri' || rule['format'] === 'uri-reference') {
      try {
        new URL(value, 'https://example.invalid/');
      } catch {
        errors.push(`${path}: not a URI`);
      }
    }
  }
  if (typeof value === 'number') {
    if (typeof rule['minimum'] === 'number' && value < rule['minimum']) errors.push(`${path}: below minimum`);
    if (typeof rule['maximum'] === 'number' && value > rule['maximum']) errors.push(`${path}: above maximum`);
  }
  if (Array.isArray(value)) {
    if (typeof rule['minItems'] === 'number' && value.length < rule['minItems']) errors.push(`${path}: too few items`);
    if (rule['uniqueItems'] === true) {
      const keys = new Set(value.map((item) => canonicalize(item)));
      if (keys.size !== value.length) errors.push(`${path}: items are not unique`);
    }
    if (rule['items'] !== undefined && !Array.isArray(rule['items'])) {
      value.forEach((item, index) => validate(item, rule['items'], `${path}[${String(index)}]`, errors));
    }
  }
  if (isObject(value)) {
    const properties = isObject(rule['properties']) ? rule['properties'] : {};
    for (const key of Array.isArray(rule['required']) ? rule['required'] : []) {
      if (!(key in value)) errors.push(`${path}: missing ${String(key)}`);
    }
    for (const [key, child] of Object.entries(value)) {
      if (key in properties) {
        validate(child, properties[key], `${path}.${key}`, errors);
      } else if (rule['additionalProperties'] === false) {
        errors.push(`${path}: extra property ${key}`);
      } else if (isObject(rule['additionalProperties'])) {
        validate(child, rule['additionalProperties'], `${path}.${key}`, errors);
      }
    }
  }
}

function errorsOf(log: unknown): string[] {
  const errors: string[] = [];
  validate(log, schema, '$', errors);
  return errors;
}

function sampleReport(): RunReport {
  return scanTree(generateTwin('SP-16', 1).vulnerable, { seed: 1 });
}

describe('SP-ACC-016: rendered SARIF 2.1.0 and the coverage rows', () => {
  it('renders a SARIF log that validates against the official 2.1.0 schema', () => {
    const report = sampleReport();
    const log = sarifLog(report, CATALOG);
    assert.deepEqual(errorsOf(log), []);
    assert.equal(log['version'], '2.1.0');
    const parsed = JSON.parse(renderSarif(report, CATALOG)) as Obj;
    assert.deepEqual(parsed, log);
    assert.equal(renderSarif(report, CATALOG), renderSarif(report, CATALOG));

    const runs = log['runs'] as Obj[];
    assert.equal(runs.length, 1);
    const run = runs[0] as Obj;
    const tool = run['tool'] as Obj;
    const driver = tool['driver'] as Obj;
    assert.equal(driver['name'], 'sneaky-pete');
    const rules = driver['rules'] as Obj[];
    assert.deepEqual(rules.map((rule) => rule['id']), CATALOG.entries.map((entry) => entry.id));
    const results = run['results'] as Obj[];
    assert.equal(results.length, report.findings.length);
    const result = results[0] as Obj;
    const finding = report.findings[0] as Finding;
    assert.equal(result['ruleId'], finding.catalogId);
    assert.equal(result['level'], 'warning');
    assert.deepEqual(result['partialFingerprints'], { 'sneaky-pete/finding': finding.id });
    assert.deepEqual(result['properties'], {
      label: finding.label,
      probability: finding.probability,
      lane: finding.lane,
      evidenceRoot: report.evidenceRoot,
    });
    assert.equal((result['message'] as Obj)['text'], finding.fixHint);
  });

  it('maps proven to error, probable to warning, indicator to note, and a structural proof to a code flow', () => {
    const report = sampleReport();
    const base = report.findings[0] as Finding;
    const structural = {
      kind: 'structural' as const,
      guardKind: 'authn' as const,
      defenseDepth: 0 as const,
      path: [
        { nodeId: 'entry:POST /items', location: { file: 'src/app.ts', startLine: 10, endLine: 12 } },
        { nodeId: 'sink:write:items', location: null },
      ],
    };
    const findings: Finding[] = [
      { ...base, id: 'proven-one', label: 'proven', probability: 1, proof: structural },
      { ...base, id: 'probable-one', label: 'probable', probability: 0.7, proof: null },
      { ...base, id: 'indicator-one', label: 'indicator', probability: 0.2, proof: null },
    ];
    const log = sarifLog({ ...report, findings }, CATALOG);
    assert.deepEqual(errorsOf(log), []);
    const run = (log['runs'] as Obj[])[0] as Obj;
    const results = run['results'] as Obj[];
    assert.deepEqual(results.map((result) => result['level']), ['error', 'warning', 'note']);
    const flows = results[0]?.['codeFlows'] as Obj[];
    assert.equal(flows.length, 1);
    const threads = flows[0]?.['threadFlows'] as Obj[];
    const locations = threads[0]?.['locations'] as Obj[];
    assert.equal(locations.length, 2);
    assert.equal((locations[0]?.['location'] as Obj)['physicalLocation'] !== undefined, true);
    assert.equal((locations[1]?.['location'] as Obj)['physicalLocation'], undefined);
    assert.equal((locations[1]?.['location'] as Obj)['message'] !== undefined, true);
  });

  it('gives every report one coverage row for each catalog entry and requested lane', () => {
    let reports = 0;
    for (let index = 0; index < TWIN_ENTRIES.length; index += 1) {
      const pair = generateTwin(TWIN_ENTRIES[index] as (typeof TWIN_ENTRIES)[number], (index % 25) + 1);
      for (const kind of ['vulnerable', 'fixed'] as const) {
        const report = scanTree(pair[kind], { seed: index });
        const lanes = report.run.lanes;
        assert.equal(report.coverage.length, CATALOG.entries.length * lanes.length, `report ${String(index)} ${kind}`);
        const seen = new Set(report.coverage.map((row) => `${row.catalogId}:${String(row.lane)}`));
        assert.equal(seen.size, report.coverage.length);
        for (const entry of CATALOG.entries) {
          for (const lane of lanes) assert.ok(seen.has(`${entry.id}:${String(lane)}`), `${entry.id} lane ${String(lane)}`);
        }
        reports += 1;
      }
    }
    assert.equal(reports, 100);
  });

  it('rejects a SARIF log that departs from the schema', () => {
    const log = sarifLog(sampleReport(), CATALOG) as Obj;
    assert.ok(errorsOf({ ...log, version: '2.0.0' }).length > 0);
    assert.ok(errorsOf({ ...log, runs: [{ ...(log['runs'] as Obj[])[0], tool: {} }] }).length > 0);
    const mutated = JSON.parse(JSON.stringify(log)) as Obj;
    const run = (mutated['runs'] as Obj[])[0] as Obj;
    const result = (run['results'] as Obj[])[0] as Obj;
    result['level'] = 'fatal';
    assert.ok(errorsOf(mutated).length > 0);
  });
});

import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { builtCatalogIds, laneZeroCheckFor } from '../src/checks/registry.js';
import { CATALOG_FILE, ContentError, parseCatalog, readEngineVersion } from '../src/content/load.js';
import {
  CATALOG_SIZE,
  FAMILY_IDS,
  catalogDigest,
  catalogIdAt,
  familyAt,
  lanesOf,
  validateCatalog,
} from '../src/core/catalog.js';
import type { Catalog } from '../src/core/types.js';
import { CATALOG, ROOT, removeFolder, temporaryFolder } from './helpers.js';

const text = readFileSync(join(ROOT, CATALOG_FILE), 'utf8');

/** A deep copy of the catalog that a test can break. */
function copy(): Catalog {
  return JSON.parse(text) as Catalog;
}

function errorsAfter(change: (catalog: Catalog) => void): string[] {
  const catalog = copy();
  change(catalog);
  return validateCatalog(catalog);
}

describe('the catalog', () => {
  it('loads with exactly 50 entries, five per family, SP-01 to SP-50', () => {
    assert.equal(CATALOG.entries.length, 50);
    assert.equal(CATALOG_SIZE, 50);
    assert.deepEqual(validateCatalog(copy()), []);
    CATALOG.entries.forEach((entry, index) => {
      assert.equal(entry.id, catalogIdAt(index));
      assert.equal(entry.family, familyAt(index));
    });
    for (const family of FAMILY_IDS) {
      assert.equal(CATALOG.entries.filter((entry) => entry.family === family).length, 5);
    }
    assert.equal(catalogIdAt(0), 'SP-01');
    assert.equal(catalogIdAt(49), 'SP-50');
  });

  it('has a stable digest that changes with any change', () => {
    const digest = catalogDigest(CATALOG);
    assert.match(digest, /^[0-9a-f]{64}$/);
    assert.equal(catalogDigest(copy()), digest);
    const changed = copy();
    const first = changed.entries[0];
    assert.ok(first !== undefined);
    first.title = `${first.title}.`;
    assert.notEqual(catalogDigest(changed), digest);
  });

  it('marks as built exactly the entries that have a registered check', () => {
    const built = CATALOG.entries.filter((entry) => entry.status !== 'not built').map((entry) => entry.id);
    assert.deepEqual(built, builtCatalogIds());
    assert.deepEqual(built, [
      'SP-01', 'SP-02', 'SP-03', 'SP-04', 'SP-05', 'SP-06', 'SP-07', 'SP-08', 'SP-09', 'SP-10', 'SP-11', 'SP-12', 'SP-13', 'SP-14', 'SP-15', 'SP-16', 'SP-17', 'SP-18', 'SP-19', 'SP-20', 'SP-21', 'SP-22', 'SP-23', 'SP-24', 'SP-25', 'SP-26', 'SP-27', 'SP-28', 'SP-29', 'SP-30', 'SP-31', 'SP-32', 'SP-33', 'SP-34', 'SP-36', 'SP-37', 'SP-38', 'SP-39', 'SP-40', 'SP-41', 'SP-42', 'SP-43', 'SP-44', 'SP-45', 'SP-46', 'SP-47', 'SP-48', 'SP-49', 'SP-50',
    ]);
    assert.equal(laneZeroCheckFor('SP-16')?.catalogId, 'SP-16');
    assert.equal(laneZeroCheckFor('SP-35'), null);
  });

  it('keeps lane 0 read-only and without requests for every entry that has it', () => {
    for (const entry of CATALOG.entries) {
      const laneZero = entry.lanes.find((profile) => profile.lane === 0);
      if (laneZero === undefined) continue;
      assert.equal(laneZero.impact, 'read-only', entry.id);
      assert.equal(laneZero.maxRequestsPerSubject, 0, entry.id);
    }
    const withoutLaneZero = CATALOG.entries.filter((entry) => !lanesOf(entry).includes(0)).map((entry) => entry.id);
    assert.deepEqual(withoutLaneZero, ['SP-35']);
  });

  it('refuses a catalog with a missing, extra or misplaced entry', () => {
    assert.ok(errorsAfter((catalog) => catalog.entries.pop()).some((error) => error.includes('exactly 50')));
    assert.ok(
      errorsAfter((catalog) => {
        const last = catalog.entries[49];
        if (last !== undefined) catalog.entries.push({ ...last });
      }).some((error) => error.includes('exactly 50')),
    );
    assert.ok(
      errorsAfter((catalog) => {
        const [first, second] = catalog.entries;
        if (first !== undefined && second !== undefined) {
          catalog.entries[0] = second;
          catalog.entries[1] = first;
        }
      }).some((error) => error.includes('Position 1 must hold SP-01')),
    );
    assert.ok(
      errorsAfter((catalog) => {
        const sixth = catalog.entries[5];
        if (sixth !== undefined) sixth.family = 'A';
      }).some((error) => error.includes('SP-06: the family must be B')),
    );
  });

  it('refuses a lane 0 profile that writes or sends requests', () => {
    assert.ok(
      errorsAfter((catalog) => {
        const profile = catalog.entries[0]?.lanes[0];
        if (profile !== undefined) profile.impact = 'canary-write';
      }).some((error) => error.includes('lane 0 profile must be read-only')),
    );
    assert.ok(
      errorsAfter((catalog) => {
        const profile = catalog.entries[0]?.lanes[0];
        if (profile !== undefined) profile.maxRequestsPerSubject = 3;
      }).some((error) => error.includes('must allow 0 requests')),
    );
  });

  it('refuses an intrusive profile in lane 2', () => {
    const errors = errorsAfter((catalog) => {
      const entry = catalog.entries[0];
      if (entry !== undefined) {
        entry.lanes = [
          { lane: 0, impact: 'read-only', maxRequestsPerSubject: 0 },
          { lane: 2, impact: 'intrusive', maxRequestsPerSubject: 5 },
        ];
      }
    });
    assert.ok(errors.some((error) => error.includes('intrusive profile is not allowed in lane 2')));
  });

  it('refuses an entry whose lanes are empty, missing or no list', () => {
    for (const lanes of [[], 5, 'lane 0', null, undefined]) {
      const errors = errorsAfter((catalog) => {
        const entry = catalog.entries[0];
        if (entry !== undefined) Object.assign(entry, { lanes });
      });
      assert.deepEqual(errors, ['SP-01: "lanes" must list at least one lane profile.'], JSON.stringify(lanes));
    }
  });

  it('reports a lane that does not exist once, and goes on with the next profile', () => {
    for (const lane of [-1, 3, 7, '0', null]) {
      const errors = errorsAfter((catalog) => {
        const entry = catalog.entries[0];
        if (entry !== undefined) {
          Object.assign(entry, {
            lanes: [
              { lane, impact: 'read-only', maxRequestsPerSubject: 0 },
              { lane: 0, impact: 'read-only', maxRequestsPerSubject: 0 },
            ],
          });
        }
      });
      assert.deepEqual(errors, ['SP-01: a lane must be 0, 1 or 2.'], JSON.stringify(lane));
    }
  });

  it('refuses a request ceiling that is no whole, non-negative number', () => {
    for (const ceiling of [1.5, -1, '3', null]) {
      const errors = errorsAfter((catalog) => {
        const entry = catalog.entries[0];
        if (entry !== undefined) {
          Object.assign(entry, {
            lanes: [
              { lane: 0, impact: 'read-only', maxRequestsPerSubject: 0 },
              { lane: 1, impact: 'canary-write', maxRequestsPerSubject: ceiling },
            ],
          });
        }
      });
      assert.deepEqual(errors, ['SP-01: lane 1 needs a whole, non-negative "maxRequestsPerSubject".'], JSON.stringify(ceiling));
    }
  });

  it('reads the engine version from a package file, and refuses a file that holds none', () => {
    const folder = temporaryFolder();
    try {
      const packageFile = join(folder, 'package.json');
      for (const content of ['null', '[]', '"1.2.3"', '7', '{}', '{"version": 3}', '{ not json']) {
        writeFileSync(packageFile, content);
        assert.throws(() => readEngineVersion(folder), ContentError, content);
      }
      writeFileSync(packageFile, '{"version": "1.2.3"}');
      assert.equal(readEngineVersion(folder), '1.2.3');
    } finally {
      removeFolder(folder);
    }
    assert.throws(() => readEngineVersion(join(folder, 'gone')), ContentError);
    assert.match(readEngineVersion(), /^\d+\.\d+\.\d+$/);
  });

  it('refuses unknown values in the fields with a fixed vocabulary', () => {
    const cases: [string, (catalog: Catalog) => void][] = [
      ['evidence grade', (catalog) => Object.assign(catalog.entries[2] ?? {}, { evidence: 'D' })],
      ['"cwe" must list', (catalog) => Object.assign(catalog.entries[2] ?? {}, { cwe: ['639'] })],
      ['"owaspTop10_2025"', (catalog) => Object.assign(catalog.entries[2] ?? {}, { owaspTop10_2025: 'A11' })],
      ['"mappingStatus"', (catalog) => Object.assign(catalog.entries[2] ?? {}, { mappingStatus: 'final' })],
      ['unknown proof type', (catalog) => Object.assign(catalog.entries[2] ?? {}, { proofTypes: ['guess'] })],
      ['"status" must be', (catalog) => Object.assign(catalog.entries[2] ?? {}, { status: 'done' })],
      ['"title" must be', (catalog) => Object.assign(catalog.entries[2] ?? {}, { title: ' ' })],
      ['lane order', (catalog) => Object.assign(catalog.entries[0] ?? {}, {
        lanes: [
          { lane: 1, impact: 'canary-write', maxRequestsPerSubject: 2 },
          { lane: 0, impact: 'read-only', maxRequestsPerSubject: 0 },
        ],
      })],
      ['"catalogVersion"', (catalog) => Object.assign(catalog, { catalogVersion: 'latest' })],
    ];
    for (const [expected, change] of cases) {
      const errors = errorsAfter(change);
      assert.ok(errors.some((error) => error.includes(expected)), `${expected}: ${errors.join(' ')}`);
    }
    assert.deepEqual(validateCatalog([]), ['The catalog file must hold an object.']);
    assert.ok(validateCatalog({ catalogVersion: '2026-12-19', entries: {} }).includes('"entries" must be a list.'));
  });

  it('refuses a catalog file that is not valid, with a content error', () => {
    assert.throws(() => parseCatalog('{ not json'), ContentError);
    assert.throws(() => parseCatalog(JSON.stringify({ catalogVersion: '2026-12-19', entries: [] })), ContentError);
    assert.equal(parseCatalog(text).entries.length, 50);
  });
});

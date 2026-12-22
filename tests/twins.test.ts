// SP-ACC-007: the regeneration and twin-pair promises.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { M2_TWIN_ENTRIES } from '../src/bench/m2-twins.js';
import { TWIN_ENTRIES, TWIN_VARIANTS, generateTwin } from '../src/bench/twins.js';
import { findPrivateKeyBlocks, findProviderKeys } from '../src/checks/sp16.js';
import type { CatalogId } from '../src/core/types.js';
import { canonicalize } from '../src/core/canonical.js';
import { sha256OfCanonical } from '../src/core/hash.js';
import { isIgnored, parseIgnoreFile } from '../src/core/ignore.js';
import { SYNTHETIC_VALUE_MARKER, compareCodeUnits, isMarkedSynthetic, splitLines } from '../src/core/text.js';

const SEEDS = Array.from({ length: 25 }, (_, index) => index + 1);

function asObject(files: ReadonlyMap<string, string>): Record<string, string> {
  return Object.fromEntries([...files].sort(([a], [b]) => compareCodeUnits(a, b)));
}

/** The host of every address in a text: after a scheme, and after the user of an address. */
function hostsIn(content: string): string[] {
  const hosts: string[] = [];
  for (const match of content.matchAll(/\b[a-z][a-z0-9+.-]*:\/\/([^\s/'"`<>()\\,;]+)/gi)) {
    if (match[1] !== undefined) hosts.push(match[1]);
  }
  for (const match of content.matchAll(/[A-Za-z0-9._%+-]+@([A-Za-z0-9._-]+\.[A-Za-z][A-Za-z0-9-]*)/g)) {
    if (match[1] !== undefined) hosts.push(match[1]);
  }
  return hosts;
}

function hostName(raw: string): string {
  const afterUser = raw.slice(raw.lastIndexOf('@') + 1);
  const port = afterUser.indexOf(':');
  return (port < 0 ? afterUser : afterUser.slice(0, port)).replace(/\.+$/, '').toLowerCase();
}

describe('twin fixtures', () => {
  it('are the same for the same entry and seed', () => {
    for (const id of TWIN_ENTRIES) {
      const one = generateTwin(id, 7);
      const two = generateTwin(id, 7);
      assert.equal(canonicalize(one.manifest), canonicalize(two.manifest));
      assert.equal(canonicalize(asObject(one.vulnerable)), canonicalize(asObject(two.vulnerable)));
      assert.equal(canonicalize(asObject(one.fixed)), canonicalize(asObject(two.fixed)));
    }
  });

  it('stay what they were, byte for byte', () => {
    // One digest over the whole corpus: every entry, seeds 1 to 25, both trees and the manifest.
    // A twin that changes on purpose changes this value: count the recall matrix again
    // (`bench run`) and put the new digest here. A change nobody meant stops here.
    const corpus = TWIN_ENTRIES.flatMap((id) =>
      SEEDS.map((seed) => {
        const pair = generateTwin(id, seed);
        const sorted = (files: ReadonlyMap<string, string>): [string, string][] =>
          [...files].sort(([a], [b]) => compareCodeUnits(a, b));
        return [id, seed, sorted(pair.vulnerable), sorted(pair.fixed), pair.manifest];
      }),
    );
    assert.equal(corpus.length, TWIN_ENTRIES.length * SEEDS.length);
    assert.equal(sha256OfCanonical(corpus), '266adef7d1c8231a4dd6b69d0dbb144ba955721d11e4b35ce73adba66ad67aa2');
  });

  it('differ between seeds and between entries', () => {
    const seen = new Set<string>();
    for (const id of TWIN_ENTRIES) {
      for (const seed of SEEDS) seen.add(canonicalize(asObject(generateTwin(id, seed).vulnerable)));
    }
    assert.equal(seen.size, TWIN_ENTRIES.length * SEEDS.length);
  });

  it('gives every M2 seed its own generated helpers beyond the identifier suffix', () => {
    for (const id of M2_TWIN_ENTRIES) {
      for (const seed of SEEDS) {
        const pair = generateTwin(id, seed);
        const source = pair.vulnerable.get(pair.manifest.location.file) ?? '';
        assert.match(source, new RegExp(`twinValue${String(seed)} = \\d+;`), `${id} seed ${String(seed)}`);
        assert.match(source, new RegExp(`twinHelper${String(seed)}_`), `${id} seed ${String(seed)}`);
      }
    }
  });

  it('differ between the two trees in exactly the files the manifest names', () => {
    for (const id of TWIN_ENTRIES) {
      for (const seed of SEEDS) {
        const { manifest, vulnerable, fixed } = generateTwin(id, seed);
        assert.deepEqual([...vulnerable.keys()].sort(compareCodeUnits), [...fixed.keys()].sort(compareCodeUnits));
        const differing = [...vulnerable.keys()].filter((file) => vulnerable.get(file) !== fixed.get(file)).sort(compareCodeUnits);
        assert.deepEqual(differing, [...manifest.files].sort(compareCodeUnits), `${id} seed ${String(seed)}`);
        assert.ok(differing.length >= 1);
        assert.ok(manifest.files.includes(manifest.location.file));
      }
    }
  });

  it('state where the flaw is: a line inside the part of the file that differs', () => {
    for (const id of TWIN_ENTRIES) {
      for (const seed of SEEDS) {
        const { manifest, vulnerable, fixed } = generateTwin(id, seed);
        const where = `${id} seed ${String(seed)}`;
        assert.equal(manifest.version, 'sneaky-pete.twin.v1');
        assert.equal(manifest.catalogId, id);
        assert.equal(manifest.seed, seed);
        assert.equal(manifest.location.startLine, manifest.location.endLine);
        assert.ok(manifest.subject.startsWith(`${manifest.location.file}#`), where);
        const flawed = splitLines(vulnerable.get(manifest.location.file) ?? '');
        const safe = splitLines(fixed.get(manifest.location.file) ?? '');
        // The lines the two files share at the start and at the end are not the flaw.
        let first = 0;
        while (first < flawed.length && first < safe.length && flawed[first] === safe[first]) first++;
        let endFlawed = flawed.length;
        let endSafe = safe.length;
        while (endFlawed > first && endSafe > first && flawed[endFlawed - 1] === safe[endSafe - 1]) {
          endFlawed--;
          endSafe--;
        }
        const line = manifest.location.startLine;
        assert.ok(line > first && line <= endFlawed, `${where}: line ${String(line)} is outside lines ${String(first + 1)} to ${String(endFlawed)}`);
        assert.ok((flawed[line - 1] ?? '').trim() !== '', where);
      }
    }
  });

  it('pick the variant from the seed, so every variant is exercised', () => {
    for (const id of TWIN_ENTRIES) {
      const variants = TWIN_VARIANTS[id] ?? [];
      assert.ok(variants.length >= 8, id);
      assert.ok(variants.length <= 20, 'the calibration seeds 1 to 20 must reach every variant');
      for (const seed of SEEDS) {
        assert.equal(generateTwin(id, seed).manifest.variant, variants[(seed - 1) % variants.length]);
      }
    }
  });

  it('name only hosts that cannot exist', () => {
    let hosts = 0;
    for (const id of TWIN_ENTRIES) {
      for (const seed of SEEDS) {
        const pair = generateTwin(id, seed);
        for (const files of [pair.vulnerable, pair.fixed]) {
          for (const [file, content] of files) {
            for (const raw of hostsIn(content)) {
              const host = hostName(raw);
              hosts++;
              assert.ok(host.endsWith('.invalid') || host.endsWith('localhost') || host.includes('$'), `${id} seed ${String(seed)} ${file}: ${raw}`);
            }
          }
        }
      }
    }
    assert.ok(hosts > 1000, `only ${String(hosts)} hosts were checked`);
  });

  it('carry the value marker in every key and never the file marker', () => {
    let keys = 0;
    for (const id of TWIN_ENTRIES) {
      for (const seed of SEEDS) {
        const pair = generateTwin(id, seed);
        for (const files of [pair.vulnerable, pair.fixed]) {
          for (const [file, content] of files) {
            assert.ok(!isMarkedSynthetic(content), `${file} carries the file marker, so no check would read it`);
            for (const key of findProviderKeys(content)) {
              keys++;
              assert.ok(key.value.includes(SYNTHETIC_VALUE_MARKER), `${id} seed ${String(seed)} ${file}`);
            }
            for (const block of findPrivateKeyBlocks(content)) {
              keys++;
              assert.ok(block.material.includes(SYNTHETIC_VALUE_MARKER), `${id} seed ${String(seed)} ${file}`);
            }
          }
        }
      }
    }
    assert.ok(keys >= 10, `only ${String(keys)} keys were checked`);
  });

  it('hide none of their own files behind their own ignore file', () => {
    // A scan from a folder leaves out what git would ignore. If a twin ignored one of its own
    // files, the scan from disk would see another tree than the bench does.
    for (const id of TWIN_ENTRIES) {
      for (const seed of SEEDS) {
        const pair = generateTwin(id, seed);
        const rules = parseIgnoreFile(pair.vulnerable.get('.gitignore') ?? '', '');
        assert.ok(rules.length > 0, 'the twin has an ignore file with rules');
        for (const file of pair.vulnerable.keys()) {
          const parts = file.split('/');
          for (let depth = 1; depth < parts.length; depth++) {
            assert.ok(!isIgnored(rules, parts.slice(0, depth).join('/'), true), `${id} seed ${String(seed)}: ${file}`);
          }
          assert.ok(!isIgnored(rules, file, false), `${id} seed ${String(seed)}: ${file}`);
        }
      }
    }
  });

  it('exist for all fifty entries, and only for seeds from 1', () => {
    assert.equal(TWIN_ENTRIES.length, 50);
    assert.deepEqual([...TWIN_ENTRIES], [
      'SP-01', 'SP-02', 'SP-03', 'SP-04', 'SP-05', 'SP-06', 'SP-07', 'SP-08', 'SP-09', 'SP-10',
      'SP-11', 'SP-12', 'SP-13', 'SP-14', 'SP-15', 'SP-16', 'SP-17', 'SP-18', 'SP-19', 'SP-20',
      'SP-21', 'SP-22', 'SP-23', 'SP-24', 'SP-25', 'SP-26', 'SP-27', 'SP-28', 'SP-29', 'SP-30',
      'SP-31', 'SP-32', 'SP-33', 'SP-34', 'SP-35', 'SP-36', 'SP-37', 'SP-38', 'SP-39', 'SP-40',
      'SP-41', 'SP-42', 'SP-43', 'SP-44', 'SP-45', 'SP-46', 'SP-47', 'SP-48', 'SP-49', 'SP-50',
    ]);
    assert.throws(() => generateTwin('SP-51' as CatalogId, 1), RangeError);
    assert.throws(() => generateTwin('SP-16', 0), RangeError);
    assert.throws(() => generateTwin('SP-16', 1.5), RangeError);
  });
});

// Sibling surprise of section 7.2: a route that lacks a guard kind its siblings carry, scored
// with −log2((n − c + 1) / (n + 2)) and a threshold calibrated on seeds 1 to 20.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { generateGraphApp, GRAPH_SEEDS } from '../src/bench/graph-apps.js';
import type { Graph } from '../src/graph/types.js';
import {
  SIBLING_SURPRISE_THRESHOLD,
  siblingSurpriseBits,
  siblingSurprises,
} from '../src/graph/siblings.js';
import { nextjsSupabase } from '../src/graph/nextjs-supabase.js';
import { MemoryRepositoryView } from '../src/repo/memory-view.js';

const CALIBRATION = Array.from({ length: 20 }, (_, index) => index + 1);

function graphOf(seed: number, options: { fixSibling?: boolean } = {}): Graph {
  return nextjsSupabase.extract(new MemoryRepositoryView(generateGraphApp(seed, options).files));
}

describe('sibling surprise (7.2)', () => {
  it('uses the threshold calibrated on seeds 1 to 20: 3.0 bits', () => {
    assert.equal(SIBLING_SURPRISE_THRESHOLD, 3.0);
    // Nine siblings that all carry the guard: 3.46 bits. Eight of nine falls below the bar.
    assert.ok(siblingSurpriseBits(9, 9) >= SIBLING_SURPRISE_THRESHOLD);
    assert.ok(siblingSurpriseBits(9, 8) < SIBLING_SURPRISE_THRESHOLD);
    assert.equal(Math.round(siblingSurpriseBits(9, 9) * 1000) / 1000, 3.459);
  });

  it('flags the seeded odd-one-out route in each calibration seed, and only it', () => {
    for (const seed of CALIBRATION) {
      const app = generateGraphApp(seed);
      const flags = siblingSurprises(graphOf(seed));
      assert.equal(flags.length, 1, `seed ${String(seed)}`);
      const flag = flags[0];
      assert.ok(flag !== undefined);
      assert.equal(flag.route, app.manifest.siblingSeed.route);
      assert.equal(flag.guardKind, app.manifest.siblingSeed.guardKind);
      assert.equal(flag.parent, app.manifest.siblingSeed.parent);
      assert.equal(flag.asset, app.manifest.siblingSeed.asset);
      assert.equal(flag.siblings, 9);
      assert.equal(flag.carrying, 9);
      assert.ok(flag.bits >= SIBLING_SURPRISE_THRESHOLD);
    }
  });

  it('flags no route in the fixed twins, for the same seeds', () => {
    for (const seed of CALIBRATION) {
      assert.deepEqual(siblingSurprises(graphOf(seed, { fixSibling: true })), [], `seed ${String(seed)}`);
    }
  });

  it('holds for the rest of the graph seeds too, and gives the same list twice', () => {
    for (let seed = GRAPH_SEEDS.from; seed <= GRAPH_SEEDS.to; seed += 1) {
      const app = generateGraphApp(seed);
      const flags = siblingSurprises(graphOf(seed));
      assert.equal(flags.length, 1, `seed ${String(seed)}`);
      assert.equal(flags[0]?.route, app.manifest.siblingSeed.route);
    }
    assert.deepEqual(siblingSurprises(graphOf(3)), siblingSurprises(graphOf(3)));
  });
});

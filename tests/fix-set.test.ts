// SP-ACC-015: the minimum fix set has the same size as an exhaustive search on 200 seeded
// attack-path graphs of at most 20 findings, and the greedy choice closes at least
// (1 - 1/e) of the best weight for every budget (specification, section 7.9).

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Prng } from '../src/core/prng.js';
import {
  type AttackPathGraph,
  greedyFixSet,
  minimumFixSet,
  pathWeight,
} from '../src/report/fix-set.js';

/**
 * A seeded attack-path graph: a layered DAG whose findings are its vertices (8 to 20 of them,
 * with one to three paths through up to three layers), plus decoy findings that no path holds.
 * The path list holds every source-to-target path of the DAG, so a hitting set over the listed
 * paths and a vertex cut of the graph are the same thing.
 */
function seededGraph(seed: number): AttackPathGraph {
  const prng = new Prng(`sneaky-pete.attack-path-graph.v1:${String(seed)}`);
  const layerCount = 2 + prng.int(2);
  const sizes: number[] = [];
  let product = 1;
  for (let layer = 0; layer < layerCount; layer += 1) {
    const maxSize = Math.max(1, Math.min(3, Math.floor(8 / product)));
    const size = 1 + prng.int(maxSize);
    sizes.push(size);
    product *= size;
  }
  const count = 8 + prng.int(13);
  const findings = Array.from({ length: count }, (_, index) => ({
    id: `finding-${String(seed)}-${String(index + 1)}`,
    probability: 0.5 + prng.int(50) / 100,
  }));
  const layers: string[][] = [];
  let cursor = 0;
  for (const size of sizes) {
    layers.push(findings.slice(cursor, cursor + size).map((finding) => finding.id));
    cursor += size;
  }
  const paths: { id: string; findings: string[] }[] = [];
  const addPaths = (layer: number, chosen: string[]): void => {
    if (layer === layers.length) {
      paths.push({ id: `path-${String(seed)}-${String(paths.length + 1)}`, findings: [...chosen] });
      return;
    }
    for (const id of layers[layer] ?? []) addPaths(layer + 1, [...chosen, id]);
  };
  addPaths(0, []);
  return { findings, paths };
}

function hitsAll(graph: AttackPathGraph, ids: readonly string[]): boolean {
  const chosen = new Set(ids);
  return graph.paths.every((path) => path.findings.some((id) => chosen.has(id)));
}

/** An exhaustive branch search for the minimum hitting set, independent of the flow. */
function exhaustiveMinimumSize(graph: AttackPathGraph): number {
  let best = graph.findings.length + 1;
  const chosen = new Set<string>();
  const visit = (): void => {
    if (chosen.size >= best) return;
    const open = graph.paths.find((path) => !path.findings.some((id) => chosen.has(id)));
    if (open === undefined) {
      best = chosen.size;
      return;
    }
    for (const id of open.findings) {
      if (chosen.has(id)) continue;
      chosen.add(id);
      visit();
      chosen.delete(id);
    }
  };
  visit();
  return best;
}

/** The best weight any set of at most k findings can close, over every subset. */
function bestWeightAtEveryBudget(graph: AttackPathGraph): number[] {
  const pathCount = graph.paths.length;
  const weights = graph.paths.map((path) => pathWeight(graph, path));
  const weightOfMask = new Array<number>(1 << pathCount).fill(0);
  for (let mask = 1; mask < 1 << pathCount; mask += 1) {
    let total = 0;
    for (let index = 0; index < pathCount; index += 1) if ((mask & (1 << index)) !== 0) total += weights[index] ?? 0;
    weightOfMask[mask] = total;
  }
  const covers = graph.findings.map((finding) => {
    let mask = 0;
    graph.paths.forEach((path, index) => {
      if (path.findings.includes(finding.id)) mask |= 1 << index;
    });
    return mask;
  });
  // mask -> the least number of findings that reaches it.
  let states = new Map<number, number>([[0, 0]]);
  for (const cover of covers) {
    const next = new Map(states);
    for (const [mask, used] of states) {
      const combined = mask | cover;
      const count = used + 1;
      if ((next.get(combined) ?? Number.POSITIVE_INFINITY) > count) next.set(combined, count);
    }
    states = next;
  }
  const byCount = new Array<number>(graph.findings.length + 1).fill(0);
  for (const [mask, used] of states) byCount[used] = Math.max(byCount[used] ?? 0, weightOfMask[mask] ?? 0);
  for (let k = 1; k <= graph.findings.length; k += 1) byCount[k] = Math.max(byCount[k] ?? 0, byCount[k - 1] ?? 0);
  return byCount;
}

describe('SP-ACC-015: the minimum fix set and the greedy weighted choice', () => {
  it('finds a known minimum hitting set and honours edge cases', () => {
    const graph: AttackPathGraph = {
      findings: [
        { id: 'a', probability: 0.8 },
        { id: 'b', probability: 0.9 },
        { id: 'c', probability: 0.7 },
      ],
      paths: [
        { id: 'p1', findings: ['a', 'b'] },
        { id: 'p2', findings: ['b'] },
        { id: 'p3', findings: ['a', 'c'] },
      ],
    };
    const result = minimumFixSet(graph);
    assert.deepEqual(result.findingIds, ['a', 'b']);
    assert.equal(result.pathsClosed, 3);
    assert.equal(result.pathsTotal, 3);
    assert.deepEqual(minimumFixSet({ findings: [], paths: [] }), { findingIds: [], pathsClosed: 0, pathsTotal: 0 });

    const greedy = greedyFixSet(graph, 1);
    assert.deepEqual(greedy.findingIds, ['b']);
    assert.ok(Math.abs(greedy.weightClosed - 1.8) < 1e-12);
    assert.ok(Math.abs(greedy.weightTotal - 2.6) < 1e-12);
    const none = greedyFixSet(graph, 0);
    assert.deepEqual(none.findingIds, []);
    assert.equal(none.pathsClosed, 0);
    assert.equal(none.pathsTotal, 3);
    assert.equal(none.weightClosed, 0);
    assert.ok(Math.abs(none.weightTotal - 2.6) < 1e-12);
  });

  it('equals an exhaustive search in size on 200 seeded attack-path graphs of at most 20 findings', () => {
    let smallest = Number.POSITIVE_INFINITY;
    let largest = 0;
    let totalPaths = 0;
    let totalFindings = 0;
    for (let seed = 1; seed <= 200; seed += 1) {
      const graph = seededGraph(seed);
      assert.ok(graph.findings.length <= 20, `seed ${String(seed)} has ${String(graph.findings.length)} findings`);
      const result = minimumFixSet(graph);
      const expected = exhaustiveMinimumSize(graph);
      assert.equal(result.findingIds.length, expected, `seed ${String(seed)}`);
      assert.ok(hitsAll(graph, result.findingIds), `seed ${String(seed)} leaves a path open`);
      assert.equal(result.pathsClosed, graph.paths.length, `seed ${String(seed)}`);
      assert.equal(result.pathsTotal, graph.paths.length);
      smallest = Math.min(smallest, expected);
      largest = Math.max(largest, expected);
      totalPaths += graph.paths.length;
      totalFindings += graph.findings.length;
    }
    assert.ok(smallest >= 1);
    assert.ok(largest >= 2);
    assert.ok(totalPaths > 200);
    assert.ok(totalFindings > 2000);
  });

  it('closes at least (1 - 1/e) of the best weight for every budget on the same 200 graphs', () => {
    let compared = 0;
    for (let seed = 1; seed <= 200; seed += 1) {
      const graph = seededGraph(seed);
      const best = bestWeightAtEveryBudget(graph);
      for (let budget = 1; budget <= graph.findings.length; budget += 1) {
        const greedy = greedyFixSet(graph, budget);
        const optimum = best[budget] ?? 0;
        assert.ok(
          greedy.weightClosed + 1e-12 >= (1 - 1 / Math.E) * optimum,
          `seed ${String(seed)} budget ${String(budget)}: greedy ${String(greedy.weightClosed)} of ${String(optimum)}`,
        );
        assert.ok(greedy.weightClosed <= greedy.weightTotal + 1e-12);
        assert.ok(hitsAll(graph, greedy.findingIds) || greedy.pathsClosed < graph.paths.length);
        assert.equal(greedy.pathsClosed, graph.paths.filter((path) => path.findings.some((id) => greedy.findingIds.includes(id))).length);
        compared += 1;
      }
    }
    assert.ok(compared > 2000);
  });

  it('is deterministic and checks the path weight is the largest finding probability', () => {
    const graph = seededGraph(11);
    assert.deepEqual(minimumFixSet(graph), minimumFixSet(graph));
    assert.deepEqual(greedyFixSet(graph, 4), greedyFixSet(graph, 4));
    const path = graph.paths[0];
    assert.ok(path !== undefined);
    const probabilities = graph.findings.filter((finding) => path.findings.includes(finding.id)).map((finding) => finding.probability);
    assert.equal(pathWeight(graph, path), Math.max(...probabilities));
  });
});

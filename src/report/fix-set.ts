// The minimum fix set and the greedy weighted choice of section 7.9.
//
// A seeded attack-path graph is a list of findings with a probability each and a list of
// attack paths. A path is the ordered finding ids on one path from an untrusted entry to an
// asset. Changing one finding on a path closes the path. The minimum fix set is the
// minimum-cardinality set of findings that hits every path; by the vertex-splitting max-flow
// construction of section 7.9 it equals the value of a maximum flow whose only finite edges
// are the split finding vertices.

import { compareCodeUnits } from '../core/text.js';

export interface AttackFinding {
  id: string;
  probability: number;
}

export interface AttackPath {
  id: string;
  /** The finding ids on the path, in path order. */
  findings: readonly string[];
}

export interface AttackPathGraph {
  findings: readonly AttackFinding[];
  paths: readonly AttackPath[];
}

export interface FixSet {
  findingIds: string[];
  pathsClosed: number;
  pathsTotal: number;
}

export interface WeightedFixSet extends FixSet {
  weightClosed: number;
  weightTotal: number;
}

const SOURCE = '\u0001source';
const SINK = '\u0001sink';

function inNode(id: string): string {
  return `\u0001finding\u0001in\u0001${id}`;
}
function outNode(id: string): string {
  return `\u0001finding\u0001out\u0001${id}`;
}

class FlowNetwork {
  private readonly capacity = new Map<string, Map<string, number>>();

  private addCapacity(from: string, to: string, amount: number): void {
    let row = this.capacity.get(from);
    if (row === undefined) {
      row = new Map<string, number>();
      this.capacity.set(from, row);
    }
    row.set(to, (row.get(to) ?? 0) + amount);
    if (!this.capacity.has(to)) this.capacity.set(to, new Map<string, number>());
  }

  addEdge(from: string, to: string, capacity: number): void {
    this.addCapacity(from, to, capacity);
    this.addCapacity(to, from, 0);
  }

  /** Residual neighbours with capacity, in code-unit order (the identifier order of 7.9). */
  private neighbours(node: string): string[] {
    const row = this.capacity.get(node);
    if (row === undefined) return [];
    return [...row.entries()]
      .filter(([, amount]) => amount > 0)
      .map(([next]) => next)
      .sort(compareCodeUnits);
  }

  maxFlow(source: string, sink: string): number {
    let flow = 0;
    for (;;) {
      const parent = new Map<string, string>();
      const queue = [source];
      parent.set(source, source);
      for (let head = 0; head < queue.length && !parent.has(sink); head += 1) {
        const node = queue[head] as string;
        for (const next of this.neighbours(node)) {
          if (parent.has(next)) continue;
          parent.set(next, node);
          queue.push(next);
        }
      }
      if (!parent.has(sink)) return flow;
      let bottleneck = Number.POSITIVE_INFINITY;
      for (let node = sink; node !== source; ) {
        const previous = parent.get(node) as string;
        bottleneck = Math.min(bottleneck, this.capacity.get(previous)?.get(node) ?? 0);
        node = previous;
      }
      for (let node = sink; node !== source; ) {
        const previous = parent.get(node) as string;
        const forward = this.capacity.get(previous) as Map<string, number>;
        forward.set(node, (forward.get(node) ?? 0) - bottleneck);
        const backward = this.capacity.get(node) as Map<string, number>;
        backward.set(previous, (backward.get(previous) ?? 0) + bottleneck);
        node = previous;
      }
      flow += bottleneck;
    }
  }

  reachableFrom(source: string): Set<string> {
    const reached = new Set<string>([source]);
    const queue = [source];
    for (let head = 0; head < queue.length; head += 1) {
      const node = queue[head] as string;
      for (const next of this.neighbours(node)) {
        if (reached.has(next)) continue;
        reached.add(next);
        queue.push(next);
      }
    }
    return reached;
  }
}

/** Section 7.5/7.9: the weight of a path is the largest finding probability on it. */
export function pathWeight(graph: AttackPathGraph, path: AttackPath): number {
  const probability = new Map(graph.findings.map((finding) => [finding.id, finding.probability]));
  let weight = 0;
  for (const id of path.findings) {
    const value = probability.get(id);
    if (value === undefined) throw new RangeError(`A path names a finding that is not in the graph: ${id}`);
    if (value > weight) weight = value;
  }
  return weight;
}

/**
 * Section 7.9: split every finding into an in-vertex and an out-vertex with a capacity-1
 * edge, give every other edge unlimited capacity, compute the maximum flow, and take the
 * saturated split edges on the source side of the residual graph. The result is sorted by
 * finding id. It is a minimum hitting set of the attack paths.
 */
export function minimumFixSet(graph: AttackPathGraph): FixSet {
  const ids = new Set(graph.findings.map((finding) => finding.id));
  for (const path of graph.paths) {
    if (path.findings.length === 0) throw new RangeError(`The attack path ${path.id} holds no finding.`);
    for (const id of path.findings) {
      if (!ids.has(id)) throw new RangeError(`The attack path ${path.id} names a finding that is not in the graph: ${id}`);
    }
  }
  if (graph.paths.length === 0) return { findingIds: [], pathsClosed: 0, pathsTotal: 0 };

  const network = new FlowNetwork();
  const unlimited = graph.paths.length + 1;
  for (const finding of graph.findings) network.addEdge(inNode(finding.id), outNode(finding.id), 1);
  for (const path of graph.paths) {
    const first = path.findings[0] as string;
    network.addEdge(SOURCE, inNode(first), unlimited);
    for (let index = 0; index + 1 < path.findings.length; index += 1) {
      network.addEdge(outNode(path.findings[index] as string), inNode(path.findings[index + 1] as string), unlimited);
    }
    network.addEdge(outNode(path.findings[path.findings.length - 1] as string), SINK, unlimited);
  }
  network.maxFlow(SOURCE, SINK);
  const reached = network.reachableFrom(SOURCE);
  const findingIds = graph.findings
    .filter((finding) => reached.has(inNode(finding.id)) && !reached.has(outNode(finding.id)))
    .map((finding) => finding.id)
    .sort(compareCodeUnits);
  const chosen = new Set(findingIds);
  const pathsClosed = graph.paths.filter((path) => path.findings.some((id) => chosen.has(id))).length;
  return { findingIds, pathsClosed, pathsTotal: graph.paths.length };
}

/**
 * The greedy choice for a budget of `k` fixes: at each step take the finding whose fix closes
 * the largest weight of still-open paths, with ties broken by finding id. The weight of a
 * path is its largest finding probability (section 7.9).
 */
export function greedyFixSet(graph: AttackPathGraph, budget: number): WeightedFixSet {
  if (!Number.isInteger(budget) || budget < 0) throw new RangeError('A fix budget must be a non-negative whole number.');
  const weights = graph.paths.map((path) => pathWeight(graph, path));
  const weightTotal = weights.reduce((sum, weight) => sum + weight, 0);
  const sortedFindings = [...graph.findings].sort((a, b) => compareCodeUnits(a.id, b.id));
  const chosen = new Set<string>();
  const closed = new Set<number>();
  const order: string[] = [];

  for (let step = 0; step < budget; step += 1) {
    let bestId: string | null = null;
    let bestGain = 0;
    for (const finding of sortedFindings) {
      if (chosen.has(finding.id)) continue;
      let gain = 0;
      graph.paths.forEach((path, index) => {
        if (closed.has(index)) return;
        if (path.findings.includes(finding.id)) gain += weights[index] ?? 0;
      });
      if (gain > bestGain) {
        bestGain = gain;
        bestId = finding.id;
      }
    }
    if (bestId === null) break;
    chosen.add(bestId);
    order.push(bestId);
    graph.paths.forEach((path, index) => {
      if (!closed.has(index) && path.findings.includes(bestId as string)) closed.add(index);
    });
  }

  let weightClosed = 0;
  for (const index of closed) weightClosed += weights[index] ?? 0;
  return {
    findingIds: order,
    pathsClosed: closed.size,
    pathsTotal: graph.paths.length,
    weightClosed,
    weightTotal,
  };
}

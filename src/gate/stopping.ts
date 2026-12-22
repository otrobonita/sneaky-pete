// The stopping rule of section 7.6: P(new) = f1 / n, where n is the number of probes for one
// check on one route and f1 is the number of distinct normalized responses seen exactly once.

export const STOPPING_THRESHOLD = 0.05;
export const STOPPING_MINIMUM_PROBES = 10;
export const MAX_PROBES_PER_CHECK_ROUTE = 200;

export interface StoppingRule {
  threshold: number;
  minimumProbes: number;
  maxProbesPerCheckRoute: number;
}

export const STOPPING_RULE: StoppingRule = {
  threshold: STOPPING_THRESHOLD,
  minimumProbes: STOPPING_MINIMUM_PROBES,
  maxProbesPerCheckRoute: MAX_PROBES_PER_CHECK_ROUTE,
};

export function newResponseProbability(f1: number, n: number): number {
  return n <= 0 ? 1 : f1 / n;
}

/** True when probing for one check on one route should stop before the next probe. */
export function shouldStopProbing(n: number, f1: number, rule: StoppingRule = STOPPING_RULE): boolean {
  if (n >= rule.maxProbesPerCheckRoute) return true;
  if (n < rule.minimumProbes) return false;
  return newResponseProbability(f1, n) < rule.threshold;
}

/** Counts normalized responses and answers how many have been seen exactly once (f1). */
export class ResponseTally {
  private readonly counts = new Map<string, number>();

  add(response: string): void {
    this.counts.set(response, (this.counts.get(response) ?? 0) + 1);
  }

  get n(): number {
    let total = 0;
    for (const count of this.counts.values()) total += count;
    return total;
  }

  get f1(): number {
    let once = 0;
    for (const count of this.counts.values()) if (count === 1) once += 1;
    return once;
  }
}

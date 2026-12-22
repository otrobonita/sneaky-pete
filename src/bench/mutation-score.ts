// The security mutation score of section 7.4, and the 50 seeded test suites it is counted on.

import { Prng } from '../core/prng.js';

export type GuardMutationOperator = 'remove' | 'bypass' | 'reorder' | 'unwire';

export interface GuardMutant {
  id: string;
  operator: GuardMutationOperator;
  compiled: boolean;
  /** True when at least one project test fails on this mutant. */
  killed: boolean;
}

export interface MutationSuite {
  seed: number;
  mutants: GuardMutant[];
}

export interface MutationScore {
  killed: number;
  validMutants: number;
  discarded: number;
  /** null when every mutant is discarded: there is no score to give. */
  score: number | null;
}

const OPERATORS: readonly GuardMutationOperator[] = ['remove', 'bypass', 'reorder', 'unwire'];

/** A seeded test suite of guard mutants, each with a known compile result and test outcome. */
export function seededMutationSuite(seed: number): MutationSuite {
  const prng = new Prng(`sneaky-pete.mutation-suite.v1:${String(seed)}`);
  const count = 4 + prng.int(7);
  const mutants: GuardMutant[] = [];
  for (let index = 0; index < count; index += 1) {
    const compiled = prng.int(10) !== 0;
    mutants.push({
      id: `guard-mutant-${String(seed)}-${String(index + 1)}`,
      operator: prng.pick(OPERATORS),
      compiled,
      killed: compiled && prng.int(3) !== 0,
    });
  }
  return { seed, mutants };
}

/**
 * SMS = guard mutants that make at least one project test fail / all guard mutants.
 * Mutants that do not compile are discarded and counted apart.
 */
export function securityMutationScore(suite: MutationSuite): MutationScore {
  const valid = suite.mutants.filter((mutant) => mutant.compiled);
  const killed = valid.filter((mutant) => mutant.killed).length;
  const discarded = suite.mutants.length - valid.length;
  return {
    killed,
    validMutants: valid.length,
    discarded,
    score: valid.length === 0 ? null : killed / valid.length,
  };
}

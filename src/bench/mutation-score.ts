// The security mutation score of section 7.4, and the 50 seeded test suites it is counted on.
// Each mutant is one guard changed by one operator from section 8.3, and each suite is a
// small set of executable assertions about a guarded write: whether an owner can write, and
// whether an anonymous caller is denied before any write happens.

import { Prng } from '../core/prng.js';

export type GuardMutationOperator = 'remove' | 'bypass' | 'reorder' | 'unwire';

export interface GuardMutant {
  id: string;
  operator: GuardMutationOperator;
  compiled: boolean;
  /** True when at least one project test fails on this mutant. */
  killed: boolean;
}

export interface MutationTest {
  id: string;
  token: 'owner' | 'anonymous';
  expectAllowed?: boolean;
  expectWrites?: number;
}

export interface MutationSuite {
  seed: number;
  tests: MutationTest[];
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

/** The four assertions a seeded suite may contain. */
export const MUTATION_TESTS: readonly MutationTest[] = [
  { id: 'owner-is-allowed', token: 'owner', expectAllowed: true },
  { id: 'owner-writes', token: 'owner', expectWrites: 1 },
  { id: 'anonymous-is-denied', token: 'anonymous', expectAllowed: false },
  { id: 'anonymous-writes-nothing', token: 'anonymous', expectWrites: 0 },
];

/**
 * The behavior of one guard mutant. remove, bypass and unwire let every caller through;
 * reorder still denies an anonymous caller but writes before the guard decides.
 */
function behavior(operator: GuardMutationOperator, token: MutationTest['token']): { allowed: boolean; writes: number } {
  if (operator === 'reorder') return { allowed: token === 'owner', writes: 1 };
  return { allowed: true, writes: 1 };
}

/** Runs one assertion against one mutant; returns true when the assertion passes. */
export function mutationTestPasses(operator: GuardMutationOperator, test: MutationTest): boolean {
  const actual = behavior(operator, test.token);
  if (test.expectAllowed !== undefined && actual.allowed !== test.expectAllowed) return false;
  if (test.expectWrites !== undefined && actual.writes !== test.expectWrites) return false;
  return true;
}

/** A seeded test suite of guard mutants, each with its actual test result on that suite. */
export function seededMutationSuite(seed: number): MutationSuite {
  const prng = new Prng(`sneaky-pete.mutation-suite.v1:${String(seed)}`);
  const count = 4 + prng.int(7);
  const tests = MUTATION_TESTS.filter(() => prng.int(2) === 0);
  if (tests.length === 0) tests.push(MUTATION_TESTS[prng.int(MUTATION_TESTS.length)] as MutationTest);
  const mutants: GuardMutant[] = [];
  for (let index = 0; index < count; index += 1) {
    const operator = prng.pick(OPERATORS);
    const killed = tests.some((test) => !mutationTestPasses(operator, test));
    mutants.push({
      id: `guard-mutant-${String(seed)}-${String(index + 1)}`,
      operator,
      compiled: true,
      killed,
    });
  }
  return { seed, tests, mutants };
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

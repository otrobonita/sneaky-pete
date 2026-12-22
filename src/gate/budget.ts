// The request budget of section 5.4: a token bucket with a hard total. It is deterministic
// given the time values the caller passes in; it reads no clock.

import type { RequestBudget } from '../core/types.js';

export type BudgetRefusal = 'budget-exhausted' | 'rate-limited';

export class BudgetError extends Error {
  constructor(readonly code: BudgetRefusal, message: string) {
    super(message);
    this.name = 'BudgetError';
  }
}

/** Section 5.4: the smaller of the token's and the scope file's numbers for each field. */
export function combinedBudget(token: RequestBudget, scope: RequestBudget | null | undefined): RequestBudget {
  if (scope === null || scope === undefined) return { ...token };
  return {
    total: Math.min(token.total, scope.total),
    perSecond: Math.min(token.perSecond, scope.perSecond),
    burst: Math.min(token.burst, scope.burst),
  };
}

export class RequestMeter {
  private tokens: number;
  private lastMs: number;
  private usedCount = 0;

  constructor(
    readonly budget: RequestBudget,
    startMs: number,
  ) {
    if (!Number.isFinite(startMs)) throw new RangeError('The meter needs a finite start time.');
    if (!Number.isInteger(budget.total) || budget.total < 0) throw new RangeError('total must be a whole number.');
    if (!(budget.perSecond > 0)) throw new RangeError('perSecond must be positive.');
    if (!Number.isInteger(budget.burst) || budget.burst < 1) throw new RangeError('burst must be a positive whole number.');
    this.tokens = budget.burst;
    this.lastMs = startMs;
  }

  get used(): number {
    return this.usedCount;
  }

  get remaining(): number {
    return Math.max(0, this.budget.total - this.usedCount);
  }

  private refill(nowMs: number): void {
    if (nowMs < this.lastMs) throw new RangeError('Time cannot go backwards for a request meter.');
    const elapsed = (nowMs - this.lastMs) / 1000;
    this.tokens = Math.min(this.budget.burst, this.tokens + elapsed * this.budget.perSecond);
    // At an exact boundary such as 100 per second over 10 ms, repeated additions can leave
    // 0.9999999999999999 tokens. Snap a value within a tiny tolerance of a whole number.
    const whole = Math.round(this.tokens);
    if (Math.abs(this.tokens - whole) < 1e-9) this.tokens = whole;
    this.lastMs = nowMs;
  }

  /** True when a request would be allowed at `nowMs`; does not spend. */
  canSpend(nowMs: number): boolean {
    if (this.usedCount >= this.budget.total) return false;
    this.refill(nowMs);
    return this.tokens >= 1;
  }

  /** Spends one request, or throws a BudgetError with the reason. */
  spend(nowMs: number): void {
    this.refill(nowMs);
    if (this.usedCount >= this.budget.total) {
      throw new BudgetError('budget-exhausted', 'The run has spent its whole request budget.');
    }
    if (this.tokens < 1) {
      throw new BudgetError('rate-limited', 'The token bucket is empty for now.');
    }
    this.tokens -= 1;
    this.usedCount += 1;
  }
}

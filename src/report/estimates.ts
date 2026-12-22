// Section 7.5: the estimated number of missed flaws and its interval. The estimate turns a
// number of findings `found` and a recall `r` into `found * (1 - r) / r`. The interval is the
// same formula applied at both ends of the recall interval (the lower end of the recall
// interval gives the upper end of the miss interval).
//
// No estimate is given when the recall is 0: the family is reported as "cannot test"
// (specification, section 7.5). When the lower end of the recall interval is 0 the upper end
// of the miss interval would be infinite, so no finite interval is returned.

export interface MissEstimate {
  missed: number | null;
  interval: [number, number] | null;
}

function checkFound(found: number): void {
  if (!Number.isInteger(found) || found < 0) throw new RangeError('A finding count must be a non-negative whole number.');
}

/** `found * (1 - recall) / recall`, or null when recall is 0. */
export function estimateMissed(found: number, recall: number): number | null {
  checkFound(found);
  if (recall === 0) return null;
  if (!(recall > 0 && recall <= 1)) throw new RangeError('A recall must be in (0, 1].');
  return (found * (1 - recall)) / recall;
}

/** The miss interval from a recall interval, by applying the estimate at both ends. */
export function missedInterval(found: number, recallInterval: readonly [number, number]): [number, number] | null {
  checkFound(found);
  const [low, high] = recallInterval;
  if (!(low >= 0 && high <= 1 && low <= high)) throw new RangeError('A recall interval must lie inside [0, 1].');
  if (high === 0) return null;
  if (low === 0) return null;
  return [(found * (1 - high)) / high, (found * (1 - low)) / low];
}

/** The point estimate and the interval together. */
export function estimateMiss(found: number, recall: number, recallInterval: readonly [number, number]): MissEstimate {
  return { missed: estimateMissed(found, recall), interval: missedInterval(found, recallInterval) };
}

// The single outbound request function for lane 1 and lane 2 checks (specification, section 5.4).
// Every request passes the stop-file check, the per-check-per-route probe cap and the token
// bucket here, and nowhere else.

import type { RequestBudget } from '../core/types.js';
import { RequestMeter } from './budget.js';

export interface OutboundRequest {
  check: string;
  route: string;
}

export type OutboundRefusal = 'stop-file' | 'budget-exhausted' | 'rate-limited' | 'probe-limit';

export interface OutboundOptions {
  /** The effective budget: the smaller of the token's and the scope file's numbers (5.4). */
  budget: RequestBudget;
  startMs: number;
  nowMs: () => number;
  /** True while a stop file exists. Read before every request, never cached. */
  stopped: () => boolean;
  /** The transport. The test passes a function that records the request and returns a body. */
  send: (request: OutboundRequest) => string;
  /** Section 7.6: at most 200 probes per check per route. */
  maxProbesPerCheckRoute?: number;
}

export type OutboundAttempt =
  | { sent: true; response: string; probeNumber: number }
  | { sent: false; refusal: OutboundRefusal };

export const MAX_PROBES_PER_CHECK_ROUTE = 200;

export class Outbound {
  private readonly meter: RequestMeter;
  private readonly probes = new Map<string, number>();
  private readonly maxProbes: number;
  readonly refusals: { request: OutboundRequest; reason: OutboundRefusal }[] = [];
  sentCount = 0;

  constructor(private readonly options: OutboundOptions) {
    this.meter = new RequestMeter(options.budget, options.startMs);
    this.maxProbes = options.maxProbesPerCheckRoute ?? MAX_PROBES_PER_CHECK_ROUTE;
  }

  get used(): number {
    return this.meter.used;
  }

  /** Probes sent for one check on one route. */
  probesOn(check: string, route: string): number {
    return this.probes.get(`${check}\u0000${route}`) ?? 0;
  }

  /** Sends one request if every gate allows it; never throws on a refusal. */
  attempt(request: OutboundRequest): OutboundAttempt {
    const refuse = (reason: OutboundRefusal): OutboundAttempt => {
      this.refusals.push({ request: { ...request }, reason });
      return { sent: false, refusal: reason };
    };
    if (this.options.stopped()) return refuse('stop-file');
    const key = `${request.check}\u0000${request.route}`;
    const count = this.probes.get(key) ?? 0;
    if (count >= this.maxProbes) return refuse('probe-limit');
    if (this.meter.used >= this.options.budget.total) return refuse('budget-exhausted');
    const now = this.options.nowMs();
    if (!this.meter.canSpend(now)) return refuse('rate-limited');
    this.meter.spend(now);
    // Count the probe before calling the transport: a transport that throws was still tried
    // and must count against the per-check-per-route cap and the sent count.
    this.probes.set(key, count + 1);
    this.sentCount += 1;
    const response = this.options.send(request);
    return { sent: true, response, probeNumber: count + 1 };
  }
}

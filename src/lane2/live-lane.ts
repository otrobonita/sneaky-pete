// Lane 2 canary bookkeeping (specification, sections 5.1, 5.4 and 6.2).
// Lane 2 sends no write to an existing object. Its only writes are the canaries it
// creates for this run and removes at the end. Every request still goes through the
// single Outbound budget gate.

import { sha256Hex } from '../core/hash.js';
import type { Outbound, OutboundAttempt } from '../gate/outbound.js';

export type LaneTwoAttempt = OutboundAttempt | { sent: false; refusal: 'not-created' };

export interface LaneTwoCanaryOptions {
  seed: number;
  tokenId: string;
  /** Collection path where this run creates its canary objects, for example /api/canaries. */
  collection: string;
}

export class LaneTwoCanarySession {
  private readonly planted = new Map<string, string>();
  private counter = 0;

  constructor(
    private readonly outbound: Outbound,
    private readonly options: LaneTwoCanaryOptions,
  ) {}

  /** Canary ids are deterministic: sp-canary- plus 32 hex chars (section 6.2). */
  private nextId(): string {
    const id = `sp-canary-${sha256Hex(`${String(this.options.seed)}${this.options.tokenId}${String(this.counter)}`).slice(0, 32)}`;
    this.counter += 1;
    return id;
  }

  private path(id: string): string {
    return `${this.options.collection.replace(/\/+$/, '')}/${id}`;
  }

  get plantedIds(): readonly string[] {
    return [...this.planted.keys()];
  }

  /** Creates one canary object. The object is ours only after the write was sent. */
  plant(check: string): string | null {
    const id = this.nextId();
    const attempt = this.outbound.attempt({ check, route: `POST ${this.path(id)}` });
    if (!attempt.sent) return null;
    this.planted.set(id, this.path(id));
    return id;
  }

  /** A write is allowed only to a canary created by this session. */
  writeOwned(check: string, id: string): LaneTwoAttempt {
    const path = this.planted.get(id);
    if (path === undefined) return { sent: false, refusal: 'not-created' };
    return this.outbound.attempt({ check, route: `PATCH ${path}` });
  }

  /** Removes one canary. It stays recorded until a delete request was actually sent. */
  remove(check: string, id: string): LaneTwoAttempt {
    const path = this.planted.get(id);
    if (path === undefined) return { sent: false, refusal: 'not-created' };
    const attempt = this.outbound.attempt({ check, route: `DELETE ${path}` });
    if (attempt.sent) this.planted.delete(id);
    return attempt;
  }

  /** Removes every canary still planted and reports the ones a refusal left behind. */
  cleanup(): { removed: string[]; remaining: string[] } {
    const removed: string[] = [];
    const remaining: string[] = [];
    for (const id of [...this.planted.keys()]) {
      const attempt = this.outbound.attempt({ check: 'lane2-cleanup', route: `DELETE ${this.path(id)}` });
      if (attempt.sent) {
        this.planted.delete(id);
        removed.push(id);
      } else {
        remaining.push(id);
      }
    }
    return { removed, remaining };
  }
}

// SP-ACC-014: the request budget, the stopping rule, the per-route probe cap and the kill
// switch before every outbound request.

import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { BudgetError, RequestMeter, combinedBudget } from '../src/gate/budget.js';
import { anyStopFilePresent, stopFilePresent, stopWatch } from '../src/gate/killswitch.js';
import { Outbound } from '../src/gate/outbound.js';
import {
  ResponseTally,
  STOPPING_RULE,
  newResponseProbability,
  shouldStopProbing,
} from '../src/gate/stopping.js';
import { temporaryFolder, removeFolder } from './helpers.js';

describe('SP-ACC-014: the request budget, the stopping rule and the kill switch', () => {
  it('takes the smaller of the token budget and the scope-file budget for each field', () => {
    assert.deepEqual(combinedBudget({ total: 100, perSecond: 10, burst: 20 }, null), {
      total: 100,
      perSecond: 10,
      burst: 20,
    });
    assert.deepEqual(combinedBudget({ total: 100, perSecond: 10, burst: 20 }, { total: 60, perSecond: 25, burst: 12 }), {
      total: 60,
      perSecond: 10,
      burst: 12,
    });
  });

  it('spends the burst, refills by perSecond, and stops at the hard total', () => {
    const meter = new RequestMeter({ total: 5, perSecond: 2, burst: 2 }, 0);
    meter.spend(0);
    meter.spend(0);
    assert.equal(meter.canSpend(0), false);
    assert.equal(meter.canSpend(500), true);
    meter.spend(500);
    assert.equal(meter.used, 3);
    assert.equal(meter.canSpend(500), false);
    meter.spend(1000);
    meter.spend(1500);
    assert.equal(meter.used, 5);
    assert.equal(meter.remaining, 0);
    assert.equal(meter.canSpend(1_000_000), false);
    assert.throws(
      () => meter.spend(1_000_000),
      (error: unknown) => error instanceof BudgetError && error.code === 'budget-exhausted',
    );

    const slow = new RequestMeter({ total: 10, perSecond: 1, burst: 1 }, 0);
    slow.spend(0);
    assert.throws(
      () => slow.spend(0),
      (error: unknown) => error instanceof BudgetError && error.code === 'rate-limited',
    );
  });

  it('checks the stop file before every request and sends nothing once it appears', () => {
    let stopped = false;
    let sends = 0;
    const outbound = new Outbound({
      budget: { total: 100, perSecond: 100, burst: 100 },
      startMs: 0,
      nowMs: () => 0,
      stopped: () => stopped,
      send: () => {
        sends += 1;
        return 'ok';
      },
    });
    assert.equal(outbound.attempt({ check: 'SP-01', route: '/a' }).sent, true);
    assert.equal(outbound.attempt({ check: 'SP-01', route: '/a' }).sent, true);
    stopped = true;
    const refused = outbound.attempt({ check: 'SP-01', route: '/a' });
    assert.equal(refused.sent, false);
    if (!refused.sent) assert.equal(refused.refusal, 'stop-file');
    assert.equal(sends, 2);
    assert.equal(outbound.used, 2);
    assert.deepEqual(outbound.refusals.map((entry) => entry.reason), ['stop-file']);
    stopped = false;
    assert.equal(outbound.attempt({ check: 'SP-01', route: '/a' }).sent, true);
    assert.equal(sends, 3);
  });

  it('reads the repository stop file and the scope file stop file again before a request', () => {
    const folder = temporaryFolder();
    try {
      assert.equal(stopFilePresent(folder), false);
      assert.equal(anyStopFilePresent(folder, 'controls/STOP'), false);
      const watch = stopWatch(folder, 'controls/STOP');
      assert.equal(watch(), false);

      mkdirSync(join(folder, 'controls'), { recursive: true });
      writeFileSync(join(folder, 'controls', 'STOP'), 'stop', 'utf8');
      assert.equal(stopFilePresent(folder), false);
      assert.equal(anyStopFilePresent(folder, 'controls/STOP'), true);
      assert.equal(watch(), true);

      rmSync(join(folder, 'controls', 'STOP'));
      assert.equal(watch(), false);
      mkdirSync(join(folder, dirname('.sneaky-pete/STOP')), { recursive: true });
      writeFileSync(join(folder, '.sneaky-pete', 'STOP'), 'stop', 'utf8');
      assert.equal(watch(), true);
    } finally {
      removeFolder(folder);
    }
  });

  it('never sends more than 200 probes for one check on one route, and the same check can probe another route', () => {
    let sends = 0;
    const outbound = new Outbound({
      budget: { total: 1000, perSecond: 100_000, burst: 1000 },
      startMs: 0,
      nowMs: () => 0,
      stopped: () => false,
      send: () => {
        sends += 1;
        return 'ok';
      },
    });
    for (let probe = 0; probe < 200; probe += 1) {
      assert.equal(outbound.attempt({ check: 'SP-01', route: '/a' }).sent, true);
    }
    const blocked = outbound.attempt({ check: 'SP-01', route: '/a' });
    assert.equal(blocked.sent, false);
    if (!blocked.sent) assert.equal(blocked.refusal, 'probe-limit');
    assert.equal(outbound.probesOn('SP-01', '/a'), 200);
    assert.equal(sends, 200);
    assert.equal(outbound.attempt({ check: 'SP-01', route: '/b' }).sent, true);
    assert.equal(outbound.attempt({ check: 'SP-02', route: '/a' }).sent, true);
    assert.equal(sends, 202);
  });

  it('keeps the total inside the token budget and refuses when it is gone', () => {
    let sends = 0;
    const outbound = new Outbound({
      budget: { total: 3, perSecond: 10, burst: 3 },
      startMs: 0,
      nowMs: () => 0,
      stopped: () => false,
      send: () => {
        sends += 1;
        return 'ok';
      },
    });
    assert.equal(outbound.attempt({ check: 'SP-01', route: '/a' }).sent, true);
    assert.equal(outbound.attempt({ check: 'SP-01', route: '/a' }).sent, true);
    assert.equal(outbound.attempt({ check: 'SP-01', route: '/a' }).sent, true);
    const refused = outbound.attempt({ check: 'SP-01', route: '/a' });
    assert.equal(refused.sent, false);
    if (!refused.sent) assert.equal(refused.refusal, 'budget-exhausted');
    assert.equal(sends, 3);
    assert.equal(outbound.used, 3);
  });

  it('stops at P(new) < 0.05 after at least 10 probes, and at 200 probes', () => {
    assert.equal(newResponseProbability(1, 21), 1 / 21);
    assert.equal(shouldStopProbing(9, 0), false);
    assert.equal(shouldStopProbing(10, 0), true);
    assert.equal(shouldStopProbing(10, 1), false);
    assert.equal(shouldStopProbing(20, 1), false);
    assert.equal(shouldStopProbing(21, 1), true);
    assert.equal(shouldStopProbing(200, 200), true);
    assert.deepEqual(STOPPING_RULE, { threshold: 0.05, minimumProbes: 10, maxProbesPerCheckRoute: 200 });
    const tally = new ResponseTally();
    tally.add('a');
    tally.add('a');
    tally.add('b');
    assert.equal(tally.n, 3);
    assert.equal(tally.f1, 1);
  });

  it('keeps recall within 0.02 of the rule off while staying inside the budget', () => {
    const totalBudget = 40_000;
    const run = (stoppingOn: boolean) => {
      const nextProbe = new Map<string, number>();
      const outbound = new Outbound({
        budget: { total: totalBudget, perSecond: totalBudget, burst: totalBudget },
        startMs: 0,
        nowMs: () => 0,
        stopped: () => false,
        send: (request) => {
          const probe = (nextProbe.get(request.route) ?? 0) + 1;
          nextProbe.set(request.route, probe);
          const seed = Number(request.route.slice('route-'.length));
          const vulnerable = seed % 2 === 0;
          // Two vulnerable routes answer only after ten plain responses, so the stopping
          // rule really can lose them: without the rule both are found; with it they are not.
          const answerAt = seed === 100 || seed === 200 ? 15 : 1 + ((seed * 7) % 5);
          return vulnerable && probe === answerAt ? 'canary' : 'base';
        },
      });
      let seeded = 0;
      let hits = 0;
      let maxProbes = 0;
      for (let seed = 1; seed <= 200; seed += 1) {
        const vulnerable = seed % 2 === 0;
        const tally = new ResponseTally();
        let found = false;
        for (let probe = 0; probe < 200; probe += 1) {
          if (stoppingOn && shouldStopProbing(tally.n, tally.f1)) break;
          const sent = outbound.attempt({ check: 'SP-01', route: `route-${String(seed)}` });
          if (!sent.sent) break;
          tally.add(sent.response);
          if (sent.response === 'canary') found = true;
        }
        maxProbes = Math.max(maxProbes, outbound.probesOn('SP-01', `route-${String(seed)}`));
        if (vulnerable) {
          seeded += 1;
          if (found) hits += 1;
        }
      }
      return { recall: hits / seeded, seeded, hits, requests: outbound.used, maxProbes };
    };
    const on = run(true);
    const off = run(false);
    assert.equal(on.seeded, 100);
    assert.equal(on.hits, 98);
    assert.equal(off.hits, 100);
    assert.equal(on.recall, 0.98);
    assert.equal(off.recall, 1);
    assert.ok(Math.abs(on.recall - off.recall) <= 0.02 + Number.EPSILON * 10);
    assert.ok(on.requests < off.requests);
    assert.ok(on.requests <= totalBudget);
    assert.ok(off.requests <= totalBudget);
    assert.ok(on.maxProbes <= 200);
    assert.ok(off.maxProbes <= 200);
  });

  it('counts a transport that throws against the 200 probe cap', () => {
    const outbound = new Outbound({
      budget: { total: 1000, perSecond: 100_000, burst: 1000 },
      startMs: 0,
      nowMs: () => 0,
      stopped: () => false,
      send: () => {
        throw new Error('transport down');
      },
    });
    for (let probe = 0; probe < 200; probe += 1) {
      assert.throws(() => outbound.attempt({ check: 'SP-01', route: '/a' }), /transport down/);
    }
    assert.equal(outbound.probesOn('SP-01', '/a'), 200);
    assert.equal(outbound.used, 200);
    assert.equal(outbound.sentCount, 200);
    const blocked = outbound.attempt({ check: 'SP-01', route: '/a' });
    assert.equal(blocked.sent, false);
    if (!blocked.sent) assert.equal(blocked.refusal, 'probe-limit');
  });

  it('refills to exactly one token at the boundary despite floating-point accumulation', () => {
    const meter = new RequestMeter({ total: 100, perSecond: 100, burst: 1 }, 0);
    meter.spend(0);
    for (let ms = 1; ms < 10; ms += 1) assert.equal(meter.canSpend(ms), false, `before boundary ${String(ms)}`);
    assert.equal(meter.canSpend(10), true);
    meter.spend(10);
    for (let ms = 11; ms < 20; ms += 1) assert.equal(meter.canSpend(ms), false, `second boundary ${String(ms)}`);
    assert.equal(meter.canSpend(20), true);
  });
});

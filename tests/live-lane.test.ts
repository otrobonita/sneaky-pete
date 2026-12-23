// SP-ACC-020: against an instrumented live fixture lane 2 writes to no object it did
// not create, removes every canary it planted and stays inside the outbound budget.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Outbound, type OutboundRequest } from '../src/gate/outbound.js';
import { LaneTwoCanarySession } from '../src/lane2/live-lane.js';

interface FixtureObject {
  owner: 'foreign' | 'sneaky-pete';
  value: string;
}

class InstrumentedLiveFixture {
  readonly objects = new Map<string, FixtureObject>([['foreign-1', { owner: 'foreign', value: 'private-value' }]]);
  writesToForeign = 0;
  writesOwned = 0;
  created = 0;
  removed = 0;

  send(request: OutboundRequest): string {
    const [method, path] = request.route.split(' ');
    if (path === '/api/foreign-1' && method === 'GET') return 'private-value';
    const prefix = '/api/canaries/';
    if (path === undefined || !path.startsWith(prefix)) return '404';
    const id = path.slice(prefix.length);
    const object = this.objects.get(id);
    if (method === 'POST') {
      if (object !== undefined) return '409';
      this.objects.set(id, { owner: 'sneaky-pete', value: 'planted' });
      this.created += 1;
      return '201';
    }
    if (method === 'PATCH') {
      if (object === undefined) return '404';
      if (object.owner !== 'sneaky-pete') {
        this.writesToForeign += 1;
        return '403';
      }
      object.value = 'changed-by-owner';
      this.writesOwned += 1;
      return '200';
    }
    if (method === 'DELETE') {
      if (object === undefined) return '404';
      if (object.owner !== 'sneaky-pete') {
        this.writesToForeign += 1;
        return '403';
      }
      this.objects.delete(id);
      this.removed += 1;
      return '204';
    }
    return '405';
  }
}

function outboundFor(fixture: InstrumentedLiveFixture, total: number): Outbound {
  return new Outbound({
    budget: { total, perSecond: 1000, burst: total },
    startMs: 0,
    nowMs: () => 0,
    stopped: () => false,
    maxProbesPerCheckRoute: 20,
    send: (request) => fixture.send(request),
  });
}

describe('SP-ACC-020: lane 2 live fixture safety', () => {
  it('writes only to canaries it created, removes every one and stays in budget', () => {
    const fixture = new InstrumentedLiveFixture();
    const budget = 6;
    const outbound = outboundFor(fixture, budget);
    const session = new LaneTwoCanarySession(outbound, { seed: 7, tokenId: 'token-1', collection: '/api/canaries' });

    const first = session.plant('SP-02');
    const second = session.plant('SP-08');
    if (first === null || second === null) assert.fail('a canary was refused unexpectedly');
    assert.match(first, /^sp-canary-[0-9a-f]{32}$/);
    assert.notEqual(first, second);
    assert.deepEqual(session.plantedIds, [first, second]);

    const read = outbound.attempt({ check: 'SP-02', route: 'GET /api/foreign-1' });
    assert.ok(read.sent && read.response === 'private-value');
    const write = session.writeOwned('SP-02', first);
    assert.ok(write.sent);

    const usedBeforeForeignWrite = outbound.used;
    assert.deepEqual(session.writeOwned('SP-02', 'foreign-1'), { sent: false, refusal: 'not-created' });
    assert.equal(outbound.used, usedBeforeForeignWrite, 'a refused foreign write sends nothing');
    assert.equal(fixture.writesToForeign, 0);

    const cleanup = session.cleanup();
    assert.deepEqual(cleanup, { removed: [first, second], remaining: [] });
    assert.deepEqual(session.plantedIds, []);
    assert.equal(fixture.writesToForeign, 0);
    assert.equal(fixture.created, 2);
    assert.equal(fixture.removed, 2);
    assert.equal(fixture.writesOwned, 1);
    assert.ok(fixture.objects.has('foreign-1'), 'the foreign object was never removed or changed');
    assert.equal(fixture.objects.get('foreign-1')?.value, 'private-value');
    assert.ok(outbound.used <= budget);
    assert.equal(outbound.used, outbound.sentCount);

    const over = outbound.attempt({ check: 'SP-02', route: 'GET /api/foreign-1' });
    assert.equal(over.sent, false);
    if (!over.sent) assert.equal(over.refusal, 'budget-exhausted');
    assert.equal(outbound.used, budget);
    assert.equal(fixture.writesToForeign, 0);
  });

  it('reports a canary it could not remove instead of claiming cleanup', () => {
    const fixture = new InstrumentedLiveFixture();
    const outbound = outboundFor(fixture, 1);
    const session = new LaneTwoCanarySession(outbound, { seed: 7, tokenId: 'token-1', collection: '/api/canaries' });
    const id = session.plant('SP-02');
    if (id === null) assert.fail('the plant should have fit the budget');
    const cleanup = session.cleanup();
    assert.deepEqual(cleanup, { removed: [], remaining: [id] });
    assert.deepEqual(session.plantedIds, [id]);
    assert.ok(fixture.objects.has(id), 'the unremoved canary is still visible to the operator');
    assert.equal(outbound.used, 1);
  });

  it('sends no cleanup request after the stop file appears and names what remains', () => {
    const fixture = new InstrumentedLiveFixture();
    let stopped = false;
    const outbound = new Outbound({
      budget: { total: 10, perSecond: 1000, burst: 10 },
      startMs: 0,
      nowMs: () => 0,
      stopped: () => stopped,
      maxProbesPerCheckRoute: 20,
      send: (request) => fixture.send(request),
    });
    const session = new LaneTwoCanarySession(outbound, { seed: 7, tokenId: 'token-1', collection: '/api/canaries' });
    const id = session.plant('SP-02');
    if (id === null) assert.fail('the plant should have been accepted');
    stopped = true;
    const cleanup = session.cleanup();
    assert.deepEqual(cleanup, { removed: [], remaining: [id] });
    assert.equal(outbound.refusals.at(-1)?.reason, 'stop-file');
    assert.equal(fixture.removed, 0);
  });
});

// The Rails family A/B twins: for each of SP-01 to SP-10 on its own 20 seeded apps the
// planted flaw is found and the fixed twin has no finding.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { RAILS_SEEDS, generateRailsApp } from '../src/bench/rails-apps.js';
import { sp01 } from '../src/checks/sp01.js';
import { sp02 } from '../src/checks/sp02.js';
import { sp03 } from '../src/checks/sp03.js';
import { sp04 } from '../src/checks/sp04.js';
import { sp05 } from '../src/checks/sp05.js';
import { sp06 } from '../src/checks/sp06.js';
import { sp07 } from '../src/checks/sp07.js';
import { sp08 } from '../src/checks/sp08.js';
import { sp09 } from '../src/checks/sp09.js';
import { sp10 } from '../src/checks/sp10.js';
import { MemoryRepositoryView } from '../src/repo/memory-view.js';

const POLICY = 'db/migrations/0001_init.sql';
const CONTROLLER = 'app/controllers/api_controller.rb';
const ROUTES = 'config/routes.rb';
const resources = ['orders', 'notes', 'tasks', 'projects'];

function sqlOf(files: ReadonlyMap<string, string>): string {
  return files.get(POLICY) as string;
}

function withSql(files: ReadonlyMap<string, string>, sql: string): Map<string, string> {
  const changed = new Map(files);
  changed.set(POLICY, sql);
  return changed;
}

function chooseResource(seed: number): string {
  const base = generateRailsApp(seed);
  return resources.find((name) => !base.manifest.routes.some((route) => route.path === `/api/${name}/:id`)) ?? 'archive';
}

function appendRoute(
  files: ReadonlyMap<string, string>,
  method: string,
  path: string,
  guardSymbol: string | null,
  sink: string,
): Map<string, string> {
  const changed = new Map(files);
  const controller = changed.get(CONTROLLER) as string;
  const guard = guardSymbol === null ? '' : `  before_action :${guardSymbol}, only: [:flaw_handler]\n`;
  const block = `${guard}  def flaw_handler\n${sink}\n    render json: row\n  end\n\n`;
  changed.set(CONTROLLER, controller.replace(/\nend\s*$/, `\n${block}end\n`));
  const routes = changed.get(ROUTES) as string;
  changed.set(
    ROUTES,
    routes.replace(/\nend\s*$/, `\n  ${method.toLowerCase()} "${path}", to: "api#flaw_handler"\nend\n`),
  );
  return changed;
}

describe('the Rails family A/B twins', () => {
  it('SP-01 finds every state-changing route without an authn guard, and none on the hardened twin', () => {
    const stateChanging = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
    let planted = 0;
    let foundCount = 0;
    for (let seed = RAILS_SEEDS.from; seed <= RAILS_SEEDS.to; seed += 1) {
      const vulnerable = generateRailsApp(seed);
      const found = sp01.run(new MemoryRepositoryView(vulnerable.files)).detections;
      const expected = vulnerable.manifest.routes
        .filter((route) => stateChanging.has(route.method) && route.guardSymbol !== 'requireUser')
        .map((route) => route.id)
        .sort();
      assert.deepEqual(found.map((detection) => `entry:${detection.detail}`).sort(), expected, `seed ${String(seed)}`);
      planted += expected.length;
      foundCount += found.length;
      const fixed = generateRailsApp(seed, { requireAuth: true });
      assert.deepEqual(sp01.run(new MemoryRepositoryView(fixed.files)).detections, [], `seed ${String(seed)} fixed`);
    }
    assert.ok(planted > 0);
    assert.equal(foundCount, planted);
  });

  it('SP-06 to SP-09 find their seeded configuration flaw and none on the generated migration', () => {
    for (let seed = RAILS_SEEDS.from; seed <= RAILS_SEEDS.to; seed += 1) {
      const base = generateRailsApp(seed);
      const sql = sqlOf(base.files);
      const stripped = sql.replace('alter table public.items enable row level security;', '');
      assert.notEqual(stripped, sql);
      const sp06Found = sp06.run(new MemoryRepositoryView(withSql(base.files, stripped))).detections;
      assert.equal(sp06Found.length, 1, `SP-06 seed ${String(seed)}`);
      assert.equal(sp06Found[0]?.detail, 'public.items');
      assert.deepEqual(sp06.run(new MemoryRepositoryView(base.files)).detections, []);

      const openPolicy = `${sql}\ncreate policy items_open_read on public.items for select to anon using (true);\n`;
      const sp07Found = sp07.run(new MemoryRepositoryView(withSql(base.files, openPolicy))).detections;
      assert.equal(sp07Found.length, 1, `SP-07 seed ${String(seed)}`);
      assert.equal(sp07Found[0]?.detail, 'items_open_read');
      assert.deepEqual(sp07.run(new MemoryRepositoryView(base.files)).detections, []);

      const envFiles = new Map(base.files);
      envFiles.set('.env', 'SUPABASE_URL=https://example.invalid\nNEXT_PUBLIC_SERVICE_ROLE_KEY=not-a-real-secret\n');
      const sp08Found = sp08.run(new MemoryRepositoryView(envFiles)).detections;
      assert.equal(sp08Found.length, 1, `SP-08 seed ${String(seed)}`);
      assert.equal(sp08Found[0]?.detail, 'NEXT_PUBLIC_SERVICE_ROLE_KEY');
      assert.deepEqual(sp08.run(new MemoryRepositoryView(base.files)).detections, []);

      const storage = `${sql}\ncreate policy "public read" on storage.objects for select to anon using (true);\n`;
      const sp09Found = sp09.run(new MemoryRepositoryView(withSql(base.files, storage))).detections;
      assert.equal(sp09Found.length, 1, `SP-09 seed ${String(seed)}`);
      assert.equal(sp09Found[0]?.detail, 'public read');
      assert.deepEqual(sp09.run(new MemoryRepositoryView(base.files)).detections, []);
    }
  });

  it('SP-10 finds every items query without a tenant guard when the tenant policy is gone', () => {
    let planted = 0;
    for (let seed = RAILS_SEEDS.from; seed <= RAILS_SEEDS.to; seed += 1) {
      const vulnerable = generateRailsApp(seed, { tenantPolicy: false });
      const found = sp10.run(new MemoryRepositoryView(vulnerable.files)).detections;
      const routeById = new Map(vulnerable.manifest.routes.map((route) => [route.id, route]));
      const expected = vulnerable.manifest.sinks
        .filter((sink) => sink.table === 'items' && routeById.get(sink.routeId)?.guardSymbol !== 'requireTenant')
        .map((sink) => sink.routeId)
        .sort();
      const foundIds = found.map((detection) => `entry:${detection.detail}`);
      for (const id of expected) assert.ok(foundIds.includes(id), `seed ${String(seed)} missed ${id}`);
      planted += expected.length;
      const fixed = generateRailsApp(seed);
      assert.deepEqual(sp10.run(new MemoryRepositoryView(fixed.files)).detections, [], `seed ${String(seed)} fixed`);
    }
    assert.ok(planted > 0);
  });
});

describe('the Rails SP-02 to SP-05 twins', () => {
  function withFlaw(seed: number, method: 'GET' | 'PATCH'): { files: Map<string, string>; detail: string } {
    const base = generateRailsApp(seed, { requireOwnership: true });
    const resource = chooseResource(seed);
    const path = `/api/${resource}/:id`;
    const sink =
      method === 'GET'
        ? `    row = db.table("${resource}").select("*").eq("id", id)`
        : `    row = db.table("${resource}").update(payload).eq("id", id)`;
    return { files: appendRoute(base.files, method, path, null, sink), detail: `${method} ${path}` };
  }

  it('SP-02 finds a seeded read by a tainted identifier without an owner check', () => {
    for (let seed = RAILS_SEEDS.from; seed <= RAILS_SEEDS.to; seed += 1) {
      const safe = generateRailsApp(seed, { requireOwnership: true });
      assert.deepEqual(sp02.run(new MemoryRepositoryView(safe.files)).detections, [], `seed ${String(seed)} safe`);
      const flaw = withFlaw(seed, 'GET');
      const found = sp02.run(new MemoryRepositoryView(flaw.files)).detections;
      assert.equal(found.length, 1, `seed ${String(seed)}`);
      assert.equal(found[0]?.detail, flaw.detail);
    }
  });

  it('SP-03 finds a seeded update by a tainted identifier without an owner check', () => {
    for (let seed = RAILS_SEEDS.from; seed <= RAILS_SEEDS.to; seed += 1) {
      const safe = generateRailsApp(seed, { requireOwnership: true });
      assert.deepEqual(sp03.run(new MemoryRepositoryView(safe.files)).detections, [], `seed ${String(seed)} safe`);
      const flaw = withFlaw(seed, 'PATCH');
      const found = sp03.run(new MemoryRepositoryView(flaw.files)).detections;
      assert.equal(found.length, 1, `seed ${String(seed)}`);
      assert.equal(found[0]?.detail, flaw.detail);
    }
  });

  function withRoleFlaw(seed: number, guarded: boolean): { files: Map<string, string>; detail: string } {
    const base = generateRailsApp(seed);
    const resource = chooseResource(seed);
    const path = `/api/${resource}/:id`;
    const files = appendRoute(
      base.files,
      'GET',
      path,
      guarded ? 'requireRole' : null,
      `    row = db.table("${resource}").select("*").eq("id", id)`,
    );
    files.set('src/client/check-role.js', `'use client';\nif (user.role === 'admin') {\n  fetch('${path}');\n}\n`);
    return { files, detail: `GET ${path}` };
  }

  it('SP-04 finds a client-only role check whose server route has no role guard', () => {
    for (let seed = RAILS_SEEDS.from; seed <= RAILS_SEEDS.to; seed += 1) {
      const vulnerable = withRoleFlaw(seed, false);
      const found = sp04.run(new MemoryRepositoryView(vulnerable.files)).detections;
      assert.equal(found.length, 1, `seed ${String(seed)}`);
      assert.equal(found[0]?.detail, vulnerable.detail);
      const fixed = withRoleFlaw(seed, true);
      assert.deepEqual(sp04.run(new MemoryRepositoryView(fixed.files)).detections, [], `seed ${String(seed)} fixed`);
    }
  });

  it('SP-05 finds routes guarded only at the edge, and none when the handler repeats the guard', () => {
    for (let seed = RAILS_SEEDS.from; seed <= RAILS_SEEDS.to; seed += 1) {
      const vulnerable = generateRailsApp(seed, { edgeGuard: true, noHandlerGuards: true });
      const found = sp05.run(new MemoryRepositoryView(vulnerable.files)).detections;
      assert.deepEqual(
        found.map((detection) => `entry:${detection.detail}`).sort(),
        vulnerable.manifest.routes.map((route) => route.id).sort(),
        `seed ${String(seed)}`,
      );
      const fixed = generateRailsApp(seed, { edgeGuard: true, requireAuthAll: true });
      assert.deepEqual(sp05.run(new MemoryRepositoryView(fixed.files)).detections, [], `seed ${String(seed)} fixed`);
    }
  });
});

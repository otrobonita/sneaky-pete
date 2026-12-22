// The Express adapter: detect the stack and recover every route, handler guard, data policy
// and table in the manifest of its 20 seeded apps, and none else (SP-ACC-003, SP-ACC-017).

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EXPRESS_SEEDS, generateExpressApp } from '../src/bench/express-apps.js';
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
import { stackAdapterFor } from '../src/graph/adapters.js';
import { express } from '../src/graph/express.js';
import { MemoryRepositoryView } from '../src/repo/memory-view.js';

describe('the Express adapter', () => {
  it('detects a seeded Express app and not a folder without the dependency', () => {
    const app = generateExpressApp(1);
    assert.equal(express.detect(new MemoryRepositoryView(app.files)), true);
    assert.equal(express.detect(new MemoryRepositoryView(new Map([['README.md', 'x\n']]))), false);
    assert.equal(stackAdapterFor(new MemoryRepositoryView(app.files)), express);
  });

  it('recovers every route, guard, data policy and table of all 20 manifests, with their kinds and location', () => {
    let guardsSeen = 0;
    for (let seed = EXPRESS_SEEDS.from; seed <= EXPRESS_SEEDS.to; seed += 1) {
      const app = generateExpressApp(seed);
      const view = new MemoryRepositoryView(app.files);
      const graph = express.extract(view);
      const entries = graph.nodes.filter((node) => node.kind === 'entry');
      assert.deepEqual(entries.map((node) => node.id), app.manifest.routes.map((route) => route.id), `seed ${String(seed)}`);
      const sinks = graph.nodes.filter((node) => node.kind === 'sink');
      assert.deepEqual(sinks.map((node) => node.id), app.manifest.sinks.map((sink) => sink.id), `seed ${String(seed)}`);
      for (const node of sinks) {
        const sink = app.manifest.sinks.find((candidate) => candidate.id === node.id);
        assert.ok(sink !== undefined);
        assert.equal(node.operation, sink.operation);
        assert.equal(node.sinkKind, sink.sinkKind);
        assert.equal(node.taintedIdentifier, sink.taintedIdentifier);
        assert.equal(node.location?.file, sink.file);
        assert.equal(node.location?.startLine, sink.line);
        const from = graph.edges.find((edge) => edge.to === node.id && edge.kind === 'flows-to')?.from;
        assert.ok(from !== undefined && (from.startsWith('entry:') || from.startsWith('guard:')));
      }
      const handlers = graph.nodes.filter((node) => node.kind === 'guard' && node.guardPlacement === 'handler');
      assert.deepEqual(handlers.map((node) => node.id), app.manifest.guards.map((guard) => guard.id), `seed ${String(seed)}`);
      assert.deepEqual(
        handlers.map((node) => ({ id: node.id, kind: node.guardKind, placement: node.guardPlacement })),
        app.manifest.guards.map((guard) => ({ id: guard.id, kind: guard.kind, placement: guard.placement })),
      );
      const policies = graph.nodes.filter((node) => node.kind === 'guard' && node.guardPlacement === 'data');
      assert.deepEqual(policies.map((node) => node.id), app.manifest.dataPolicies.map((policy) => policy.id));
      for (const node of policies) {
        const policy = app.manifest.dataPolicies.find((candidate) => candidate.id === node.id);
        assert.ok(policy !== undefined);
        assert.equal(node.guardKind, 'data-policy');
        assert.deepEqual(node.enforces, policy.enforces);
        assert.deepEqual(node.policy, {
          command: policy.command,
          roles: policy.roles,
          using: policy.using,
          withCheck: policy.withCheck,
        });
        assert.equal(node.location?.file, policy.file);
      }
      const assets = graph.nodes.filter((node) => node.kind === 'asset');
      assert.deepEqual(assets.map((node) => node.id), app.manifest.tables.map((table) => `asset:table:${table.name}`));
      for (const node of assets) {
        const table = app.manifest.tables.find((candidate) => `asset:table:${candidate.name}` === node.id);
        assert.ok(table !== undefined);
        assert.equal(node.rowLevelSecurity, table.rowLevelSecurity);
        assert.equal(node.tenantColumn !== null, table.hasTenantColumn);
        assert.equal(node.userColumn !== null, table.hasUserColumn);
      }
      assert.equal(graph.nodes.length, entries.length + handlers.length + policies.length + assets.length + sinks.length);
      const protects = graph.edges.filter((edge) => edge.kind === 'protects');
      assert.equal(protects.length, app.manifest.dataPolicies.length);
      for (const policy of policies) {
        const asset = graph.edges.find((edge) => edge.from === policy.id && edge.kind === 'protects')?.to;
        assert.equal(asset, `asset:table:${app.manifest.dataPolicies.find((candidate) => candidate.id === policy.id)?.table}`);
      }
      for (const node of entries) {
        assert.equal(node.untrusted, true, node.id);
        const route = app.manifest.routes.find((candidate) => candidate.id === node.id);
        assert.ok(route !== undefined);
        assert.deepEqual(node.location, { file: route.file, startLine: route.line, endLine: route.line });
      }
      for (const node of handlers) {
        assert.equal(node.guardPlacement, 'handler');
        assert.equal(node.location?.file, 'src/app.js');
      }
      assert.deepEqual(express.extract(new MemoryRepositoryView(app.files)), graph);
      guardsSeen += handlers.length + policies.length;
    }
    assert.ok(guardsSeen > 0);
  });

  it('does not call a Next.js app an Express app', () => {
    const next = new Map([
      ['package.json', '{"dependencies":{"next":"15.0.0"}}\n'],
      ['src/app/api/x/route.js', 'export async function GET() {}\n'],
    ]);
    assert.equal(express.detect(new MemoryRepositoryView(next)), false);
  });
});

describe('the Express SP-01 twin', () => {
  it('finds every state-changing route without an authn guard, and none on the hardened twin', () => {
    const stateChanging = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
    let planted = 0;
    let foundCount = 0;
    for (let seed = EXPRESS_SEEDS.from; seed <= EXPRESS_SEEDS.to; seed += 1) {
      const vulnerable = generateExpressApp(seed);
      const found = sp01.run(new MemoryRepositoryView(vulnerable.files)).detections;
      const expected = vulnerable.manifest.routes
        .filter((route) => stateChanging.has(route.method) && route.guardSymbol !== 'requireUser')
        .map((route) => `entry:${route.method} ${route.path}`)
        .sort();
      assert.deepEqual(found.map((detection) => `entry:${detection.detail}`).sort(), expected, `seed ${String(seed)}`);
      planted += expected.length;
      foundCount += found.length;

      const fixed = generateExpressApp(seed, { requireAuth: true });
      assert.equal(
        fixed.manifest.routes.filter((route) => stateChanging.has(route.method) && route.guardSymbol !== 'requireUser').length,
        0,
        `seed ${String(seed)} fixed twin still has an unguarded state-changing route`,
      );
      assert.deepEqual(sp01.run(new MemoryRepositoryView(fixed.files)).detections, [], `seed ${String(seed)} fixed twin`);
    }
    assert.ok(planted > 0);
    assert.equal(foundCount, planted);
  });
});

describe('the Express SP-10 twin', () => {
  it('finds every items query without a tenant guard when the tenant policy is gone, and none with the policy', () => {
    let planted = 0;
    for (let seed = EXPRESS_SEEDS.from; seed <= EXPRESS_SEEDS.to; seed += 1) {
      const vulnerable = generateExpressApp(seed, { tenantPolicy: false });
      const found = sp10.run(new MemoryRepositoryView(vulnerable.files)).detections;
      const routeById = new Map(vulnerable.manifest.routes.map((route) => [route.id, route]));
      const expected = vulnerable.manifest.sinks
        .filter((sink) => sink.table === 'items' && routeById.get(sink.routeId)?.guardSymbol !== 'requireTenant')
        .map((sink) => sink.routeId)
        .sort();
      assert.deepEqual(found.map((detection) => `entry:${detection.detail}`).sort(), expected, `seed ${String(seed)}`);
      planted += expected.length;

      const fixed = generateExpressApp(seed);
      assert.deepEqual(sp10.run(new MemoryRepositoryView(fixed.files)).detections, [], `seed ${String(seed)} fixed twin`);
    }
    assert.ok(planted > 0);
  });
});

describe('the Express configuration twins, SP-06 to SP-09', () => {
  const POLICY = 'db/migrations/0001_init.sql';
  const sqlOf = (files: ReadonlyMap<string, string>): string => files.get(POLICY) as string;
  const withSql = (files: ReadonlyMap<string, string>, sql: string): Map<string, string> => {
    const changed = new Map(files);
    changed.set(POLICY, sql);
    return changed;
  };

  it('SP-06 finds a table missing its row-level security, and none with the generated migration', () => {
    for (let seed = EXPRESS_SEEDS.from; seed <= EXPRESS_SEEDS.to; seed += 1) {
      const base = generateExpressApp(seed);
      const sql = sqlOf(base.files);
      const stripped = sql.replace('alter table public.items enable row level security;', '');
      assert.notEqual(stripped, sql, `seed ${String(seed)}`);
      const found = sp06.run(new MemoryRepositoryView(withSql(base.files, stripped))).detections;
      assert.equal(found.length, 1, `seed ${String(seed)}`);
      assert.equal(found[0]?.detail, 'public.items');
      assert.deepEqual(sp06.run(new MemoryRepositoryView(base.files)).detections, [], `seed ${String(seed)}`);
    }
  });

  it('SP-07 finds an always-true policy for a client role, and none on the generated migration', () => {
    for (let seed = EXPRESS_SEEDS.from; seed <= EXPRESS_SEEDS.to; seed += 1) {
      const base = generateExpressApp(seed);
      const sql = `${sqlOf(base.files)}\ncreate policy items_open_read on public.items for select to anon using (true);\n`;
      const found = sp07.run(new MemoryRepositoryView(withSql(base.files, sql))).detections;
      assert.equal(found.length, 1, `seed ${String(seed)}`);
      assert.equal(found[0]?.detail, 'items_open_read');
      assert.deepEqual(sp07.run(new MemoryRepositoryView(base.files)).detections, [], `seed ${String(seed)}`);
    }
  });

  it('SP-08 finds a privileged key under a public environment prefix, and none without it', () => {
    for (let seed = EXPRESS_SEEDS.from; seed <= EXPRESS_SEEDS.to; seed += 1) {
      const base = generateExpressApp(seed);
      const files = new Map(base.files);
      files.set('.env', 'SUPABASE_URL=https://example.invalid\nNEXT_PUBLIC_SERVICE_ROLE_KEY=not-a-real-secret\n');
      const found = sp08.run(new MemoryRepositoryView(files)).detections;
      assert.equal(found.length, 1, `seed ${String(seed)}`);
      assert.equal(found[0]?.detail, 'NEXT_PUBLIC_SERVICE_ROLE_KEY');
      assert.deepEqual(sp08.run(new MemoryRepositoryView(base.files)).detections, [], `seed ${String(seed)}`);
    }
  });

  it('SP-09 finds an anonymous storage policy, and none on the generated migration', () => {
    for (let seed = EXPRESS_SEEDS.from; seed <= EXPRESS_SEEDS.to; seed += 1) {
      const base = generateExpressApp(seed);
      const sql = `${sqlOf(base.files)}\ncreate policy "public read" on storage.objects for select to anon using (true);\n`;
      const found = sp09.run(new MemoryRepositoryView(withSql(base.files, sql))).detections;
      assert.equal(found.length, 1, `seed ${String(seed)}`);
      assert.equal(found[0]?.detail, 'public read');
      assert.deepEqual(sp09.run(new MemoryRepositoryView(base.files)).detections, [], `seed ${String(seed)}`);
    }
  });
});

describe('the Express SP-02 and SP-03 twins', () => {
  const resources = ['orders', 'notes', 'tasks', 'projects'];
  function addFlaw(seed: number, method: 'GET' | 'PATCH'): { files: Map<string, string>; detail: string } {
    const base = generateExpressApp(seed, { requireOwnership: true });
    const resource =
      resources.find((name) => !base.manifest.routes.some((route) => route.id === `entry:${method} /api/${name}/:id`)) ??
      ('archive' as string);
    const path = `/api/${resource}/:id`;
    const handler =
      method === 'GET'
        ? `app.get('${path}', async (req, res) => {\n  const result = await db.from('${resource}').select('*').eq('id', req.params.id);\n  res.json(result);\n});\n`
        : `app.patch('${path}', async (req, res) => {\n  const result = await db.from('${resource}').update(req.body).eq('id', req.params.id);\n  res.json(result);\n});\n`;
    const source = base.files.get('src/app.js') as string;
    const files = new Map(base.files);
    files.set('src/app.js', source.replace('module.exports = app;', `${handler}\nmodule.exports = app;`));
    return { files, detail: `${method} ${path}` };
  }

  it('SP-02 finds the seeded read by a tainted identifier without an ownership guard, and none when ownership is on', () => {
    for (let seed = EXPRESS_SEEDS.from; seed <= EXPRESS_SEEDS.to; seed += 1) {
      const safe = generateExpressApp(seed, { requireOwnership: true });
      assert.deepEqual(sp02.run(new MemoryRepositoryView(safe.files)).detections, [], `seed ${String(seed)} safe`);
      const flaw = addFlaw(seed, 'GET');
      const found = sp02.run(new MemoryRepositoryView(flaw.files)).detections;
      assert.equal(found.length, 1, `seed ${String(seed)}`);
      assert.equal(found[0]?.detail, flaw.detail);
    }
  });

  it('SP-03 finds the seeded update by a tainted identifier without an ownership guard, and none when ownership is on', () => {
    for (let seed = EXPRESS_SEEDS.from; seed <= EXPRESS_SEEDS.to; seed += 1) {
      const safe = generateExpressApp(seed, { requireOwnership: true });
      assert.deepEqual(sp03.run(new MemoryRepositoryView(safe.files)).detections, [], `seed ${String(seed)} safe`);
      const flaw = addFlaw(seed, 'PATCH');
      const found = sp03.run(new MemoryRepositoryView(flaw.files)).detections;
      assert.equal(found.length, 1, `seed ${String(seed)}`);
      assert.equal(found[0]?.detail, flaw.detail);
    }
  });
});

describe('the Express SP-04 twin', () => {
  const resources = ['orders', 'notes', 'tasks', 'projects'];

  function withRoleFlaw(seed: number, guarded: boolean): { files: Map<string, string>; detail: string } {
    const base = generateExpressApp(seed);
    const resource =
      resources.find((name) => !base.manifest.routes.some((route) => route.path === `/api/${name}/:id`)) ?? 'archive';
    const path = `/api/${resource}/:id`;
    const guard = guarded ? 'requireRole, ' : '';
    const handler = `app.get('${path}', ${guard}(req, res) => {\n  const result = await db.from('${resource}').select('*').eq('id', req.params.id);\n  res.json(result);\n});\n`;
    const source = base.files.get('src/app.js') as string;
    const files = new Map(base.files);
    files.set('src/app.js', source.replace('module.exports = app;', `${handler}\nmodule.exports = app;`));
    files.set('src/client/check-role.js', `'use client';\nif (user.role === 'admin') {\n  fetch('${path}');\n}\n`);
    return { files, detail: `GET ${path}` };
  }

  it('SP-04 finds a client-only role check whose server route has no role guard, and none when requireRole guards it', () => {
    for (let seed = EXPRESS_SEEDS.from; seed <= EXPRESS_SEEDS.to; seed += 1) {
      const vulnerable = withRoleFlaw(seed, false);
      const found = sp04.run(new MemoryRepositoryView(vulnerable.files)).detections;
      assert.equal(found.length, 1, `seed ${String(seed)}`);
      assert.equal(found[0]?.detail, vulnerable.detail);
      const fixed = withRoleFlaw(seed, true);
      assert.deepEqual(sp04.run(new MemoryRepositoryView(fixed.files)).detections, [], `seed ${String(seed)} fixed`);
    }
  });
});

describe('the Express SP-05 twin', () => {
  it('SP-05 finds every route guarded only at the edge, and none when the handler repeats the guard', () => {
    for (let seed = EXPRESS_SEEDS.from; seed <= EXPRESS_SEEDS.to; seed += 1) {
      const vulnerable = generateExpressApp(seed, { edgeGuard: true, noHandlerGuards: true });
      const found = sp05.run(new MemoryRepositoryView(vulnerable.files)).detections;
      const expected = vulnerable.manifest.routes.map((route) => route.id).sort();
      assert.deepEqual(found.map((detection) => `entry:${detection.detail}`).sort(), expected, `seed ${String(seed)}`);
      const fixed = generateExpressApp(seed, { edgeGuard: true, requireAuthAll: true });
      assert.deepEqual(sp05.run(new MemoryRepositoryView(fixed.files)).detections, [], `seed ${String(seed)} fixed`);
    }
  });
});

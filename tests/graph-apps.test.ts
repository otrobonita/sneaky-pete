// The graph-app generator of section 8.2: 200 seeded apps and a manifest of every route,
// guard and data policy they were generated with.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  GRAPH_APP_VERSION,
  GRAPH_SEEDS,
  type GraphApp,
  type GraphAppGuard,
  generateGraphApp,
} from '../src/bench/graph-apps.js';
import { canonicalize } from '../src/core/canonical.js';
import { sha256OfCanonical } from '../src/core/hash.js';
import { compareCodeUnits } from '../src/core/text.js';

const SEEDS = Array.from({ length: 200 }, (_, index) => index + 1);

function sortedFiles(files: ReadonlyMap<string, string>): [string, string][] {
  return [...files].sort(([a], [b]) => compareCodeUnits(a, b));
}

function sourceOf(app: GraphApp, file: string): string {
  const content = app.files.get(file);
  assert.ok(content !== undefined, `the manifest names ${file}, which the app does not hold`);
  return content;
}

/** The route path an app-router `route.ts` file serves. */
function routePathOf(file: string): string {
  const marker = '/app';
  const at = file.indexOf(marker);
  let rest: string;
  if (at >= 0) rest = file.slice(at + marker.length);
  else if (file.startsWith('app/')) rest = `/${file.slice(4)}`;
  else assert.fail(`not an app-router file: ${file}`);
  return rest.replace(/\/route\.ts$/, '');
}

/** The methods a route file exports. */
function exportedMethods(source: string): string[] {
  return [...source.matchAll(/export async function (GET|POST|PUT|PATCH|DELETE)\(/g)].map(
    (match) => match[1] ?? '',
  );
}

const GUARD_KINDS: Record<string, GraphAppGuard['kind']> = {
  requireUser: 'authn',
  requireTenant: 'tenant',
  assertOwner: 'ownership',
  requireRole: 'role',
  checkRateLimit: 'rate-limit',
};

describe('the graph-app generator', () => {
  it('generates the same bytes for the same seed', () => {
    for (const seed of [1, 7, 50, 100, 200]) {
      const one = generateGraphApp(seed);
      const two = generateGraphApp(seed);
      assert.equal(canonicalize(sortedFiles(one.files)), canonicalize(sortedFiles(two.files)), `seed ${String(seed)}`);
      assert.equal(canonicalize(one.manifest), canonicalize(two.manifest), `seed ${String(seed)}`);
    }
  });

  it('stays what it was, byte for byte', () => {
    // One digest over the whole corpus: the 200 apps and their manifests. A deliberate change
    // to the generator changes this value; an accidental one stops here.
    const corpus = SEEDS.map((seed) => {
      const app = generateGraphApp(seed);
      return [seed, sortedFiles(app.files), app.manifest];
    });
    assert.equal(sha256OfCanonical(corpus), '005c76f0fd6301349485eafb6628a98443ca437111ed5d459785a993d662d6e6');
  });

  it('differs between seeds', () => {
    const seen = new Set<string>();
    for (const seed of SEEDS) seen.add(canonicalize(sortedFiles(generateGraphApp(seed).files)));
    assert.equal(seen.size, SEEDS.length);
  });

  it('names every route it generates, and nothing else', () => {
    for (const seed of SEEDS) {
      const app = generateGraphApp(seed);
      const found = new Set<string>();
      for (const [file, content] of app.files) {
        if (!file.endsWith('/route.ts')) continue;
        const path = routePathOf(file);
        for (const method of exportedMethods(content)) found.add(`entry:${method} ${path}`);
      }
      const listed = new Set(app.manifest.routes.map((route) => route.id));
      assert.deepEqual([...found].sort(compareCodeUnits), [...listed].sort(compareCodeUnits), `seed ${String(seed)}`);
      for (const route of app.manifest.routes) {
        assert.equal(route.id, `entry:${route.method} ${route.path}`, `seed ${String(seed)}`);
        assert.equal(routePathOf(route.file), route.path, `seed ${String(seed)}`);
        assert.ok(sourceOf(app, route.file).includes(`export async function ${route.method}(`), route.id);
      }
      assert.deepEqual(app.manifest.routes, [...app.manifest.routes].sort((a, b) => compareCodeUnits(a.id, b.id)));
    }
  });

  it('names every guard it wires into a handler or the edge', () => {
    for (const seed of SEEDS) {
      const app = generateGraphApp(seed);
      const source = [...app.files.values()].join('\n');
      const called = new Set<string>();
      for (const [symbol, kind] of Object.entries(GUARD_KINDS)) {
        if (new RegExp(`\\b${symbol}\\(`).test(source)) called.add(`${symbol}:${kind}`);
      }
      // A schema parse call is the validation guard.
      for (const match of source.matchAll(/\b([a-z]+Schema)\.parse\(/g)) {
        called.add(`${match[1] ?? ''}:validation`);
      }
      if (/export function middleware\(/.test(source)) called.add('middleware:authn');
      const listed = new Set(app.manifest.guards.map((guard) => `${guard.symbol}:${guard.kind}`));
      assert.deepEqual([...called].sort(compareCodeUnits), [...listed].sort(compareCodeUnits), `seed ${String(seed)}`);
      for (const guard of app.manifest.guards) {
        assert.equal(guard.id, `guard:${guard.file}#${guard.symbol}`, `seed ${String(seed)}`);
        sourceOf(app, guard.file);
        assert.equal(GUARD_KINDS[guard.symbol] ?? (guard.symbol.endsWith('Schema') ? 'validation' : 'authn'), guard.kind);
        if (guard.symbol === 'middleware') assert.equal(guard.placement, 'edge');
        else assert.equal(guard.placement, 'handler');
      }
      assert.deepEqual(app.manifest.guards, [...app.manifest.guards].sort((a, b) => compareCodeUnits(a.id, b.id)));
    }
  });

  it('names every data policy and table the migration creates', () => {
    for (const seed of SEEDS) {
      const app = generateGraphApp(seed);
      const sql = sourceOf(app, 'supabase/migrations/0001_init.sql');
      const policies = [...sql.matchAll(/create policy (\w+) on ([\w.]+)/g)].map((match) => ({
        name: match[1] ?? '',
        table: match[2] ?? '',
      }));
      const listed = app.manifest.dataPolicies.map((policy) => ({ name: policy.name, table: policy.table }));
      const byName = (left: { name: string }, right: { name: string }): number =>
        compareCodeUnits(left.name, right.name);
      assert.deepEqual([...policies].sort(byName), [...listed].sort(byName), `seed ${String(seed)}`);
      for (const policy of app.manifest.dataPolicies) {
        assert.equal(policy.id, `guard:${policy.file}#${policy.name}`, `seed ${String(seed)}`);
        assert.ok(sql.includes(`alter table ${policy.table} enable row level security;`), `seed ${String(seed)}`);
        assert.equal(policy.roles.includes('authenticated'), true, `seed ${String(seed)}`);
      }
      for (const table of app.manifest.tables) {
        assert.ok(sql.includes(`create table ${table.name} (`), `seed ${String(seed)} ${table.name}`);
        assert.equal(table.rowLevelSecurity, true);
      }
      assert.deepEqual(
        app.manifest.dataPolicies,
        [...app.manifest.dataPolicies].sort((a, b) => compareCodeUnits(a.id, b.id)),
      );
    }
  });

  it('seeds one odd-one-out route in a sibling group', () => {
    for (const seed of SEEDS) {
      const app = generateGraphApp(seed);
      const seedInfo = app.manifest.siblingSeed;
      assert.equal(seedInfo.guardKind, 'rate-limit');
      const route = app.manifest.routes.find((candidate) => candidate.id === seedInfo.route);
      assert.ok(route !== undefined, `seed ${String(seed)}`);
      assert.equal(route.path.slice(0, seedInfo.parent.length), seedInfo.parent);
      assert.equal(seedInfo.asset, app.manifest.tables[0]?.name ? `asset:table:${app.manifest.tables[0].name}` : '');
      // The guards of that route group: the rate-limit guard sits on the other siblings.
      const siblings = app.manifest.routes.filter(
        (candidate) => candidate.path.startsWith(`${seedInfo.parent}/`) && candidate.method === 'GET',
      );
      assert.ok(siblings.length >= 7, `seed ${String(seed)} has ${String(siblings.length)} siblings`);
      const source = sourceOf(app, route.file);
      assert.ok(!source.includes('checkRateLimit('), `seed ${String(seed)}: the odd route has the guard`);
    }
  });

  it('refuses a seed outside 1 to 200', () => {
    assert.equal(GRAPH_APP_VERSION, 'sneaky-pete.graph-app.v1');
    assert.deepEqual(GRAPH_SEEDS, { from: 1, to: 200 });
    assert.throws(() => generateGraphApp(0), RangeError);
    assert.throws(() => generateGraphApp(201), RangeError);
    assert.throws(() => generateGraphApp(1.5), RangeError);
  });
});

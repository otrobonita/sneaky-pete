// The first seeded app of the Express adapter (specification, section 4.3). Each seed is a
// small Express project with a manifest of its routes. The adapter must recover every route
// in the manifest, and none else.

import { Prng } from '../core/prng.js';
import { compareCodeUnits } from '../core/text.js';
import { entryId, guardId, sinkId } from '../graph/ids.js';

export const EXPRESS_APP_VERSION = 'sneaky-pete.express-app.v1';
export const EXPRESS_SEEDS = { from: 1, to: 20 } as const;
export const EXPRESS_APP_FILE = 'src/app.js';

export interface ExpressRoute {
  id: string;
  method: string;
  path: string;
  file: string;
  line: number;
  guardSymbol: string | null;
}

export interface ExpressGuard {
  id: string;
  kind: 'authn' | 'ownership' | 'tenant';
  placement: 'handler';
  file: string;
  symbol: string;
}

export interface ExpressDataPolicy {
  id: string;
  file: string;
  table: string;
  name: string;
  command: 'select' | 'insert' | 'update' | 'delete' | 'all';
  roles: string[];
  using: string | null;
  withCheck: string | null;
  enforces: string[];
}

export interface ExpressTable {
  name: string;
  rowLevelSecurity: boolean;
  hasTenantColumn: boolean;
  hasUserColumn: boolean;
}

export interface ExpressSink {
  id: string;
  routeId: string;
  table: string;
  operation: 'select' | 'insert' | 'update' | 'delete';
  sinkKind: 'read' | 'write' | 'delete';
  taintedIdentifier: boolean;
  file: string;
  line: number;
}

export interface ExpressAppManifest {
  version: typeof EXPRESS_APP_VERSION;
  seed: number;
  routes: ExpressRoute[];
  guards: ExpressGuard[];
  dataPolicies: ExpressDataPolicy[];
  tables: ExpressTable[];
  sinks: ExpressSink[];
}

export interface ExpressApp {
  files: Map<string, string>;
  manifest: ExpressAppManifest;
}

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;
const RESOURCES = ['items', 'orders', 'notes', 'tasks', 'projects', 'sessions', 'accounts', 'roles'] as const;
const GUARDS = [
  { symbol: 'requireUser', kind: 'authn' as const },
  { symbol: 'requireOwner', kind: 'ownership' as const },
  { symbol: 'requireTenant', kind: 'tenant' as const },
] as const;
export interface ExpressAppOptions {
  /** Put an authentication guard on every state-changing route (the fixed SP-01 twin). */
  requireAuth?: boolean;
  /** Put an ownership guard on every :id route (the fixed SP-02 and SP-03 twin). */
  requireOwnership?: boolean;
  /** Keep the tenant-enforcing policy (true by default; false is the vulnerable SP-10 twin). */
  tenantPolicy?: boolean;
  /** Add an `app.use('/api', requireUser)` edge guard (the SP-05 twin). */
  edgeGuard?: boolean;
  /** Do not put any handler guard on a route (the vulnerable SP-05 edge-only twin). */
  noHandlerGuards?: boolean;
  /** Put an authentication guard on every route, whatever the method (the fixed SP-05 twin). */
  requireAuthAll?: boolean;
}

const GUARD_FILE = EXPRESS_APP_FILE;
const POLICY_FILE = 'db/migrations/0001_init.sql';
export const MIGRATION = [
  'create table public.items (',
  '  id uuid primary key,',
  '  user_id uuid not null,',
  '  tenant_id uuid not null',
  ');',
  '',
  'alter table public.items enable row level security;',
  '',
  'create policy items_select_own on public.items',
  '  for select to authenticated',
  '  using (user_id = auth.uid());',
  '',
  'create policy items_tenant_all on public.items',
  '  for all to authenticated',
  "  using (tenant_id = auth.jwt() ->> 'tenant_id');",
  '',
].join('\n');
export const DATA_POLICIES: ExpressDataPolicy[] = [
  {
    id: guardId(POLICY_FILE, 'items_select_own'),
    file: POLICY_FILE,
    table: 'public.items',
    name: 'items_select_own',
    command: 'select',
    roles: ['authenticated'],
    using: '(user_id = auth.uid())',
    withCheck: null,
    enforces: ['ownership'],
  },
  {
    id: guardId(POLICY_FILE, 'items_tenant_all'),
    file: POLICY_FILE,
    table: 'public.items',
    name: 'items_tenant_all',
    command: 'all',
    roles: ['authenticated'],
    using: "(tenant_id = auth.jwt() ->> 'tenant_id')",
    withCheck: null,
    enforces: ['tenant'],
  },
];
export const TABLES: ExpressTable[] = [
  { name: 'public.items', rowLevelSecurity: true, hasTenantColumn: true, hasUserColumn: true },
];

export function generateExpressApp(seed: number, options: ExpressAppOptions = {}): ExpressApp {
  const prng = new Prng(`sneaky-pete.express-app.v1:${String(seed)}`);
  const req = 'require';
  const lines = ["'use strict';", `const express = ${req}('express');`, 'const app = express();', ''];
  if (options.edgeGuard === true) lines.push("app.use('/api', requireUser);", '');
  const routeCount = 2 + prng.int(3);
  const tenantPolicy = options.tenantPolicy !== false;
  const migration = tenantPolicy ? MIGRATION : MIGRATION.replace(/\ncreate policy items_tenant_all[\s\S]*?;\n/, '\n');
  const dataPolicies = tenantPolicy ? DATA_POLICIES : DATA_POLICIES.filter((policy) => policy.name !== 'items_tenant_all');
  const routes: ExpressRoute[] = [];
  const sinks: ExpressSink[] = [];
  const guards: ExpressGuard[] = [];
  const seenGuards = new Set<string>();
  const used = new Set<string>();
  for (let index = 0; index < routeCount; index += 1) {
    let method = prng.pick(METHODS);
    let resource = prng.pick(RESOURCES);
    let path = `/api/${resource}`;
    if (prng.int(2) === 0) {
      resource = prng.pick(RESOURCES);
      path = `/api/${resource}/:id`;
    }
    let id = entryId(method.toUpperCase(), path);
    while (used.has(id)) {
      method = prng.pick(METHODS);
      resource = prng.pick(RESOURCES);
      path = `/api/${resource}`;
      id = entryId(method.toUpperCase(), path);
    }
    used.add(id);
    const line = lines.length + 1;
    let guard = prng.int(2) === 0 ? prng.pick(GUARDS) : null;
    if (options.noHandlerGuards === true) guard = null;
    if (options.requireAuth === true && method !== 'get' && guard?.symbol !== 'requireUser') guard = GUARDS[0];
    if (options.requireAuthAll === true && guard?.symbol !== 'requireUser') guard = GUARDS[0];
    if (options.requireOwnership === true && path.includes(':id') && guard?.symbol !== 'requireOwner') guard = GUARDS[1];
    if (guard === null) {
      lines.push(`app.${method}('${path}', (req, res) => {`);
    } else {
      lines.push(`app.${method}('${path}', ${guard.symbol}, (req, res) => {`);
      const guardNodeId = guardId(GUARD_FILE, guard.symbol);
      if (!seenGuards.has(guardNodeId)) {
        seenGuards.add(guardNodeId);
        guards.push({ id: guardNodeId, kind: guard.kind, placement: 'handler', file: GUARD_FILE, symbol: guard.symbol });
      }
    }
    const operation = method === 'get' ? 'select' : method === 'post' ? 'insert' : method === 'delete' ? 'delete' : 'update';
    const sinkKind = operation === 'select' ? 'read' : operation === 'delete' ? 'delete' : 'write';
    const tainted = path.includes(':id') && operation !== 'insert';
    let access: string;
    if (operation === 'select') access = tainted ? `.select('*').eq('id', req.params.id);` : `.select('*');`;
    else if (operation === 'insert') access = `.insert(req.body);`;
    else if (operation === 'delete') access = tainted ? `.delete().eq('id', req.params.id);` : `.delete();`;
    else access = tainted ? `.update(req.body).eq('id', req.params.id);` : `.update(req.body);`;
    lines.push(`  const result = await db.from('${resource}')${access}`);
    sinks.push({
      id: sinkId(EXPRESS_APP_FILE, lines.length),
      routeId: id,
      table: resource,
      operation,
      sinkKind,
      taintedIdentifier: tainted,
      file: EXPRESS_APP_FILE,
      line: lines.length,
    });
    lines.push('  res.json(result);');
    lines.push('});');
    lines.push('');
    routes.push({ id, method: method.toUpperCase(), path, file: EXPRESS_APP_FILE, line, guardSymbol: guard?.symbol ?? null });
  }
  lines.push('module.exports = app;');
  lines.push('');
  routes.sort((a, b) => compareCodeUnits(a.id, b.id));
  guards.sort((a, b) => compareCodeUnits(a.id, b.id));
  sinks.sort((a, b) => compareCodeUnits(a.id, b.id));
  const files = new Map<string, string>([
    ['package.json', `${JSON.stringify({ name: `express-app-${String(seed)}`, private: true, dependencies: { express: '^5.0.0' } }, null, 2)}\n`],
    [EXPRESS_APP_FILE, `${lines.join('\n')}\n`],
    [POLICY_FILE, `${migration}\n`],
    ['README.md', `# Express app ${String(seed)}\n`],
  ]);
  return {
    files,
    manifest: { version: EXPRESS_APP_VERSION, seed, routes, guards, dataPolicies, tables: TABLES, sinks },
  };
}

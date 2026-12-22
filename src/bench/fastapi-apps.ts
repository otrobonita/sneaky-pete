// Seeded FastAPI apps for the FastAPI stack adapter (specification, section 4.3).

import { Prng } from '../core/prng.js';
import { compareCodeUnits } from '../core/text.js';
import { entryId, guardId, sinkId } from '../graph/ids.js';
import { DATA_POLICIES, MIGRATION, TABLES, type ExpressDataPolicy, type ExpressTable } from './express-apps.js';

export const FASTAPI_APP_VERSION = 'sneaky-pete.fastapi-app.v1';
export const FASTAPI_SEEDS = { from: 1, to: 20 } as const;
export const FASTAPI_APP_FILE = 'main.py';

export interface FastApiRoute {
  id: string;
  method: string;
  path: string;
  file: string;
  line: number;
  guardSymbol: string | null;
}

export interface FastApiGuard {
  id: string;
  kind: 'authn' | 'ownership' | 'tenant';
  placement: 'handler';
  file: string;
  symbol: string;
}

export interface FastApiSink {
  id: string;
  routeId: string;
  table: string;
  operation: 'select' | 'insert' | 'update' | 'delete';
  sinkKind: 'read' | 'write' | 'delete';
  taintedIdentifier: boolean;
  file: string;
  line: number;
}

export interface FastApiAppManifest {
  version: typeof FASTAPI_APP_VERSION;
  seed: number;
  routes: FastApiRoute[];
  guards: FastApiGuard[];
  sinks: FastApiSink[];
  dataPolicies: ExpressDataPolicy[];
  tables: ExpressTable[];
}

export interface FastApiApp {
  files: Map<string, string>;
  manifest: FastApiAppManifest;
}

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;
const RESOURCES = ['items', 'orders', 'notes', 'tasks', 'projects', 'sessions', 'accounts', 'roles'] as const;
const GUARDS = [
  { symbol: 'requireUser', kind: 'authn' as const },
  { symbol: 'requireOwner', kind: 'ownership' as const },
  { symbol: 'requireTenant', kind: 'tenant' as const },
] as const;

export interface FastApiAppOptions {
  requireAuth?: boolean;
  requireOwnership?: boolean;
  tenantPolicy?: boolean;
  edgeGuard?: boolean;
  noHandlerGuards?: boolean;
  requireAuthAll?: boolean;
}

export function generateFastApiApp(seed: number, options: FastApiAppOptions = {}): FastApiApp {
  const prng = new Prng(`sneaky-pete.fastapi-app.v1:${String(seed)}`);
  const edge = options.edgeGuard === true ? 'app = FastAPI(dependencies=[Depends(requireUser)])' : 'app = FastAPI()';
  const lines = ['from fastapi import FastAPI, Depends', edge, ''];
  const tenantPolicy = options.tenantPolicy !== false;
  const migration = tenantPolicy ? MIGRATION : MIGRATION.replace(/\ncreate policy items_tenant_all[\s\S]*?;\n/, '\n');
  const dataPolicies = tenantPolicy ? DATA_POLICIES : DATA_POLICIES.filter((policy) => policy.name !== 'items_tenant_all');
  const routeCount = 2 + prng.int(3);
  const routes: FastApiRoute[] = [];
  const guards: FastApiGuard[] = [];
  const sinks: FastApiSink[] = [];
  const seenGuards = new Set<string>();
  const used = new Set<string>();
  for (let index = 0; index < routeCount; index += 1) {
    let method = prng.pick(METHODS);
    let resource = prng.pick(RESOURCES);
    let path = `/api/${resource}`;
    if (prng.int(2) === 0) {
      resource = prng.pick(RESOURCES);
      path = `/api/${resource}/{id}`;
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
    lines.push(`@app.${method}("${path}")`);
    let guard = prng.int(2) === 0 ? prng.pick(GUARDS) : null;
    if (options.noHandlerGuards === true) guard = null;
    if (options.requireAuth === true && method !== 'get' && guard?.symbol !== 'requireUser') guard = GUARDS[0];
    if (options.requireAuthAll === true && guard?.symbol !== 'requireUser') guard = GUARDS[0];
    if (options.requireOwnership === true && path.includes('{id}') && guard?.symbol !== 'requireOwner') guard = GUARDS[1];
    if (guard === null) {
      lines.push(`async def handler_${String(index)}(request: Request):`);
    } else {
      lines.push(`async def handler_${String(index)}(request: Request, user = Depends(${guard.symbol})):`);
      const guardNodeId = guardId(FASTAPI_APP_FILE, guard.symbol);
      if (!seenGuards.has(guardNodeId)) {
        seenGuards.add(guardNodeId);
        guards.push({ id: guardNodeId, kind: guard.kind, placement: 'handler', file: FASTAPI_APP_FILE, symbol: guard.symbol });
      }
    }
    const operation = method === 'get' ? 'select' : method === 'post' ? 'insert' : method === 'delete' ? 'delete' : 'update';
    const sinkKind = operation === 'select' ? 'read' : operation === 'delete' ? 'delete' : 'write';
    const tainted = path.includes('{id}') && operation !== 'insert';
    let access: string;
    if (operation === 'select') access = tainted ? '.select("*").eq("id", id)' : '.select("*")';
    else if (operation === 'insert') access = '.insert(payload)';
    else if (operation === 'delete') access = tainted ? '.delete().eq("id", id)' : '.delete()';
    else access = tainted ? '.update(payload).eq("id", id)' : '.update(payload)';
    lines.push(`    row = await db.table("${resource}")${access}`);
    sinks.push({
      id: sinkId(FASTAPI_APP_FILE, lines.length),
      routeId: id,
      table: resource,
      operation,
      sinkKind,
      taintedIdentifier: tainted,
      file: FASTAPI_APP_FILE,
      line: lines.length,
    });
    lines.push('    return row');
    lines.push('');
    routes.push({ id, method: method.toUpperCase(), path, file: FASTAPI_APP_FILE, line, guardSymbol: guard?.symbol ?? null });
  }
  routes.sort((a, b) => compareCodeUnits(a.id, b.id));
  guards.sort((a, b) => compareCodeUnits(a.id, b.id));
  sinks.sort((a, b) => compareCodeUnits(a.id, b.id));
  const files = new Map<string, string>([
    ['requirements.txt', 'fastapi==0.115.0\n'],
    [FASTAPI_APP_FILE, `${lines.join('\n')}\n`],
    ['db/migrations/0001_init.sql', `${migration}\n`],
    ['README.md', `# FastAPI app ${String(seed)}\n`],
  ]);
  return { files, manifest: { version: FASTAPI_APP_VERSION, seed, routes, guards, sinks, dataPolicies, tables: TABLES } };
}

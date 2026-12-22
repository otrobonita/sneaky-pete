// Seeded Rails apps for the Rails (the older Ruby stack) adapter.

import { Prng } from '../core/prng.js';
import { compareCodeUnits } from '../core/text.js';
import { entryId, guardId, sinkId } from '../graph/ids.js';
import { DATA_POLICIES, MIGRATION, TABLES, type ExpressDataPolicy, type ExpressTable } from './express-apps.js';

export const RAILS_APP_VERSION = 'sneaky-pete.rails-app.v1';
export const RAILS_SEEDS = { from: 1, to: 20 } as const;
export const RAILS_CONTROLLER_FILE = 'app/controllers/api_controller.rb';
export const RAILS_ROUTES_FILE = 'config/routes.rb';

export interface RailsRoute {
  id: string;
  method: string;
  path: string;
  file: string;
  line: number;
  guardSymbol: string | null;
}

export interface RailsGuard {
  id: string;
  kind: 'authn' | 'ownership' | 'tenant';
  placement: 'handler';
  file: string;
  symbol: string;
}

export interface RailsSink {
  id: string;
  routeId: string;
  table: string;
  operation: 'select' | 'insert' | 'update' | 'delete';
  sinkKind: 'read' | 'write' | 'delete';
  taintedIdentifier: boolean;
  file: string;
  line: number;
}

export interface RailsAppManifest {
  version: typeof RAILS_APP_VERSION;
  seed: number;
  routes: RailsRoute[];
  guards: RailsGuard[];
  sinks: RailsSink[];
  dataPolicies: ExpressDataPolicy[];
  tables: ExpressTable[];
}

export interface RailsApp {
  files: Map<string, string>;
  manifest: RailsAppManifest;
}

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;
const RESOURCES = ['items', 'orders', 'notes', 'tasks', 'projects', 'sessions', 'accounts', 'roles'] as const;
const GUARDS = [
  { symbol: 'requireUser', kind: 'authn' as const },
  { symbol: 'requireOwner', kind: 'ownership' as const },
  { symbol: 'requireTenant', kind: 'tenant' as const },
] as const;

export interface RailsAppOptions {
  requireAuth?: boolean;
  requireOwnership?: boolean;
  tenantPolicy?: boolean;
  edgeGuard?: boolean;
  noHandlerGuards?: boolean;
  requireAuthAll?: boolean;
}

export function generateRailsApp(seed: number, options: RailsAppOptions = {}): RailsApp {
  const prng = new Prng(`sneaky-pete.rails-app.v1:${String(seed)}`);
  const tenantPolicy = options.tenantPolicy !== false;
  const migration = tenantPolicy ? MIGRATION : MIGRATION.replace(/\ncreate policy items_tenant_all[\s\S]*?;\n/, '\n');
  const dataPolicies = tenantPolicy ? DATA_POLICIES : DATA_POLICIES.filter((policy) => policy.name !== 'items_tenant_all');
  const routeLines: string[] = ['Rails.application.routes.draw do'];
  const controllerLines: string[] = ['class ApiController < ApplicationController'];
  const routeCount = 2 + prng.int(3);
  const routes: RailsRoute[] = [];
  const guards: RailsGuard[] = [];
  const sinks: RailsSink[] = [];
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
    const action = `handler_${String(index)}`;
    let guard = prng.int(2) === 0 ? prng.pick(GUARDS) : null;
    if (options.noHandlerGuards === true) guard = null;
    if (options.requireAuth === true && method !== 'get' && guard?.symbol !== 'requireUser') guard = GUARDS[0];
    if (options.requireAuthAll === true && guard?.symbol !== 'requireUser') guard = GUARDS[0];
    if (options.requireOwnership === true && path.includes(':id') && guard?.symbol !== 'requireOwner') guard = GUARDS[1];
    if (guard !== null) {
      controllerLines.push(`  before_action :${guard.symbol}, only: [:${action}]`);
      const guardNodeId = guardId(RAILS_CONTROLLER_FILE, guard.symbol);
      if (!seenGuards.has(guardNodeId)) {
        seenGuards.add(guardNodeId);
        guards.push({ id: guardNodeId, kind: guard.kind, placement: 'handler', file: RAILS_CONTROLLER_FILE, symbol: guard.symbol });
      }
    }
    routeLines.push(`  ${method} "${path}", to: "api#${action}"`);
    routes.push({
      id,
      method: method.toUpperCase(),
      path,
      file: RAILS_ROUTES_FILE,
      line: routeLines.length,
      guardSymbol: guard?.symbol ?? null,
    });
    controllerLines.push(`  def ${action}`);
    const operation = method === 'get' ? 'select' : method === 'post' ? 'insert' : method === 'delete' ? 'delete' : 'update';
    const sinkKind = operation === 'select' ? 'read' : operation === 'delete' ? 'delete' : 'write';
    const tainted = path.includes(':id') && operation !== 'insert';
    let access: string;
    if (operation === 'select') access = tainted ? '.select("*").eq("id", id)' : '.select("*")';
    else if (operation === 'insert') access = '.insert(payload)';
    else if (operation === 'delete') access = tainted ? '.delete().eq("id", id)' : '.delete()';
    else access = tainted ? '.update(payload).eq("id", id)' : '.update(payload)';
    controllerLines.push(`    row = db.table("${resource}")${access}`);
    sinks.push({
      id: sinkId(RAILS_CONTROLLER_FILE, controllerLines.length),
      routeId: id,
      table: resource,
      operation,
      sinkKind,
      taintedIdentifier: tainted,
      file: RAILS_CONTROLLER_FILE,
      line: controllerLines.length,
    });
    controllerLines.push('    render json: row');
    controllerLines.push('  end');
    controllerLines.push('');
  }
  routeLines.push('end');
  routeLines.push('');
  controllerLines.push('end');
  controllerLines.push('');
  routes.sort((a, b) => compareCodeUnits(a.id, b.id));
  guards.sort((a, b) => compareCodeUnits(a.id, b.id));
  sinks.sort((a, b) => compareCodeUnits(a.id, b.id));
  const files = new Map<string, string>([
    ['Gemfile', 'source "https://rubygems.org"\ngem "rails", "~> 7.0"\n'],
    [RAILS_ROUTES_FILE, `${routeLines.join('\n')}\n`],
    [RAILS_CONTROLLER_FILE, `${controllerLines.join('\n')}\n`],
    ['db/migrations/0001_init.sql', `${migration}\n`],
    ['README.md', `# Rails app ${String(seed)}\n`],
  ]);
  if (options.edgeGuard === true) {
    files.set(
      'config/initializers/middleware.rb',
      'Rails.application.config.middleware.use RequireUserMiddleware\n',
    );
  }
  return {
    files,
    manifest: { version: RAILS_APP_VERSION, seed, routes, guards, sinks, dataPolicies, tables: TABLES },
  };
}

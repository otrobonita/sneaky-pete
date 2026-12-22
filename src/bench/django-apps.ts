// Seeded Django (Django REST Framework api_view) apps for the Django stack adapter.

import { Prng } from '../core/prng.js';
import { compareCodeUnits } from '../core/text.js';
import { entryId, guardId, sinkId } from '../graph/ids.js';
import { DATA_POLICIES, MIGRATION, TABLES, type ExpressDataPolicy, type ExpressTable } from './express-apps.js';

export const DJANGO_APP_VERSION = 'sneaky-pete.django-app.v1';
export const DJANGO_SEEDS = { from: 1, to: 20 } as const;
export const DJANGO_VIEWS_FILE = 'api/views.py';
export const DJANGO_URLS_FILE = 'api/urls.py';

export interface DjangoRoute {
  id: string;
  method: string;
  path: string;
  file: string;
  line: number;
  guardSymbol: string | null;
}

export interface DjangoGuard {
  id: string;
  kind: 'authn' | 'ownership' | 'tenant';
  placement: 'handler';
  file: string;
  symbol: string;
}

export interface DjangoSink {
  id: string;
  routeId: string;
  table: string;
  operation: 'select' | 'insert' | 'update' | 'delete';
  sinkKind: 'read' | 'write' | 'delete';
  taintedIdentifier: boolean;
  file: string;
  line: number;
}

export interface DjangoAppManifest {
  version: typeof DJANGO_APP_VERSION;
  seed: number;
  routes: DjangoRoute[];
  guards: DjangoGuard[];
  sinks: DjangoSink[];
  dataPolicies: ExpressDataPolicy[];
  tables: ExpressTable[];
}

export interface DjangoApp {
  files: Map<string, string>;
  manifest: DjangoAppManifest;
}

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;
const RESOURCES = ['items', 'orders', 'notes', 'tasks', 'projects', 'sessions', 'accounts', 'roles'] as const;
const GUARDS = [
  { symbol: 'requireUser', kind: 'authn' as const },
  { symbol: 'requireOwner', kind: 'ownership' as const },
  { symbol: 'requireTenant', kind: 'tenant' as const },
] as const;

export interface DjangoAppOptions {
  requireAuth?: boolean;
  requireOwnership?: boolean;
  tenantPolicy?: boolean;
  edgeGuard?: boolean;
  noHandlerGuards?: boolean;
  requireAuthAll?: boolean;
}

export function generateDjangoApp(seed: number, options: DjangoAppOptions = {}): DjangoApp {
  const prng = new Prng(`sneaky-pete.django-app.v1:${String(seed)}`);
  const tenantPolicy = options.tenantPolicy !== false;
  const migration = tenantPolicy ? MIGRATION : MIGRATION.replace(/\ncreate policy items_tenant_all[\s\S]*?;\n/, '\n');
  const dataPolicies = tenantPolicy ? DATA_POLICIES : DATA_POLICIES.filter((policy) => policy.name !== 'items_tenant_all');
  const views: string[] = [
    'from rest_framework.decorators import api_view',
    'from .guards import requireUser, requireOwner, requireTenant',
    '',
    '',
  ];
  const urlLines: string[] = ['from django.urls import path', 'from . import views', '', 'urlpatterns = ['];
  const routeCount = 2 + prng.int(3);
  const routes: DjangoRoute[] = [];
  const guards: DjangoGuard[] = [];
  const sinks: DjangoSink[] = [];
  const seenGuards = new Set<string>();
  const used = new Set<string>();
  for (let index = 0; index < routeCount; index += 1) {
    let method = prng.pick(METHODS);
    let resource = prng.pick(RESOURCES);
    let path = `/api/${resource}/`;
    if (prng.int(2) === 0) {
      resource = prng.pick(RESOURCES);
      path = `/api/${resource}/<int:id>/`;
    }
    let id = entryId(method.toUpperCase(), path);
    while (used.has(id)) {
      method = prng.pick(METHODS);
      resource = prng.pick(RESOURCES);
      path = `/api/${resource}/`;
      id = entryId(method.toUpperCase(), path);
    }
    used.add(id);
    views.push(`@api_view(["${method.toUpperCase()}"])`);
    let guard = prng.int(2) === 0 ? prng.pick(GUARDS) : null;
    if (options.noHandlerGuards === true) guard = null;
    if (options.requireAuth === true && method !== 'get' && guard?.symbol !== 'requireUser') guard = GUARDS[0];
    if (options.requireAuthAll === true && guard?.symbol !== 'requireUser') guard = GUARDS[0];
    if (options.requireOwnership === true && path.includes('<int:id>') && guard?.symbol !== 'requireOwner') {
      guard = GUARDS[1];
    }
    if (guard !== null) {
      views.push(`@${guard.symbol}`);
      const guardNodeId = guardId(DJANGO_VIEWS_FILE, guard.symbol);
      if (!seenGuards.has(guardNodeId)) {
        seenGuards.add(guardNodeId);
        guards.push({ id: guardNodeId, kind: guard.kind, placement: 'handler', file: DJANGO_VIEWS_FILE, symbol: guard.symbol });
      }
    }
    views.push(`def handler_${String(index)}(request):`);
    const operation = method === 'get' ? 'select' : method === 'post' ? 'insert' : method === 'delete' ? 'delete' : 'update';
    const sinkKind = operation === 'select' ? 'read' : operation === 'delete' ? 'delete' : 'write';
    const tainted = path.includes('<int:id>') && operation !== 'insert';
    let access: string;
    if (operation === 'select') access = tainted ? '.select("*").eq("id", id)' : '.select("*")';
    else if (operation === 'insert') access = '.insert(payload)';
    else if (operation === 'delete') access = tainted ? '.delete().eq("id", id)' : '.delete()';
    else access = tainted ? '.update(payload).eq("id", id)' : '.update(payload)';
    views.push(`    row = db.table("${resource}")${access}`);
    sinks.push({
      id: sinkId(DJANGO_VIEWS_FILE, views.length),
      routeId: id,
      table: resource,
      operation,
      sinkKind,
      taintedIdentifier: tainted,
      file: DJANGO_VIEWS_FILE,
      line: views.length,
    });
    views.push('    return JsonResponse(row)');
    views.push('');
    urlLines.push(`    path("${path}", views.handler_${String(index)}),`);
    routes.push({
      id,
      method: method.toUpperCase(),
      path,
      file: DJANGO_URLS_FILE,
      line: urlLines.length,
      guardSymbol: guard?.symbol ?? null,
    });
  }
  urlLines.push(']', '');
  views.push('', '');
  routes.sort((a, b) => compareCodeUnits(a.id, b.id));
  guards.sort((a, b) => compareCodeUnits(a.id, b.id));
  sinks.sort((a, b) => compareCodeUnits(a.id, b.id));
  const files = new Map<string, string>([
    ['requirements.txt', 'django==5.0\ndjangorestframework==3.15.0\n'],
    [DJANGO_URLS_FILE, `${urlLines.join('\n')}\n`],
    [DJANGO_VIEWS_FILE, `${views.join('\n')}\n`],
    ['db/migrations/0001_init.sql', `${migration}\n`],
    ['README.md', `# Django app ${String(seed)}\n`],
  ]);
  if (options.edgeGuard === true) {
    files.set(
      'settings.py',
      'MIDDLEWARE = ["api.middleware.RequireUserMiddleware"]\n',
    );
  }
  return {
    files,
    manifest: {
      version: DJANGO_APP_VERSION,
      seed,
      routes,
      guards,
      sinks,
      dataPolicies,
      tables: TABLES,
    },
  };
}

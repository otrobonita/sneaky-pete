// The graph-app generator of section 8.2 of the specification: 200 seeded Next.js + Supabase
// apps for the first stack adapter. Every app carries a manifest that names every route, guard
// and data policy the generator planted. The same seed always gives the same bytes, and no
// code is executed and no request is sent.

import type { GuardKind } from '../core/types.js';
import { Prng } from '../core/prng.js';
import { compareCodeUnits } from '../core/text.js';

/** Where a guard sits (section 4.1). */
export type GraphGuardPlacement = 'edge' | 'handler' | 'data';

export const GRAPH_APP_VERSION = 'sneaky-pete.graph-app.v1';
export const GRAPH_SEEDS = { from: 1, to: 200 } as const;

export type GraphRouteMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** One route the app serves: a method and its route pattern, as an entry node names them. */
export interface GraphAppRoute {
  id: string; // 'entry:GET /api/orders/[id]'
  method: GraphRouteMethod;
  path: string; // '/api/orders/[id]'
  file: string; // 'src/app/api/orders/[id]/route.ts'
}

/** One guard the generator wired into a handler, the edge or a validation schema. */
export interface GraphAppGuard {
  id: string; // 'guard:src/lib/auth.ts#requireUser'
  kind: GuardKind;
  placement: GraphGuardPlacement;
  file: string;
  symbol: string;
}

/** One row-level security policy, read from a SQL migration. */
export interface GraphAppDataPolicy {
  id: string; // 'guard:supabase/migrations/0001_init.sql#orders_select_own'
  file: string;
  table: string; // 'public.orders'
  name: string;
  command: 'select' | 'insert' | 'update' | 'delete' | 'all';
  roles: string[];
  using: string | null;
  withCheck: string | null;
  /** The guard kinds the policy enforces (section 4.1). */
  enforces: GuardKind[];
}

/** One table the migration creates. */
export interface GraphAppTable {
  name: string; // 'public.orders'
  rowLevelSecurity: boolean;
  hasTenantColumn: boolean;
  hasUserColumn: boolean;
}

/** The seeded odd-one-out route of a sibling group, for the sibling-surprise bar. */
export interface GraphAppSiblingSeed {
  parent: string; // '/api/orders'
  asset: string; // 'asset:table:public.orders'
  route: string; // entry id of the route that lacks the guard
  guardKind: GuardKind;
}

export interface GraphAppManifest {
  version: typeof GRAPH_APP_VERSION;
  seed: number;
  routes: GraphAppRoute[];
  guards: GraphAppGuard[];
  dataPolicies: GraphAppDataPolicy[];
  tables: GraphAppTable[];
  siblingSeed: GraphAppSiblingSeed;
}

export interface GraphApp {
  manifest: GraphAppManifest;
  files: Map<string, string>;
}

const RESOURCES = [
  'orders', 'invoices', 'tickets', 'bookings', 'projects', 'notes',
  'events', 'recipes', 'shipments', 'reports', 'lessons', 'files',
];

const API_PREFIXES = ['api', 'api/v1', 'api/v2'];
const ROOTS = ['', 'src/'] as const;
const SIBLINGS = ['stats', 'export', 'import', 'search', 'summary', 'archive', 'history'] as const;

const OWN_EXPRESSION = '((select auth.uid()) = user_id)';
const TENANT_EXPRESSION = "(tenant_id = (select auth.jwt() -> 'app_metadata' ->> 'tenant_id')::uuid)";

interface PolicyPlan {
  suffix: string;
  command: GraphAppDataPolicy['command'];
  using: string | null;
  withCheck: string | null;
  enforces: GuardKind[];
}

const POLICY_PLANS: readonly PolicyPlan[] = [
  { suffix: 'select_own', command: 'select', using: OWN_EXPRESSION, withCheck: null, enforces: ['ownership'] },
  { suffix: 'insert_own', command: 'insert', using: null, withCheck: OWN_EXPRESSION, enforces: ['ownership'] },
  { suffix: 'update_own', command: 'update', using: OWN_EXPRESSION, withCheck: OWN_EXPRESSION, enforces: ['ownership'] },
  { suffix: 'delete_own', command: 'delete', using: OWN_EXPRESSION, withCheck: null, enforces: ['ownership'] },
  { suffix: 'select_tenant', command: 'select', using: TENANT_EXPRESSION, withCheck: null, enforces: ['tenant'] },
];

interface Plan {
  seed: number;
  resource: string;
  one: string;
  root: '' | 'src/';
  apiPrefix: string;
  base: string;
  oddSibling: number;
  hasMiddleware: boolean;
  extraRole: boolean;
  policies: PolicyPlan[];
  /** The fixed sibling of seed 1: the odd route carries the rate-limit guard as well. */
  fixedSibling?: boolean;
}

function makePlan(seed: number): Plan {
  if (!Number.isInteger(seed) || seed < GRAPH_SEEDS.from || seed > GRAPH_SEEDS.to) {
    throw new RangeError(`A graph seed is a whole number from ${String(GRAPH_SEEDS.from)} to ${String(GRAPH_SEEDS.to)}.`);
  }
  const prng = new Prng(`sneaky-pete.graph-app.v1:${String(seed)}`);
  const resource = RESOURCES[(seed - 1) % RESOURCES.length] ?? 'orders';
  const apiPrefix = prng.pick(API_PREFIXES);
  const root = prng.pick(ROOTS);
  const oddSibling = prng.int(SIBLINGS.length);
  const hasMiddleware = prng.int(2) === 0;
  const extraRole = prng.int(2) === 0;
  const policies: PolicyPlan[] = [POLICY_PLANS[0]!, POLICY_PLANS[1]!];
  if (prng.int(2) === 0) policies.push(POLICY_PLANS[2]!);
  if (prng.int(2) === 0) policies.push(POLICY_PLANS[3]!);
  if (prng.int(2) === 0) policies.push(POLICY_PLANS[4]!);
  return {
    seed,
    resource,
    one: resource.slice(0, -1),
    root,
    apiPrefix,
    base: `/${apiPrefix}/${resource}`,
    oddSibling,
    hasMiddleware,
    extraRole,
    policies,
  };
}

function walkJoin(lines: string[]): string {
  return `${lines.join('\n')}\n`;
}

function byId(a: { id: string }, b: { id: string }): number {
  return compareCodeUnits(a.id, b.id);
}

function middlewareSource(p: Plan): string {
  return walkJoin([
    "import { NextResponse, type NextRequest } from 'next/server';",
    '',
    'export function middleware(request: NextRequest) {',
    "  if (request.headers.get('authorization') === null) {",
    "    return new NextResponse('Unauthorized', { status: 401 });",
    '  }',
    '  return NextResponse.next();',
    '}',
    '',
    'export const config = {',
    `  matcher: ['${p.base}/:path*'],`,
    '};',
  ]);
}

function authSource(p: Plan): string {
  const lines = [
    'export interface AuthUser {',
    '  id: string;',
    '  tenantId: string;',
    '  role: string;',
    '}',
    '',
    'export async function requireUser(): Promise<AuthUser> {',
    "  throw new Error('No session in this fixture.');",
    '}',
    '',
    'export async function assertOwner(table: string, id: string, userId: string): Promise<void> {',
    '  void table;',
    '  void id;',
    '  void userId;',
    '}',
    '',
    'export function requireTenant(user: AuthUser): string {',
    '  return user.tenantId;',
    '}',
  ];
  if (p.extraRole) {
    lines.push(
      '',
      'export function requireRole(user: AuthUser, role: string): void {',
      "  if (user.role !== role) throw new Error('Forbidden');",
      '}',
    );
  }
  return walkJoin(lines);
}

function supabaseSource(): string {
  return walkJoin([
    "import { createClient } from '@supabase/supabase-js';",
    '',
    'export function createServerClient() {',
    "  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', process.env.SUPABASE_ANON_KEY ?? '');",
    '}',
    '',
    'export function createAdminClient() {',
    "  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', process.env.SUPABASE_SERVICE_ROLE_KEY ?? '');",
    '}',
  ]);
}

function validationSource(p: Plan): string {
  return walkJoin([
    "import { z } from 'zod';",
    '',
    `export const ${p.one}Schema = z.object({`,
    '  title: z.string().min(1).max(200),',
    '  amount: z.number().int().nonnegative(),',
    '});',
  ]);
}

function rateLimitSource(): string {
  return walkJoin([
    'const counts = new Map<string, number>();',
    '',
    'export function checkRateLimit(key: string): void {',
    '  counts.set(key, (counts.get(key) ?? 0) + 1);',
    '}',
  ]);
}

interface BuiltRoute {
  route: GraphAppRoute;
  source: string;
}

function collectionRoutes(p: Plan): BuiltRoute[] {
  const source = walkJoin([
    "import { NextResponse } from 'next/server';",
    "import { createServerClient } from '@/lib/supabase';",
    "import { requireTenant, requireUser } from '@/lib/auth';",
    `import { ${p.one}Schema } from '@/lib/validation';`,
    "import { checkRateLimit } from '@/lib/rate-limit';",
    '',
    'export async function GET() {',
    '  const user = await requireUser();',
    '  const tenant = requireTenant(user);',
    '  const supabase = createServerClient();',
    `  const { data } = await supabase.from('${p.resource}').select('*').eq('tenant_id', tenant);`,
    '  return NextResponse.json({ data });',
    '}',
    '',
    'export async function POST(request: Request) {',
    '  const user = await requireUser();',
    `  const body = ${p.one}Schema.parse(await request.json());`,
    '  checkRateLimit(user.id);',
    '  const supabase = createServerClient();',
    `  const { data } = await supabase.from('${p.resource}').insert(body).select();`,
    '  return NextResponse.json({ data }, { status: 201 });',
    '}',
  ]);
  const file = `${p.root}app${p.base}/route.ts`;
  return [
    { route: { id: `entry:GET ${p.base}`, method: 'GET', path: p.base, file }, source },
    { route: { id: `entry:POST ${p.base}`, method: 'POST', path: p.base, file }, source },
  ];
}

function itemRoutes(p: Plan): BuiltRoute[] {
  const source = walkJoin([
    "import { NextResponse } from 'next/server';",
    "import { createServerClient } from '@/lib/supabase';",
    "import { assertOwner, requireUser } from '@/lib/auth';",
    `import { ${p.one}Schema } from '@/lib/validation';`,
    "import { checkRateLimit } from '@/lib/rate-limit';",
    '',
    'export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {',
    '  const user = await requireUser();',
    '  const { id } = await context.params;',
    '  checkRateLimit(user.id);',
    `  await assertOwner('${p.resource}', id, user.id);`,
    '  const supabase = createServerClient();',
    `  const { data } = await supabase.from('${p.resource}').select('*').eq('id', id).single();`,
    '  return NextResponse.json({ data });',
    '}',
    '',
    'export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {',
    '  const user = await requireUser();',
    '  const { id } = await context.params;',
    `  const body = ${p.one}Schema.parse(await request.json());`,
    '  checkRateLimit(user.id);',
    `  await assertOwner('${p.resource}', id, user.id);`,
    '  const supabase = createServerClient();',
    `  const { data } = await supabase.from('${p.resource}').update(body).eq('id', id);`,
    '  return NextResponse.json({ data });',
    '}',
    '',
    'export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {',
    '  const user = await requireUser();',
    '  const { id } = await context.params;',
    '  checkRateLimit(user.id);',
    `  await assertOwner('${p.resource}', id, user.id);`,
    '  const supabase = createServerClient();',
    `  const { data } = await supabase.from('${p.resource}').delete().eq('id', id);`,
    '  return NextResponse.json({ data });',
    '}',
  ]);
  const file = `${p.root}app${p.base}/[id]/route.ts`;
  return [
    { route: { id: `entry:GET ${p.base}/[id]`, method: 'GET', path: `${p.base}/[id]`, file }, source },
    { route: { id: `entry:PATCH ${p.base}/[id]`, method: 'PATCH', path: `${p.base}/[id]`, file }, source },
    { route: { id: `entry:DELETE ${p.base}/[id]`, method: 'DELETE', path: `${p.base}/[id]`, file }, source },
  ];
}

function siblingRoutes(p: Plan): BuiltRoute[] {
  const routes: BuiltRoute[] = [];
  SIBLINGS.forEach((sibling, index) => {
    const odd = p.fixedSibling !== true && index === p.oddSibling;
    const role = sibling === 'export' && p.extraRole;
    const imports = [
      "import { NextResponse } from 'next/server';",
      "import { createServerClient } from '@/lib/supabase';",
      role
        ? "import { requireRole, requireTenant, requireUser } from '@/lib/auth';"
        : "import { requireTenant, requireUser } from '@/lib/auth';",
    ];
    if (!odd) imports.push("import { checkRateLimit } from '@/lib/rate-limit';");
    const lines = [
      ...imports,
      '',
      'export async function GET() {',
      '  const user = await requireUser();',
      '  const tenant = requireTenant(user);',
    ];
    if (role) lines.push("  requireRole(user, 'admin');");
    if (!odd) lines.push('  checkRateLimit(user.id);');
    lines.push(
      '  const supabase = createServerClient();',
      `  const { data } = await supabase.from('${p.resource}').select('count');`,
      '  return NextResponse.json({ data });',
      '}',
    );
    const path = `${p.base}/${sibling}`;
    routes.push({
      route: { id: `entry:GET ${path}`, method: 'GET', path, file: `${p.root}app${path}/route.ts` },
      source: walkJoin(lines),
    });
  });
  return routes;
}

function migrationSource(p: Plan): { source: string; policies: GraphAppDataPolicy[] } {
  const file = 'supabase/migrations/0001_init.sql';
  const lines = [
    `create table public.${p.resource} (`,
    '  id uuid primary key default gen_random_uuid(),',
    '  tenant_id uuid not null,',
    '  user_id uuid not null,',
    '  title text not null,',
    '  created_at timestamptz not null default now()',
    ');',
    '',
    `alter table public.${p.resource} enable row level security;`,
  ];
  const policies: GraphAppDataPolicy[] = [];
  for (const plan of p.policies) {
    const name = `${p.resource}_${plan.suffix}`;
    lines.push('', `create policy ${name} on public.${p.resource}`, `  for ${plan.command} to authenticated`);
    if (plan.using !== null) lines.push(`  using ${plan.using}`);
    if (plan.withCheck !== null) lines.push(`  with check ${plan.withCheck}`);
    lines[lines.length - 1] = `${lines[lines.length - 1] ?? ''};`;
    policies.push({
      id: `guard:${file}#${name}`,
      file,
      table: `public.${p.resource}`,
      name,
      command: plan.command,
      roles: ['authenticated'],
      using: plan.using,
      withCheck: plan.withCheck,
      enforces: [...plan.enforces],
    });
  }
  return { source: walkJoin(lines), policies };
}

function packageJson(p: Plan): string {
  return `${JSON.stringify(
    {
      name: `graph-app-${String(p.seed)}-${p.resource}`,
      private: true,
      type: 'module',
      dependencies: {
        next: '15.0.0',
        '@supabase/supabase-js': '2.45.0',
        zod: '3.23.8',
      },
    },
    null,
    2,
  )}\n`;
}

function tsconfigJson(p: Plan): string {
  return `${JSON.stringify(
    {
      compilerOptions: {
        target: 'ES2022',
        module: 'ESNext',
        moduleResolution: 'Bundler',
        strict: true,
        paths: { '@/*': [`./${p.root}*`] },
      },
      include: ['**/*.ts', '**/*.tsx'],
    },
    null,
    2,
  )}\n`;
}

function readmeSource(p: Plan): string {
  return walkJoin([
    `# ${p.resource}`,
    '',
    `A small service that keeps ${p.resource} for one team.`,
    '',
    '## Routes',
    '',
    `- \`GET ${p.base}\` and \`POST ${p.base}\``,
    `- \`GET\`, \`PATCH\` and \`DELETE\` ${p.base}/[id]`,
    '',
    'Every route requires a signed-in user. The database policies live in `supabase/migrations`.',
  ]);
}

/**
 * The app of one graph seed: the files and the manifest that names every route, guard and data
 * policy that was generated. The same seed always gives the same bytes.
 */
export interface GraphAppOptions {
  /** Give the seeded odd-one-out route the rate-limit guard too: the fixed twin. */
  fixSibling?: boolean;
}

export function generateGraphApp(seed: number, options: GraphAppOptions = {}): GraphApp {
  const p = makePlan(seed);
  if (options.fixSibling === true) p.fixedSibling = true;
  const files = new Map<string, string>();
  files.set('package.json', packageJson(p));
  files.set('tsconfig.json', tsconfigJson(p));
  files.set('.gitignore', 'node_modules/\n.next/\n.env\n');
  files.set('README.md', readmeSource(p));
  files.set(`${p.root}lib/auth.ts`, authSource(p));
  files.set(`${p.root}lib/supabase.ts`, supabaseSource());
  files.set(`${p.root}lib/validation.ts`, validationSource(p));
  files.set(`${p.root}lib/rate-limit.ts`, rateLimitSource());
  if (p.hasMiddleware) files.set(`${p.root}middleware.ts`, middlewareSource(p));

  const builtRoutes = [...collectionRoutes(p), ...itemRoutes(p), ...siblingRoutes(p)];
  for (const built of builtRoutes) files.set(built.route.file, built.source);

  const migration = migrationSource(p);
  files.set('supabase/migrations/0001_init.sql', migration.source);

  const routes = builtRoutes.map((built) => built.route).sort(byId);

  const authFile = `${p.root}lib/auth.ts`;
  const guards: GraphAppGuard[] = [
    { id: `guard:${authFile}#requireUser`, kind: 'authn', placement: 'handler', file: authFile, symbol: 'requireUser' },
    { id: `guard:${authFile}#assertOwner`, kind: 'ownership', placement: 'handler', file: authFile, symbol: 'assertOwner' },
    { id: `guard:${authFile}#requireTenant`, kind: 'tenant', placement: 'handler', file: authFile, symbol: 'requireTenant' },
    {
      id: `guard:${p.root}lib/validation.ts#${p.one}Schema`,
      kind: 'validation',
      placement: 'handler',
      file: `${p.root}lib/validation.ts`,
      symbol: `${p.one}Schema`,
    },
    {
      id: `guard:${p.root}lib/rate-limit.ts#checkRateLimit`,
      kind: 'rate-limit',
      placement: 'handler',
      file: `${p.root}lib/rate-limit.ts`,
      symbol: 'checkRateLimit',
    },
  ];
  if (p.extraRole) {
    guards.push({
      id: `guard:${authFile}#requireRole`,
      kind: 'role',
      placement: 'handler',
      file: authFile,
      symbol: 'requireRole',
    });
  }
  if (p.hasMiddleware) {
    guards.push({
      id: `guard:${p.root}middleware.ts#middleware`,
      kind: 'authn',
      placement: 'edge',
      file: `${p.root}middleware.ts`,
      symbol: 'middleware',
    });
  }
  guards.sort(byId);

  const oddPath = `${p.base}/${SIBLINGS[p.oddSibling] ?? 'stats'}`;
  const manifest: GraphAppManifest = {
    version: GRAPH_APP_VERSION,
    seed,
    routes,
    guards,
    dataPolicies: migration.policies.sort(byId),
    tables: [
      {
        name: `public.${p.resource}`,
        rowLevelSecurity: true,
        hasTenantColumn: true,
        hasUserColumn: true,
      },
    ],
    siblingSeed: {
      parent: p.base,
      asset: `asset:table:public.${p.resource}`,
      route: `entry:GET ${oddPath}`,
      guardKind: 'rate-limit',
    },
  };
  return { manifest, files };
}

// Twin pairs for family A (SP-01 to SP-05), the guard rules that read the security property
// graph. Every twin is a small Next.js app-router project with a Supabase migration. The
// vulnerable tree carries one seeded flaw; the fixed tree is the same app without it.

import { Prng } from '../core/prng.js';
import { compareCodeUnits } from '../core/text.js';
import type { CatalogId, GuardKind, TwinManifest } from '../core/types.js';
import type { TwinPair } from './twins.js';

export const FAMILY_A_ENTRIES: readonly CatalogId[] = ['SP-01', 'SP-02', 'SP-03', 'SP-04', 'SP-05'];

export const FAMILY_A_VARIANTS: Readonly<Record<string, readonly string[]>> = {
  'SP-01': ['post', 'patch', 'put', 'delete', 'post-v1', 'patch-v1', 'put-v1', 'delete-v1'],
  'SP-02': ['id', 'id-v1', 'slug', 'slug-v1', 'code', 'code-v1', 'id-v2', 'slug-v2'],
  'SP-03': ['patch', 'delete', 'put', 'patch-v1', 'delete-v1', 'put-v1', 'patch-v2', 'delete-v2'],
  'SP-04': ['reports', 'reports-v1', 'users', 'users-v1', 'billing', 'billing-v1', 'audit', 'audit-v1'],
  'SP-05': [
    'edge-only-post',
    'edge-only-patch',
    'edge-only-put',
    'edge-only-delete',
    'matcher-excludes-a',
    'matcher-excludes-b',
    'matcher-excludes-c',
    'matcher-excludes-d',
  ],
};

const RESOURCES = [
  'orders', 'invoices', 'tickets', 'bookings', 'projects', 'notes',
  'events', 'recipes', 'shipments', 'reports', 'lessons', 'files',
];

const SIBLING_ROUTE_NAMES = ['stats', 'export', 'import', 'search', 'summary'];

type GuardHelper = 'requireUser' | 'assertOwner' | 'requireTenant' | 'requireRole' | 'checkRateLimit';

interface Plan {
  catalogId: CatalogId;
  seed: number;
  variant: string;
  resource: string;
  root: '' | 'src/';
}

function makePlan(catalogId: CatalogId, seed: number): Plan {
  const variants = FAMILY_A_VARIANTS[catalogId];
  if (variants === undefined) throw new RangeError(`No family A twins exist for ${catalogId}.`);
  if (!Number.isInteger(seed) || seed < 1) throw new RangeError('A twin seed is a whole number from 1.');
  const variant = variants[(seed - 1) % variants.length];
  if (variant === undefined) throw new RangeError(`No variant for seed ${String(seed)}.`);
  const prng = new Prng(`sneaky-pete.family-a.v1:${catalogId}:${String(seed)}`);
  return {
    catalogId,
    seed,
    variant,
    resource: prng.pick(RESOURCES),
    root: prng.pick(['', 'src/'] as const),
  };
}

function packageJson(p: Plan): string {
  return `${JSON.stringify(
    {
      name: `family-twin-${String(p.seed)}-${p.resource}`,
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

function tsconfig(p: Plan): string {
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

function authSource(guards: readonly GuardHelper[]): string {
  const lines = ['export interface AuthUser {', '  id: string;', '  tenantId: string;', '  role: string;', '}', ''];
  if (guards.includes('requireUser')) {
    lines.push(
      'export async function requireUser(): Promise<AuthUser> {',
      "  throw new Error('No session in this fixture.');",
      '}',
      '',
    );
  }
  if (guards.includes('assertOwner')) {
    lines.push(
      'export async function assertOwner(table: string, id: string, userId: string): Promise<void> {',
      '  void table;',
      '  void id;',
      '  void userId;',
      '}',
      '',
    );
  }
  if (guards.includes('requireTenant')) {
    lines.push('export function requireTenant(user: AuthUser): string {', '  return user.tenantId;', '}', '');
  }
  if (guards.includes('requireRole')) {
    lines.push(
      'export function requireRole(user: AuthUser, role: string): void {',
      "  if (user.role !== role) throw new Error('Forbidden');",
      '}',
      '',
    );
  }
  if (guards.includes('checkRateLimit')) {
    lines.push('export function checkRateLimit(key: string): void {', '  void key;', '}', '');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

const SUPABASE_SOURCE = [
  "import { createClient } from '@supabase/supabase-js';",
  '',
  'export function createServerClient() {',
  "  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', process.env.SUPABASE_ANON_KEY ?? '');",
  '}',
  '',
].join('\n');

function migration(p: Plan): string {
  return [
    `create table public.${p.resource} (`,
    '  id uuid primary key default gen_random_uuid(),',
    '  user_id uuid not null,',
    '  title text not null',
    ');',
    '',
    `alter table public.${p.resource} enable row level security;`,
    '',
  ].join('\n');
}

function baseFiles(p: Plan, guards: readonly GuardHelper[]): Map<string, string> {
  const files = new Map<string, string>();
  files.set('package.json', packageJson(p));
  files.set('tsconfig.json', tsconfig(p));
  files.set('.gitignore', 'node_modules/\n.next/\n.env\n');
  files.set(`${p.root}lib/auth.ts`, authSource(guards));
  files.set(`${p.root}lib/supabase.ts`, SUPABASE_SOURCE);
  files.set('supabase/migrations/0001_init.sql', migration(p));
  return files;
}

function lineOf(content: string, needle: string): number {
  const at = content.indexOf(needle);
  if (at < 0) throw new Error(`The generated twin has no ${needle}.`);
  let line = 1;
  for (let i = 0; i < at; i += 1) {
    if (content.charAt(i) === '\n') line += 1;
  }
  return line;
}

interface Purpose {
  vulnerable: string;
  fixed: string;
  /** The route file whose handler holds the flaw. */
  file: string;
  /** The entry subject suffix: method and route pattern. */
  detail: string;
  /** The directory of the handler function in the vulnerable source. */
  handlerNeedle: string;
}

/** Zips two maps into a TwinPair and computes the files that differ. */
function pair(p: Plan, purpose: Purpose, vulnerable: Map<string, string>, fixed: Map<string, string>): TwinPair {
  const files = [...vulnerable.keys()]
    .filter((file) => vulnerable.get(file) !== fixed.get(file))
    .sort(compareCodeUnits);
  const line = lineOf(vulnerable.get(purpose.file) ?? '', purpose.handlerNeedle);
  const manifest: TwinManifest = {
    version: 'sneaky-pete.twin.v1',
    catalogId: p.catalogId,
    seed: p.seed,
    variant: p.variant,
    subject: `${purpose.file}#${purpose.vulnerable}:${purpose.detail}`,
    location: { file: purpose.file, startLine: line, endLine: line },
    files,
  };
  return { manifest, vulnerable, fixed };
}

// ---- SP-01: a state-changing route with no authentication ----

function stateChangeSource(method: string, resource: string, guarded: boolean): string {
  const lines = [
    "import { NextResponse } from 'next/server';",
    "import { createServerClient } from '@/lib/supabase';",
  ];
  if (guarded) lines.push("import { requireUser } from '@/lib/auth';");
  lines.push('');
  const body: string[] = [];
  if (guarded) body.push('  await requireUser();');
  if (method === 'POST') {
    body.push(
      '  const body = await request.json();',
      '  const supabase = createServerClient();',
      `  const { data } = await supabase.from('${resource}').insert(body).select();`,
      '  return NextResponse.json({ data }, { status: 201 });',
    );
  } else if (method === 'DELETE') {
    body.push(
      '  const supabase = createServerClient();',
      `  const { data } = await supabase.from('${resource}').delete().eq('id', '1');`,
      '  return NextResponse.json({ data });',
    );
  } else {
    body.push(
      '  const body = await request.json();',
      '  const supabase = createServerClient();',
      `  const { data } = await supabase.from('${resource}').update(body).eq('id', '1');`,
      '  return NextResponse.json({ data });',
    );
  }
  lines.push(`export async function ${method}(request: Request) {`, ...body, '}');
  return `${lines.join('\n')}\n`;
}

function sp01Twin(p: Plan): TwinPair {
  const tokens = p.variant.split('-');
  const method = (tokens[0] ?? 'post').toUpperCase();
  const v1 = p.variant.endsWith('-v1');
  const path = v1 ? `/api/v1/${p.resource}` : `/api/${p.resource}`;
  const file = `${p.root}app${path}/route.ts`;
  const vulnerable = baseFiles(p, []);
  vulnerable.set(file, stateChangeSource(method, p.resource, false));
  const fixed = baseFiles(p, ['requireUser']);
  fixed.set(file, stateChangeSource(method, p.resource, true));
  return pair(
    p,
    {
      vulnerable: 'state-change-without-authn',
      fixed: 'state-change-without-authn',
      file,
      detail: `${method} ${path}`,
      handlerNeedle: `export async function ${method}(`,
    },
    vulnerable,
    fixed,
  );
}

// ---- SP-02 and SP-03: a read, or an update or delete, with no owner check ----

function idRouteSource(
  method: string,
  resource: string,
  column: string,
  guarded: boolean,
): string {
  const lines = [
    "import { NextResponse } from 'next/server';",
    "import { createServerClient } from '@/lib/supabase';",
    `import { ${guarded ? 'assertOwner, requireUser' : 'requireUser'} } from '@/lib/auth';`,
    '',
    `export async function ${method}(request: Request, context: { params: Promise<{ id: string }> }) {`,
    '  const user = await requireUser();',
    '  const { id } = await context.params;',
  ];
  if (guarded) lines.push(`  await assertOwner('${resource}', id, user.id);`);
  if (method === 'GET') {
    lines.push(
      '  const supabase = createServerClient();',
      `  const { data } = await supabase.from('${resource}').select('*').eq('${column}', id).single();`,
      '  return NextResponse.json({ data });',
    );
  } else if (method === 'DELETE') {
    lines.push(
      '  const supabase = createServerClient();',
      `  const { data } = await supabase.from('${resource}').delete().eq('${column}', id);`,
      '  return NextResponse.json({ data });',
    );
  } else {
    lines.push(
      '  const body = await request.json();',
      '  const supabase = createServerClient();',
      `  const { data } = await supabase.from('${resource}').update(body).eq('${column}', id);`,
      '  return NextResponse.json({ data });',
    );
  }
  lines.push('}');
  return `${lines.join('\n')}\n`;
}

function sp02Twin(p: Plan): TwinPair {
  const tokens = p.variant.split('-');
  const column = tokens[0] ?? 'id';
  const v1 = p.variant.endsWith('-v1');
  const v2 = p.variant.endsWith('-v2');
  const prefix = v1 ? 'v1/' : v2 ? 'v2/' : '';
  const path = `/api/${prefix}${p.resource}/[id]`;
  const file = `${p.root}app${path}/route.ts`;
  const vulnerable = baseFiles(p, ['requireUser']);
  vulnerable.set(file, idRouteSource('GET', p.resource, column, false));
  const fixed = baseFiles(p, ['assertOwner', 'requireUser']);
  fixed.set(file, idRouteSource('GET', p.resource, column, true));
  return pair(
    p,
    {
      vulnerable: 'read-without-owner-check',
      fixed: 'read-without-owner-check',
      file,
      detail: `GET ${path}`,
      handlerNeedle: 'export async function GET(',
    },
    vulnerable,
    fixed,
  );
}

function sp03Twin(p: Plan): TwinPair {
  const tokens = p.variant.split('-');
  const method = (tokens[0] ?? 'patch').toUpperCase();
  const v1 = p.variant.endsWith('-v1');
  const v2 = p.variant.endsWith('-v2');
  const prefix = v1 ? 'v1/' : v2 ? 'v2/' : '';
  const path = `/api/${prefix}${p.resource}/[id]`;
  const file = `${p.root}app${path}/route.ts`;
  const vulnerable = baseFiles(p, ['requireUser']);
  vulnerable.set(file, idRouteSource(method, p.resource, 'id', false));
  const fixed = baseFiles(p, ['assertOwner', 'requireUser']);
  fixed.set(file, idRouteSource(method, p.resource, 'id', true));
  return pair(
    p,
    {
      vulnerable: 'update-or-delete-without-owner-check',
      fixed: 'update-or-delete-without-owner-check',
      file,
      detail: `${method} ${path}`,
      handlerNeedle: `export async function ${method}(`,
    },
    vulnerable,
    fixed,
  );
}

// ---- SP-04: a role check that exists only in client code ----

function adminRouteSource(guarded: boolean): string {
  const lines = [
    "import { NextResponse } from 'next/server';",
    "import { createServerClient } from '@/lib/supabase';",
    `import { ${guarded ? 'requireRole, requireUser' : 'requireUser'} } from '@/lib/auth';`,
    '',
    'export async function GET() {',
    '  const user = await requireUser();',
  ];
  if (guarded) lines.push("  requireRole(user, 'admin');");
  lines.push(
    '  const supabase = createServerClient();',
    "  const { data } = await supabase.from('orders').select('*');",
    '  return NextResponse.json({ data });',
    '}',
  );
  return `${lines.join('\n')}\n`;
}

function adminClientSource(path: string): string {
  return [
    "'use client';",
    '',
    "import { useEffect } from 'react';",
    '',
    'export default function AdminPage() {',
    "  const user = { role: 'admin' };",
    "  if (user.role !== 'admin') {",
    '    return <p>Forbidden</p>;',
    '  }',
    `  const endpoint = '${path}';`,
    '  useEffect(() => {',
    '    void endpoint;',
    '  }, []);',
    '  return <p>Admin</p>;',
    '}',
    '',
  ].join('\n');
}

function sp04Twin(p: Plan): TwinPair {
  const v1 = p.variant.endsWith('-v1');
  const segment = p.variant.replace(/-v1$/, '');
  const path = v1 ? `/api/v1/admin/${segment}` : `/api/admin/${segment}`;
  const file = `${p.root}app${path}/route.ts`;
  const page = `${p.root}app/admin/page.tsx`;
  const vulnerable = baseFiles(p, ['requireUser']);
  vulnerable.set(file, adminRouteSource(false));
  vulnerable.set(page, adminClientSource(path));
  const fixed = baseFiles(p, ['requireRole', 'requireUser']);
  fixed.set(file, adminRouteSource(true));
  fixed.set(page, adminClientSource(path));
  return pair(
    p,
    {
      vulnerable: 'role-check-only-in-client',
      fixed: 'role-check-only-in-client',
      file,
      detail: `GET ${path}`,
      handlerNeedle: 'export async function GET(',
    },
    vulnerable,
    fixed,
  );
}

// ---- SP-05: a matcher that excludes a sibling, or a guard only at the edge ----

const MIDDLEWARE_BODY = [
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
];

function middlewareSource(matchers: readonly string[]): string {
  return `${[...MIDDLEWARE_BODY, `  matcher: [${matchers.map((matcher) => `'${matcher}'`).join(', ')}],`, '};', ''].join('\n')}`;
}

function edgeOnlySource(method: string, resource: string, guarded: boolean): string {
  const lines = [
    "import { NextResponse } from 'next/server';",
    "import { createServerClient } from '@/lib/supabase';",
  ];
  if (guarded) lines.push("import { requireUser } from '@/lib/auth';");
  lines.push('');
  const body: string[] = [];
  if (guarded) body.push('  await requireUser();');
  if (method === 'POST') {
    body.push(
      '  const body = await request.json();',
      '  const supabase = createServerClient();',
      `  const { data } = await supabase.from('${resource}').insert(body).select();`,
      '  return NextResponse.json({ data }, { status: 201 });',
    );
  } else if (method === 'DELETE') {
    body.push(
      '  const supabase = createServerClient();',
      `  const { data } = await supabase.from('${resource}').delete().eq('id', '1');`,
      '  return NextResponse.json({ data });',
    );
  } else {
    body.push(
      '  const body = await request.json();',
      '  const supabase = createServerClient();',
      `  const { data } = await supabase.from('${resource}').update(body).eq('id', '1');`,
      '  return NextResponse.json({ data });',
    );
  }
  lines.push(`export async function ${method}(request: Request) {`, ...body, '}');
  return `${lines.join('\n')}\n`;
}

function siblingSource(resource: string): string {
  return [
    "import { NextResponse } from 'next/server';",
    "import { createServerClient } from '@/lib/supabase';",
    "import { requireTenant, requireUser } from '@/lib/auth';",
    '',
    'export async function GET() {',
    '  const user = await requireUser();',
    '  const tenant = requireTenant(user);',
    '  const supabase = createServerClient();',
    `  const { data } = await supabase.from('${resource}').select('*').eq('tenant_id', tenant);`,
    '  return NextResponse.json({ data });',
    '}',
    '',
  ].join('\n');
}

function sp05Twin(p: Plan): TwinPair {
  if (p.variant.startsWith('edge-only-')) {
    const method = p.variant.slice('edge-only-'.length).toUpperCase();
    const path = `/api/${p.resource}`;
    const file = `${p.root}app${path}/route.ts`;
    const middleware = `${p.root}middleware.ts`;
    const vulnerable = baseFiles(p, []);
    vulnerable.set(file, edgeOnlySource(method, p.resource, false));
    vulnerable.set(middleware, middlewareSource([`${path}/:path*`]));
    const fixed = baseFiles(p, ['requireUser']);
    fixed.set(file, edgeOnlySource(method, p.resource, true));
    fixed.set(middleware, middlewareSource([`${path}/:path*`]));
    return pair(
      p,
      {
        vulnerable: 'edge-only-guard',
        fixed: 'edge-only-guard',
        file,
        detail: `${method} ${path}`,
        handlerNeedle: `export async function ${method}(`,
      },
      vulnerable,
      fixed,
    );
  }

  // A matcher that covers four of the five siblings and leaves one out.
  const excludedByLetter: Readonly<Record<string, string>> = {
    'matcher-excludes-a': 'summary',
    'matcher-excludes-b': 'stats',
    'matcher-excludes-c': 'export',
    'matcher-excludes-d': 'search',
  };
  const excluded = excludedByLetter[p.variant] ?? 'summary';
  const base = `/api/${p.resource}`;
  const middleware = `${p.root}middleware.ts`;
  const siblingPaths = SIBLING_ROUTE_NAMES.map((name) => `${base}/${name}`);
  const included = siblingPaths.filter((path) => path !== `${base}/${excluded}`);
  const vulnerable = baseFiles(p, ['requireTenant', 'requireUser']);
  const fixed = baseFiles(p, ['requireTenant', 'requireUser']);
  for (const sibling of SIBLING_ROUTE_NAMES) {
    const path = `${base}/${sibling}`;
    const file = `${p.root}app${path}/route.ts`;
    vulnerable.set(file, siblingSource(p.resource));
    fixed.set(file, siblingSource(p.resource));
  }
  vulnerable.set(middleware, middlewareSource(included));
  fixed.set(middleware, middlewareSource(siblingPaths));
  const excludedPath = `${base}/${excluded}`;
  return pair(
    p,
    {
      vulnerable: 'matcher-excludes-sibling',
      fixed: 'matcher-excludes-sibling',
      file: middleware,
      detail: `GET ${excludedPath}`,
      handlerNeedle: 'matcher:',
    },
    vulnerable,
    fixed,
  );
}

/** The twin pair of one family A entry and one seed. */
export function generateFamilyATwin(catalogId: CatalogId, seed: number): TwinPair {
  const p = makePlan(catalogId, seed);
  switch (catalogId) {
    case 'SP-01':
      return sp01Twin(p);
    case 'SP-02':
      return sp02Twin(p);
    case 'SP-03':
      return sp03Twin(p);
    case 'SP-04':
      return sp04Twin(p);
    case 'SP-05':
      return sp05Twin(p);
    default:
      throw new RangeError(`No family A twins exist for ${catalogId}.`);
  }
}

/** Kept for the catalogue of guard kinds the family reads: every kind in its table exists. */
export const FAMILY_A_GUARD_KINDS: readonly GuardKind[] = ['authn', 'ownership', 'role', 'tenant'];

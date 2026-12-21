// Twin pairs for family B (SP-06 to SP-10), the data-layer rules that read the security
// property graph. Each twin is a small Next.js app-router project with a Supabase migration.

import { Prng } from '../core/prng.js';
import { compareCodeUnits } from '../core/text.js';
import type { CatalogId, TwinManifest } from '../core/types.js';
import type { TwinPair } from './twins.js';

export const FAMILY_B_ENTRIES: readonly CatalogId[] = ['SP-06', 'SP-07', 'SP-08', 'SP-09', 'SP-10'];

const RESOURCES = ['orders', 'invoices', 'tickets', 'bookings', 'projects', 'notes', 'events', 'reports'];
const CLIENT_MODULES = ['lib/admin.ts', 'lib/supabase-admin.ts', 'lib/service-role.ts', 'server/admin.ts'];
const ENV_FILES = ['next.config.js', 'next.config.mjs', 'next.config.ts', 'vercel.json'];

export const FAMILY_B_VARIANTS: Readonly<Record<string, readonly string[]>> = {
  'SP-06': RESOURCES,
  'SP-07': [
    'select-true', 'insert-true', 'update-true', 'delete-true',
    'select-no-identity', 'insert-no-identity', 'update-no-identity', 'delete-no-identity',
  ],
  'SP-08': [
    'client-admin', 'client-supabase-admin', 'client-service-role', 'client-server-admin',
    'env-next-js', 'env-next-mjs', 'env-next-ts', 'env-vercel',
  ],
  'SP-09': [
    'bucket-uploads', 'bucket-assets', 'bucket-media', 'bucket-exports',
    'policy-select', 'policy-insert', 'policy-update', 'policy-delete',
  ],
  'SP-10': RESOURCES,
};

interface Plan {
  catalogId: CatalogId;
  seed: number;
  variant: string;
  resource: string;
  root: '' | 'src/';
}

function makePlan(catalogId: CatalogId, seed: number): Plan {
  const variants = FAMILY_B_VARIANTS[catalogId];
  if (variants === undefined) throw new RangeError(`No family B twins exist for ${catalogId}.`);
  if (!Number.isInteger(seed) || seed < 1) throw new RangeError('A twin seed is a whole number from 1.');
  const variant = variants[(seed - 1) % variants.length];
  if (variant === undefined) throw new RangeError(`No variant for seed ${String(seed)}.`);
  const prng = new Prng(`sneaky-pete.family-b.v1:${catalogId}:${String(seed)}`);
  return {
    catalogId,
    seed,
    variant,
    resource:
      catalogId === 'SP-07' || catalogId === 'SP-08' || catalogId === 'SP-09' ? prng.pick(RESOURCES) : variant,
    root: prng.pick(['', 'src/'] as const),
  };
}

function authSource(guards: readonly string[]): string {
  const lines = ['export interface AuthUser {', '  id: string;', '  tenantId: string;', '  role: string;', '}', ''];
  if (guards.includes('requireUser')) {
    lines.push('export async function requireUser(): Promise<AuthUser> {', "  throw new Error('No session in this fixture.');", '}', '');
  }
  if (guards.includes('requireTenant')) {
    lines.push('export function requireTenant(user: AuthUser): string {', '  return user.tenantId;', '}', '');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

function files(p: Plan, guards: readonly string[]): Map<string, string> {
  const out = new Map<string, string>();
  out.set(
    'package.json',
    `${JSON.stringify(
      { name: `family-b-twin-${String(p.seed)}-${p.resource}`, private: true, type: 'module', dependencies: { next: '15.0.0', '@supabase/supabase-js': '2.45.0' } },
      null,
      2,
    )}\n`,
  );
  out.set(
    'tsconfig.json',
    `${JSON.stringify(
      { compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', strict: true, paths: { '@/*': [`./${p.root}*`] } }, include: ['**/*.ts'] },
      null,
      2,
    )}\n`,
  );
  out.set('.gitignore', 'node_modules/\n.next/\n.env\n');
  out.set(`${p.root}lib/auth.ts`, authSource(guards));
  out.set(
    `${p.root}lib/supabase.ts`,
    [
      "import { createClient } from '@supabase/supabase-js';",
      '',
      'export function createServerClient() {',
      "  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', process.env.SUPABASE_ANON_KEY ?? '');",
      '}',
      '',
    ].join('\n'),
  );
  return out;
}

function safeRoute(p: Plan): string {
  return [
    "import { NextResponse } from 'next/server';",
    "import { createServerClient } from '@/lib/supabase';",
    "import { requireUser } from '@/lib/auth';",
    '',
    'export async function GET() {',
    '  await requireUser();',
    '  const supabase = createServerClient();',
    `  const { data } = await supabase.from('${p.resource}').select('*');`,
    '  return NextResponse.json({ data });',
    '}',
    '',
  ].join('\n');
}

function safeRouteFile(p: Plan): string {
  return `${p.root}app/api/${p.resource}/route.ts`;
}

function lineOf(content: string, needle: string): number {
  const at = content.indexOf(needle);
  if (at < 0) throw new Error(`The generated twin has no ${needle}.`);
  let line = 1;
  for (let i = 0; i < at; i += 1) if (content.charAt(i) === '\n') line += 1;
  return line;
}

function pair(
  p: Plan,
  detail: string,
  detector: string,
  file: string,
  needle: string,
  vulnerable: Map<string, string>,
  fixed: Map<string, string>,
): TwinPair {
  const files = [...vulnerable.keys()].filter((name) => vulnerable.get(name) !== fixed.get(name)).sort(compareCodeUnits);
  const line = lineOf(vulnerable.get(file) ?? '', needle);
  const manifest: TwinManifest = {
    version: 'sneaky-pete.twin.v1',
    catalogId: p.catalogId,
    seed: p.seed,
    variant: p.variant,
    subject: `${file}#${detector}:${detail}`,
    location: { file, startLine: line, endLine: line },
    files,
  };
  return { manifest, vulnerable, fixed };
}

// ---- SP-06: a user-data table with no row-level security ----

function sp06Twin(p: Plan): TwinPair {
  const table = `public.${p.resource}`;
  const header = [
    `create table ${table} (`,
    '  id uuid primary key default gen_random_uuid(),',
    '  user_id uuid not null,',
    '  title text not null',
    ');',
    '',
  ];
  const vulnerable = files(p, ['requireUser']);
  const fixed = files(p, ['requireUser']);
  const migration = 'supabase/migrations/0001_init.sql';
  const vulnSql = [`create table ${table} ( -- row level security is not enabled`, ...header.slice(1)].join('\n');
  const fixedSql = [
    `create table ${table} ( -- row level security is enabled below`,
    ...header.slice(1),
    `alter table ${table} enable row level security;`,
    '',
  ].join('\n');
  vulnerable.set(migration, vulnSql);
  fixed.set(migration, fixedSql);
  vulnerable.set(safeRouteFile(p), safeRoute(p));
  fixed.set(safeRouteFile(p), safeRoute(p));
  return pair(p, table, 'table-without-row-level-security', migration, 'create table', vulnerable, fixed);
}

// ---- SP-07: a client policy that allows everyone ----

function sp07Twin(p: Plan): TwinPair {
  const table = `public.${p.resource}`;
  const tokens = p.variant.split('-');
  const command = tokens[0] ?? 'select';
  const mode = p.variant.endsWith('no-identity') ? 'no-identity' : 'true';
  const owns = `((select auth.uid()) = user_id)`;
  const foreign = 'title is not null';
  const name = `${p.resource}_${command}_policy`;
  const line = (expr: string): string => {
    if (command === 'insert') return `with check ${expr}`;
    if (command === 'update') return `using ${expr} with check ${expr}`;
    return `using ${expr}`;
  };
  const vulnExpr = mode === 'true' ? 'true' : foreign;
  const vulnPolicy = `create policy ${name} on ${table} for ${command} to authenticated ${line(vulnExpr)};`;
  const fixedPolicy = `create policy ${name} on ${table} for ${command} to authenticated ${line(owns)};`;
  const header = [
    `create table ${table} (`,
    '  id uuid primary key default gen_random_uuid(),',
    '  user_id uuid not null,',
    '  title text not null',
    ');',
    '',
    `alter table ${table} enable row level security;`,
    '',
  ];
  const migration = 'supabase/migrations/0001_init.sql';
  const vulnerable = files(p, ['requireUser']);
  const fixed = files(p, ['requireUser']);
  vulnerable.set(migration, `${[...header, vulnPolicy, ''].join('\n')}`);
  fixed.set(migration, `${[...header, fixedPolicy, ''].join('\n')}`);
  vulnerable.set(safeRouteFile(p), safeRoute(p));
  fixed.set(safeRouteFile(p), safeRoute(p));
  return pair(p, name, 'policy-allows-everyone', migration, 'create policy', vulnerable, fixed);
}

// ---- SP-10: a query with no tenant filter or policy ----

function sp10Twin(p: Plan): TwinPair {
  const table = `public.${p.resource}`;
  const migration = 'supabase/migrations/0001_init.sql';
  const sql = [
    `create table ${table} (`,
    '  id uuid primary key default gen_random_uuid(),',
    '  tenant_id uuid not null,',
    '  user_id uuid not null,',
    '  title text not null',
    ');',
    '',
    `alter table ${table} enable row level security;`,
    '',
  ].join('\n');
  const routeFile = safeRouteFile(p);
  const vulnerableRoute = [
    "import { NextResponse } from 'next/server';",
    "import { createServerClient } from '@/lib/supabase';",
    "import { requireUser } from '@/lib/auth';",
    '',
    'export async function GET() {',
    '  const user = await requireUser();',
    '  void user;',
    '  const supabase = createServerClient();',
    `  const { data } = await supabase.from('${p.resource}').select('*');`,
    '  return NextResponse.json({ data });',
    '}',
    '',
  ].join('\n');
  const fixedRoute = [
    "import { NextResponse } from 'next/server';",
    "import { createServerClient } from '@/lib/supabase';",
    "import { requireTenant, requireUser } from '@/lib/auth';",
    '',
    'export async function GET() {',
    '  const user = await requireUser();',
    '  const tenant = requireTenant(user);',
    '  const supabase = createServerClient();',
    `  const { data } = await supabase.from('${p.resource}').select('*').eq('tenant_id', tenant);`,
    '  return NextResponse.json({ data });',
    '}',
    '',
  ].join('\n');
  const vulnerable = files(p, ['requireUser']);
  const fixed = files(p, ['requireTenant', 'requireUser']);
  vulnerable.set(migration, sql);
  fixed.set(migration, sql);
  vulnerable.set(routeFile, vulnerableRoute);
  fixed.set(routeFile, fixedRoute);
  return pair(p, `GET /api/${p.resource}`, 'query-without-tenant-filter', routeFile, 'export async function GET(', vulnerable, fixed);
}

// ---- SP-08: a privileged database key reachable from client code, or under a public prefix ----

function sp08Twin(p: Plan): TwinPair {
  const index = (FAMILY_B_VARIANTS['SP-08'] ?? []).indexOf(p.variant);
  const routeFile = safeRouteFile(p);
  const vulnerable = files(p, ['requireUser']);
  const fixed = files(p, ['requireUser']);
  vulnerable.set(routeFile, safeRoute(p));
  fixed.set(routeFile, safeRoute(p));

  if (p.variant.startsWith('client-')) {
    const moduleRelative = CLIENT_MODULES[index] ?? CLIENT_MODULES[0] ?? 'lib/admin.ts';
    const moduleFile = `${p.root}${moduleRelative}`;
    const specifier = `@/${moduleRelative.replace(/\.ts$/, '')}`;
    const clientFile = `${p.root}app/admin/page.tsx`;
    const clientSource = [
      "'use client';",
      '',
      `import { createAdminClient } from '${specifier}';`,
      '',
      'export default function AdminPage() {',
      '  void createAdminClient;',
      '  return <p>Admin</p>;',
      '}',
      '',
    ].join('\n');
    vulnerable.set(clientFile, clientSource);
    fixed.set(clientFile, clientSource);
    const vulnerableModule = [
      "import { createClient } from '@supabase/supabase-js';",
      '',
      'export function createAdminClient() {',
      "  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', process.env.SUPABASE_SERVICE_ROLE_KEY ?? '');",
      '}',
      '',
    ].join('\n');
    vulnerable.set(moduleFile, vulnerableModule);
    fixed.set(moduleFile, vulnerableModule.replace('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_ANON_KEY'));
    return pair(
      p,
      'SUPABASE_SERVICE_ROLE_KEY',
      'privileged-key-reachable-from-client',
      moduleFile,
      'SUPABASE_SERVICE_ROLE_KEY',
      vulnerable,
      fixed,
    );
  }

  const envFile = `${p.root}${ENV_FILES[index - 4] ?? ENV_FILES[0] ?? 'next.config.js'}`;
  const envName = 'NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY';
  let vulnerableText: string;
  if (envFile.endsWith('.json')) {
    vulnerableText = `${JSON.stringify({ env: { [envName]: '@supabase-service-role-key' } }, null, 2)}\n`;
  } else {
    vulnerableText = [
      '/** Next config for this fixture. */',
      'const nextConfig = {',
      '  env: {',
      `    ${envName}: process.env.SUPABASE_SERVICE_ROLE_KEY,`,
      '  },',
      '};',
      '',
      'export default nextConfig;',
      '',
    ].join('\n');
  }
  const fixedText = vulnerableText.replace(envName, 'SUPABASE_SERVICE_ROLE_KEY');
  vulnerable.set(envFile, vulnerableText);
  fixed.set(envFile, fixedText);
  return pair(p, envName, 'privileged-key-public-env', envFile, envName, vulnerable, fixed);
}

// ---- SP-09: a bucket or rules file that lets anyone list or write without an identity ----

function sp09Twin(p: Plan): TwinPair {
  const file = 'supabase/migrations/0001_storage.sql';
  const routeFile = safeRouteFile(p);
  const vulnerable = files(p, ['requireUser']);
  const fixed = files(p, ['requireUser']);
  vulnerable.set(routeFile, safeRoute(p));
  fixed.set(routeFile, safeRoute(p));

  if (p.variant.startsWith('bucket-')) {
    const bucket = p.variant.slice('bucket-'.length);
    const statement = `insert into storage.buckets (id, name, public) values ('${bucket}', '${bucket}', true);`;
    const fixedStatement = `insert into storage.buckets (id, name, public) values ('${bucket}', '${bucket}', false);`;
    vulnerable.set(file, `${statement}\n`);
    fixed.set(file, `${fixedStatement}\n`);
    return pair(p, bucket, 'public-storage-bucket', file, 'insert into storage.buckets', vulnerable, fixed);
  }

  const command = p.variant.slice('policy-'.length);
  const name = `open_${command}_policy`;
  const clause =
    command === 'insert'
      ? "with check (bucket_id = 'uploads')"
      : command === 'update'
        ? "using (bucket_id = 'uploads') with check (bucket_id = 'uploads')"
        : "using (bucket_id = 'uploads')";
  const statement = `create policy ${name} on storage.objects for ${command} to anon ${clause};`;
  const fixedStatement = statement.replace(' to anon ', ' to authenticated ');
  vulnerable.set(file, `${statement}\n`);
  fixed.set(file, `${fixedStatement}\n`);
  return pair(p, name, 'anonymous-storage-policy', file, 'create policy', vulnerable, fixed);
}

export function generateFamilyBTwin(catalogId: CatalogId, seed: number): TwinPair {
  const p = makePlan(catalogId, seed);
  switch (catalogId) {
    case 'SP-06':
      return sp06Twin(p);
    case 'SP-07':
      return sp07Twin(p);
    case 'SP-08':
      return sp08Twin(p);
    case 'SP-09':
      return sp09Twin(p);
    case 'SP-10':
      return sp10Twin(p);
    default:
      throw new RangeError(`No family B twins exist for ${catalogId}.`);
  }
}

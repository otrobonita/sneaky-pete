// Regression tests for the first six findings of the Milestone 3 review:
// a .git pointer may not leave the folder, inflate has a cap, and the two backtracking
// patterns answer in linear time.

import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { describe, it } from 'node:test';
import { deflateSync } from 'node:zlib';
import { findKeyExposures } from '../src/checks/key-usage.js';
import { sp01 } from '../src/checks/sp01.js';
import { sp11 } from '../src/checks/sp11.js';
import { PATTERNS as JWT_PATTERNS } from '../src/checks/sp11.js';
import { sp13 } from '../src/checks/sp13.js';
import { PATTERNS as PREDICTABLE_TOKEN_PATTERNS } from '../src/checks/sp13.js';
import { sp21 } from '../src/checks/sp21.js';
import { PATTERNS as HTML_SINK_PATTERNS } from '../src/checks/sp21.js';
import { sp26 } from '../src/checks/sp26.js';
import { sp31 } from '../src/checks/sp31.js';
import { sp32 } from '../src/checks/sp32.js';
import { sp33 } from '../src/checks/sp33.js';
import { sp47 } from '../src/checks/sp47.js';
import { sp48 } from '../src/checks/sp48.js';
import { PATTERNS } from '../src/checks/sp41.js';
import { checkCompliance } from '../src/compliance/rules.js';
import { isIgnored, parseIgnoreFile } from '../src/core/ignore.js';
import { addPolicies, addTableAssets, extractNextjsSupabase } from '../src/graph/nextjs-supabase.js';
import { validateSchema, type SchemaNode } from '../src/gate/schema.js';
import { DirectoryRepositoryView } from '../src/repo/directory-view.js';
import { MemoryRepositoryView } from '../src/repo/memory-view.js';
import { gitCommonDirectoryOf, gitDirectoryOf } from '../src/repo/git.js';
import { GitObjectError, GitObjectStore, MAX_GIT_OBJECT_BYTES } from '../src/repo/git-objects.js';
import { NO_FILES_CHECKED_REASON } from '../src/report/scan.js';
import { removeFolder, scanTree, temporaryFolder } from './helpers.js';

describe('the Milestone 3 review: fail-closed and bounded readers', () => {
  it('refuses a .git pointer outside the scanned folder, and a commondir pointer that leaves it', () => {
    const folder = temporaryFolder();
    try {
      const repository = join(folder, 'repo');
      const outside = join(folder, 'outside');
      mkdirSync(repository, { recursive: true });
      mkdirSync(outside, { recursive: true });
      writeFileSync(join(outside, 'HEAD'), 'ref: refs/heads/main\n', 'utf8');

      writeFileSync(join(repository, '.git'), 'gitdir: ../outside\n', 'utf8');
      assert.equal(gitDirectoryOf(repository), null);

      writeFileSync(join(repository, '.git'), `gitdir: ${outside}\n`, 'utf8');
      assert.equal(gitDirectoryOf(repository), null);

      const inside = join(repository, '.git-inside');
      mkdirSync(inside, { recursive: true });
      writeFileSync(join(repository, '.git'), 'gitdir: .git-inside\n', 'utf8');
      assert.equal(gitDirectoryOf(repository), inside);

      writeFileSync(join(inside, 'commondir'), '../../outside\n', 'utf8');
      assert.equal(gitCommonDirectoryOf(inside, repository), inside);
    } finally {
      removeFolder(folder);
    }
  });

  it('refuses a loose git object that would inflate past the cap', () => {
    const folder = temporaryFolder();
    try {
      const oid = 'a'.repeat(40);
      const body = Buffer.alloc(MAX_GIT_OBJECT_BYTES + 1, 0x61);
      const content = Buffer.concat([Buffer.from(`blob ${String(body.length)}\0`, 'ascii'), body]);
      mkdirSync(join(folder, 'objects', oid.slice(0, 2)), { recursive: true });
      writeFileSync(join(folder, 'objects', oid.slice(0, 2), oid.slice(2)), deflateSync(content));
      const store = new GitObjectStore(folder);
      assert.throws(
        () => store.read(oid),
        (error: unknown) =>
          error instanceof GitObjectError && /too large|not a valid compressed/.test(error.message),
      );
    } finally {
      removeFolder(folder);
    }
  });

  it('matches a hostile chmod line without catastrophic backtracking', () => {
    const line = `chmod ${'--a '.repeat(27)}x`;
    assert.ok(line.length >= 110 && line.length <= 130);
    const started = performance.now();
    for (const { pattern } of PATTERNS) pattern.test(line);
    const elapsed = performance.now() - started;
    assert.ok(elapsed < 1000, `the patterns took ${elapsed.toFixed(1)} ms`);
  });

  it('matches a hostile .gitignore line in linear time', () => {
    const rules = parseIgnoreFile('*a*a*a*a*a*a\n', '');
    const started = performance.now();
    assert.equal(isIgnored(rules, `${'a'.repeat(100)}b`, false), false);
    const elapsed = performance.now() - started;
    assert.ok(elapsed < 1000, `the ignore rule took ${elapsed.toFixed(1)} ms`);
  });
});

describe('the Milestone 3 review: a clean report must not claim tests that read nothing', () => {
  it('does not call a lane 0 entry tested when its check read 0 files', () => {
    const report = scanTree(new Map());
    assert.equal(report.coverage.filter((row) => row.state === 'tested').length, 0);
    const noFiles = report.coverage.filter((row) => row.reason === NO_FILES_CHECKED_REASON);
    assert.equal(noFiles.length, 49);
    assert.ok(noFiles.every((row) => row.state === 'not tested'));
    assert.equal(report.coverage.find((row) => row.catalogId === 'SP-35')?.state, 'cannot test');
    assert.equal(report.summary.notTested, 50);
  });

  it('does not call a check tested on a non-empty tree when no stack applies to its files', () => {
    const report = scanTree(new Map([['notes.unknown', 'hello\n']]));
    assert.ok(report.coverage.some((row) => row.state === 'tested'));
    for (const id of ['SP-01', 'SP-02', 'SP-10']) {
      const row = report.coverage.find((candidate) => candidate.catalogId === id);
      assert.deepEqual([row?.state, row?.reason], ['not tested', NO_FILES_CHECKED_REASON], id);
    }
    assert.equal(report.summary.notTested, report.coverage.filter((row) => row.state !== 'tested').length);
  });

  it('says when the reader skipped a file over 2 MiB instead of silently passing compliance', () => {
    const folder = temporaryFolder();
    try {
      writeFileSync(join(folder, 'big.ts'), `${'a'.repeat(2 * 1024 * 1024 + 1)}\n`, 'utf8');
      const result = checkCompliance(new DirectoryRepositoryView(folder), { builtCatalogIds: [], commands: [] });
      assert.ok(result.notes.some((note) => note.includes('over 2 MiB')), result.notes.join(' | '));
    } finally {
      removeFolder(folder);
    }
  });

  it('does not read inherited properties as required or known schema fields', () => {
    const schema: SchemaNode = {
      type: 'object',
      required: ['name'],
      properties: { name: { type: 'string' } },
      additionalProperties: false,
    };
    assert.ok(validateSchema(schema, Object.create({ name: 'x' })).some((problem) => problem.includes('missing name')));
    assert.ok(
      validateSchema(schema, { name: 'x', constructor: 'x' }).some((problem) => problem.includes('unknown field constructor')),
    );
    assert.deepEqual(validateSchema(schema, { name: 'x' }), []);
  });
});

describe('review D12: SP-08 reads real key usage rather than extensions and comments', () => {
  it('reads .env.local files', () => {
    const view = new MemoryRepositoryView(new Map([
      ['.env.local', 'NEXT_PUBLIC_SERVICE_ROLE_KEY=not-a-real-secret\n'],
    ]));
    assert.deepEqual(findKeyExposures(view).map((exposure) => [exposure.file, exposure.detail]), [
      ['.env.local', 'NEXT_PUBLIC_SERVICE_ROLE_KEY'],
    ]);
  });

  it('resolves a client import with a .js extension', () => {
    const view = new MemoryRepositoryView(new Map([
      ['src/client.ts', "'use client';\nimport { value } from './secret.js';\nconsole.log(value);\n"],
      ['src/secret.js', "export const value = 'SUPABASE_SERVICE_ROLE_KEY';\n"],
    ]));
    assert.ok(
      findKeyExposures(view).some(
        (exposure) => exposure.file === 'src/secret.js' && exposure.detector === 'privileged-key-reachable-from-client',
      ),
    );
  });

  it('does not treat a key name in a comment as an exposure', () => {
    const view = new MemoryRepositoryView(new Map([
      ['src/public.ts', '// NEXT_PUBLIC_SERVICE_ROLE_KEY=not-a-real-secret\nexport const value = 1;\n'],
    ]));
    assert.deepEqual(findKeyExposures(view), []);
  });
});

describe('review D7: quoted policy names and a policy with no TO clause', () => {
  it('reads both policies and treats a missing TO as the public role', () => {
    const file = 'supabase/migrations/0001.sql';
    const sql = [
      'create policy "Read everything" on public.orders for select to authenticated using (true);',
      'create policy no_role on public.orders for select using (true);',
    ].join('\n');
    const view = new MemoryRepositoryView(new Map([[file, sql]]));
    const nodes = new Map();
    const edges = new Map();
    addPolicies(view, new Set([file]), nodes, edges);
    const policies = [...nodes.values()];
    assert.equal(policies.length, 2);
    const quoted = policies.find((node) => node.id.endsWith('#Read everything'));
    const noRole = policies.find((node) => node.id.endsWith('#no_role'));
    assert.ok(quoted !== undefined && noRole !== undefined);
    assert.deepEqual(quoted.policy?.roles, ['authenticated']);
    assert.deepEqual(noRole.policy?.roles, ['public']);
  });
});

describe('review D6: create table with IF NOT EXISTS and quoted identifiers', () => {
  it('names the real table and still finds its row-level security and policy', () => {
    const file = 'supabase/migrations/0002.sql';
    const sql = [
      'create table if not exists public.orders (id uuid primary key, user_id uuid not null);',
      'alter table public.orders enable row level security;',
      'create table "public"."quoted_orders" (id uuid, tenant_id uuid);',
      'alter table "public"."quoted_orders" enable row level security;',
      'create policy "read quoted" on "public"."quoted_orders" for select using (true);',
    ].join('\n');
    const view = new MemoryRepositoryView(new Map([[file, sql]]));
    const nodes = new Map();
    const edges = new Map();
    addTableAssets(view, new Set([file]), nodes);
    addPolicies(view, new Set([file]), nodes, edges);
    const orders = nodes.get('asset:table:public.orders');
    const quotedOrders = nodes.get('asset:table:public.quoted_orders');
    assert.equal(orders?.rowLevelSecurity, true);
    assert.equal(quotedOrders?.rowLevelSecurity, true);
    assert.equal(nodes.has('asset:table:if'), false);
    const policy = [...nodes.values()].find((node) => node.id.endsWith('#read quoted'));
    assert.ok(policy !== undefined);
    assert.deepEqual(policy.policy?.roles, ['public']);
  });
});

describe('review D2: a guard name in a comment does not count', () => {
  it('still reports the unauthenticated POST when requireUser appears only in a comment', () => {
    const route = [
      "import { requireUser } from '@/lib/auth';",
      '',
      'export async function POST(request: Request) {',
      '  // await requireUser(request);',
      "  const row = await db.from('orders').insert(request.body);",
      '  return Response.json(row);',
      '}',
    ].join('\n');
    const files = new Map([
      ['package.json', '{"dependencies":{"next":"15.0.0"}}\n'],
      ['lib/auth.ts', 'export async function requireUser() { return {}; }\n'],
      ['app/api/orders/route.ts', route],
    ]);
    const outcome = sp01.run(new MemoryRepositoryView(files));
    assert.equal(outcome.detections.length, 1);
    assert.equal(outcome.detections[0]?.detail, 'POST /api/orders');
  });

  it('does not count a requireUser call that happens after the sink', () => {
    const route = [
      "import { requireUser } from '@/lib/auth';",
      '',
      'export async function POST(request: Request) {',
      "  const row = await db.from('orders').insert(request.body);",
      '  await requireUser(request);',
      '  return Response.json(row);',
      '}',
    ].join('\n');
    const files = new Map([
      ['package.json', '{"dependencies":{"next":"15.0.0"}}\n'],
      ['lib/auth.ts', 'export async function requireUser() { return {}; }\n'],
      ['app/api/orders/route.ts', route],
    ]);
    const outcome = sp01.run(new MemoryRepositoryView(files));
    assert.equal(outcome.detections.length, 1);
    assert.equal(outcome.detections[0]?.detail, 'POST /api/orders');
  });
});

describe('review D3: the standard Supabase auth check is a guard', () => {
  it('accepts supabase.auth.getUser() as an authn guard instead of reporting SP-01', () => {
    const route = [
      "import { createServerClient } from '@/lib/supabase';",
      '',
      'export async function POST(request: Request) {',
      '  const supabase = createServerClient();',
      '  const { data } = await supabase.auth.getUser();',
      '  if (!data.user) return Response.json(null, { status: 401 });',
      "  const row = await supabase.from('orders').insert(request.body);",
      '  return Response.json(row);',
      '}',
    ].join('\n');
    const files = new Map([
      ['package.json', '{"dependencies":{"next":"15.0.0"}}\n'],
      ['lib/supabase.ts', 'export function createServerClient() { return {}; }\n'],
      ['app/api/orders/route.ts', route],
    ]);
    assert.equal(sp01.run(new MemoryRepositoryView(files)).detections.length, 0);
  });
});

describe('review E: graph line numbers use every Unicode line break', () => {
  it('counts a U+2028 line separator before a table asset', () => {
    const file = 'supabase/migrations/0003.sql';
    const sql = '-- header\u2028create table public.unusual (id uuid);\n';
    const view = new MemoryRepositoryView(new Map([[file, sql]]));
    const nodes = new Map();
    addTableAssets(view, new Set([file]), nodes);
    assert.equal(nodes.get('asset:table:public.unusual')?.location?.startLine, 2);
  });
});

describe('review D5: route.js files and route groups', () => {
  it('finds a route.js under a route group at its URL path', () => {
    const route = [
      'export async function GET() {',
      "  return Response.json(await db.from('orders').select('*'));",
      '}',
    ].join('\n');
    const files = new Map([
      ['package.json', '{"dependencies":{"next":"15.0.0"}}\n'],
      ['app/(shop)/orders/route.js', route],
    ]);
    const graph = extractNextjsSupabase(new MemoryRepositoryView(files));
    assert.ok(graph.nodes.some((node) => node.id === 'entry:GET /orders'));
    assert.ok(graph.nodes.some((node) => node.id === 'handler:app/(shop)/orders/route.js#GET'));
  });

  it('finds the handler body after a return type that contains braces', () => {
    const route = [
      'export async function GET(): Promise<{ ok: boolean }> {',
      "  const rows = await db.from('orders').select('*');",
      '  return Response.json({ ok: true });',
      '}',
    ].join('\n');
    const files = new Map([
      ['package.json', '{"dependencies":{"next":"15.0.0"}}\n'],
      ['app/api/orders/route.ts', route],
    ]);
    const graph = extractNextjsSupabase(new MemoryRepositoryView(files));
    assert.ok(graph.nodes.some((node) => node.id === 'entry:GET /api/orders'));
    assert.ok(graph.nodes.some((node) => node.kind === 'sink' && node.operation === 'select'));
  });

  it('finds an arrow-function exported handler', () => {
    const route = [
      'export const GET = async (): Promise<{ ok: boolean }> => {',
      "  const rows = await db.from('orders').select('*');",
      '  return Response.json({ ok: true, rows });',
      '};',
    ].join('\n');
    const files = new Map([
      ['package.json', '{"dependencies":{"next":"15.0.0"}}\n'],
      ['app/api/orders/route.ts', route],
    ]);
    const graph = extractNextjsSupabase(new MemoryRepositoryView(files));
    assert.ok(graph.nodes.some((node) => node.id === 'entry:GET /api/orders'));
    assert.ok(graph.nodes.some((node) => node.kind === 'sink' && node.operation === 'select'));
  });

  it('does not take a quote inside a regex literal for the start of a string', () => {
    const route = [
      'export async function GET() {',
      '  if (/["\']/.test(\'x\')) return Response.json({ ok: false });',
      "  const rows = await db.from('orders').select('*');",
      '  return Response.json(rows);',
      '}',
    ].join('\n');
    const files = new Map([
      ['package.json', '{"dependencies":{"next":"15.0.0"}}\n'],
      ['app/api/orders/route.ts', route],
    ]);
    const graph = extractNextjsSupabase(new MemoryRepositoryView(files));
    assert.ok(graph.nodes.some((node) => node.id === 'entry:GET /api/orders'));
    assert.ok(graph.nodes.some((node) => node.kind === 'sink' && node.operation === 'select'));
  });
});

describe('review D9: SP-26 allow-list context', () => {
  it('does not let an allow-list in an unrelated block or a comment silence a tainted request', () => {
    const files = new Map([
      ['src/unrelated.ts', "const allowlist = 'internal';\nexport async function proxy(url: string) {\n  return httpGet(url);\n}\n"],
      ['src/commented.ts', 'export async function proxy(url: string) {\n  // allowlist: new URL(url).hostname\n  return httpGet(url);\n}\n'],
    ]);
    const outcome = sp26.run(new MemoryRepositoryView(files));
    assert.deepEqual(outcome.detections.map((detection) => detection.file), ['src/commented.ts', 'src/unrelated.ts']);
  });
});

describe('review D9: line checks read code, not comments', () => {
  it('does not report a jwt.decode call that is only in a comment', () => {
    const view = new MemoryRepositoryView(
      new Map([['src/config.ts', '// jwt.decode(token)\nexport const value = 1;\n']]),
    );
    assert.deepEqual(sp11.run(view).detections, []);
  });
});

describe('review D9: a guard in an unrelated block does not silence a sink', () => {
  it('keeps each allow-list guard to the block it encloses', () => {
    const cases = [
      [
        'SP-31',
        sp31,
        'src/login.ts',
        'function helper() { return limitAttempts("x"); }\nexport async function login(email: string, password: string) { return checkPassword(email, password); }\n',
        1,
      ],
      [
        'SP-32',
        sp32,
        'src/model.ts',
        'function helper() { return checkQuota("x"); }\nexport async function generate(input: string) { return callModel(input); }\n',
        1,
      ],
      [
        'SP-33',
        sp33,
        'src/list.ts',
        'function inspect(value: string[]) { return value.length; }\nexport function list(items: string[]) { return items.map((item) => item); }\n',
        1,
      ],
      [
        'SP-47',
        sp47,
        'src/tool.ts',
        'function helper(input: string) { return approve(input); }\nexport function useTool(input: string) { return runTool(input); }\n',
        1,
      ],
      [
        'SP-48',
        sp48,
        'src/mcp.ts',
        'function helper(headers: Record<string, string>) { return headers.authorization; }\nexport function endpoint() { return listTools(); }\n',
        1,
      ],
    ] as const;
    for (const [name, check, file, content, expected] of cases) {
      const outcome = check.run(new MemoryRepositoryView(new Map([[file, content]])));
      assert.equal(outcome.detections.length, expected, name);
    }
  });
});

describe('review D4: shared guard nodes do not merge route chains', () => {
  it('does not report a guarded route just because it shares a validation guard with an open route', () => {
    const guarded = [
      "import { requireUser } from '@/lib/auth';",
      "import { orderSchema } from '@/lib/validation';",
      'export async function POST(request: Request) {',
      '  orderSchema.parse(await request.json());',
      '  await requireUser(request);',
      "  return db.from('orders').insert(await request.json());",
      '}',
    ].join('\n');
    const open = [
      "import { orderSchema } from '@/lib/validation';",
      'export async function POST(request: Request) {',
      '  orderSchema.parse(await request.json());',
      "  return db.from('orders').insert(await request.json());",
      '}',
    ].join('\n');
    const files = new Map([
      ['package.json', '{"dependencies":{"next":"15.0.0"}}\n'],
      ['lib/auth.ts', 'export async function requireUser() { return {}; }\n'],
      ['lib/validation.ts', 'export const orderSchema = { parse() { return {}; } };\n'],
      ['app/api/guarded/route.ts', guarded],
      ['app/api/open/route.ts', open],
    ]);
    const detections = sp01.run(new MemoryRepositoryView(files)).detections;
    assert.deepEqual(detections.map((detection) => detection.detail), ['POST /api/open']);
  });
});

describe('review D9: exported pattern lists have a case for every entry', () => {
  it('makes every JWT, predictable-token and HTML-sink pattern fire', () => {
    const cases: [RegExp, string][] = [
      [JWT_PATTERNS[0] as RegExp, 'const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64").toString());'],
      [JWT_PATTERNS[1] as RegExp, 'const claims = jwt.decode(token);'],
      [PREDICTABLE_TOKEN_PATTERNS[0] as RegExp, 'return String(resetCounterValue);'],
      [PREDICTABLE_TOKEN_PATTERNS[1] as RegExp, 'return String(userCounter);'],
      [HTML_SINK_PATTERNS[0] as RegExp, 'element.innerHTML = value;'],
      [HTML_SINK_PATTERNS[1] as RegExp, 'return <div dangerouslySetInnerHTML={{ __html: value }} />;'],
    ];
    for (const [pattern, line] of cases) assert.ok(pattern.test(line), pattern.source);
    assert.equal(JWT_PATTERNS.length, 2);
    assert.equal(PREDICTABLE_TOKEN_PATTERNS.length, 2);
    assert.equal(HTML_SINK_PATTERNS.length, 2);
    assert.equal(
      sp13.run(
        new MemoryRepositoryView(
          new Map([['src/reset.ts', 'return String(resetCounterValue);\nreturn String(userCounter);\n']]),
        ),
      ).detections.length,
      2,
    );
    assert.equal(
      sp21.run(
        new MemoryRepositoryView(
          new Map([['src/render.tsx', 'element.innerHTML = value;\nreturn <div dangerouslySetInnerHTML={{ __html: value }} />;\n']]),
        ),
      ).detections.length,
      2,
    );
  });
});

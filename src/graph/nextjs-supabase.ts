// The nextjs-supabase stack adapter of section 4.3 of the specification. It reads a repository
// through RepositoryView only: Next.js app-router route handlers, the middleware, and SQL
// migrations. Checks never read source text directly; they read the graph it emits.

import type { GuardKind, RepositoryView, SourceLocation } from '../core/types.js';
import { commentStyleOf, compareCodeUnits, lineOfIndex, stripComment } from '../core/text.js';
import { assetId, entryId, guardId, handlerId, sinkId } from './ids.js';
import type { Graph, GraphEdge, GraphNode, GuardPlacement, SinkKind, StackAdapter } from './types.js';

export const NEXTJS_SUPABASE = 'nextjs-supabase';

const ROUTE_METHODS = new Set<string>(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);

const GUARD_KINDS: Record<string, GuardKind> = {
  requireUser: 'authn',
  requireTenant: 'tenant',
  assertOwner: 'ownership',
  requireRole: 'role',
  checkRateLimit: 'rate-limit',
};

/** Removes comments without moving any index: every removed character becomes a space. */
function withoutComments(file: string, source: string): string {
  const style = commentStyleOf(file);
  return source
    .split('\n')
    .map((line) => {
      const kept = stripComment(line, style);
      return kept + ' '.repeat(line.length - kept.length);
    })
    .join('\n');
}

interface FunctionBlock {
  name: string;
  /** Index of `export` in the source. */
  start: number;
  /** Index just after the closing brace. */
  end: number;
  bodyStart: number;
  bodyEnd: number;
}

function lineAt(source: string, index: number): number {
  return lineOfIndex(source, index);
}

function skipString(source: string, start: number): number {
  const quote = source.charAt(start);
  let i = start + 1;
  while (i < source.length) {
    const ch = source.charAt(i);
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === quote) return i + 1;
    i += 1;
  }
  return source.length;
}

function isRegexLiteralStart(source: string, index: number): boolean {
  let before = index - 1;
  while (before >= 0 && /\s/.test(source.charAt(before))) before -= 1;
  if (before < 0) return true;
  if ('([{,;:?!&=|+-*%^~<>'.includes(source.charAt(before))) return true;
  return /(?:^|[^\w$])(?:return|case|throw|typeof|delete|void|in|of|instanceof|yield|await)$/.test(
    source.slice(0, index).trimEnd(),
  );
}

/** The index after a /.../flags literal that starts at `start`. */
function skipRegexLiteral(source: string, start: number): number {
  let inClass = false;
  let i = start + 1;
  while (i < source.length) {
    const ch = source.charAt(i);
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === '[') inClass = true;
    else if (ch === ']') inClass = false;
    else if (ch === '/' && !inClass) {
      i += 1;
      while (/[a-z]/i.test(source.charAt(i))) i += 1;
      return i;
    } else if (ch === '\n' || ch === '\r') {
      return i;
    }
    i += 1;
  }
  return source.length;
}

/** Finds the matching close character of an opening one, skipping strings, comments and regexes. */
function findMatching(source: string, openIndex: number, open: string, close: string): number {
  let depth = 0;
  let i = openIndex;
  while (i < source.length) {
    const ch = source.charAt(i);
    if (ch === "'" || ch === '"' || ch === '`') {
      i = skipString(source, i);
      continue;
    }
    if (ch === '/' && source.charAt(i + 1) === '/') {
      const newline = source.indexOf('\n', i);
      i = newline < 0 ? source.length : newline;
      continue;
    }
    if (ch === '/' && source.charAt(i + 1) === '*') {
      const end = source.indexOf('*/', i + 2);
      i = end < 0 ? source.length : end + 2;
      continue;
    }
    if (ch === '/' && isRegexLiteralStart(source, i)) {
      i = skipRegexLiteral(source, i);
      continue;
    }
    if (ch === open) depth += 1;
    else if (ch === close) {
      depth -= 1;
      if (depth === 0) return i;
    }
    i += 1;
  }
  return -1;
}

/** The opening brace of a function body that follows a parameter list and optional return type. */
function functionBodyOpenBrace(source: string, from: number): number {
  let angles = 0;
  let i = from;
  while (i < source.length) {
    const ch = source.charAt(i);
    if (ch === "'" || ch === '"' || ch === '`') {
      i = skipString(source, i);
      continue;
    }
    if (ch === '/' && source.charAt(i + 1) === '/') {
      const newline = source.indexOf('\n', i);
      i = newline < 0 ? source.length : newline;
      continue;
    }
    if (ch === '/' && source.charAt(i + 1) === '*') {
      const end = source.indexOf('*/', i + 2);
      i = end < 0 ? source.length : end + 2;
      continue;
    }
    if (ch === '/' && isRegexLiteralStart(source, i)) {
      i = skipRegexLiteral(source, i);
      continue;
    }
    if (ch === '<') {
      angles += 1;
    } else if (ch === '>' && angles > 0) {
      angles -= 1;
    } else if (ch === '{') {
      if (angles > 0) {
        const close = findMatching(source, i, '{', '}');
        if (close < 0) return i;
        i = close + 1;
        continue;
      }
      const close = findMatching(source, i, '{', '}');
      if (close < 0) return i;
      // A return-type object literal is followed by another `{` (the body), or by a union.
      let next = close + 1;
      while (/\s/.test(source.charAt(next))) next += 1;
      const following = source.charAt(next);
      if (following === '{' || following === '|' || following === '&') {
        i = close + 1;
        continue;
      }
      return i;
    }
    i += 1;
  }
  return -1;
}

/** Every top-level exported function, declaration or arrow, with its body range. */
function functionBlocks(source: string): FunctionBlock[] {
  const blocks: FunctionBlock[] = [];
  const pattern = /export\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source)) !== null) {
    const name = match[1];
    if (name === undefined) continue;
    const openParen = source.indexOf('(', match.index + match[0].length - 1);
    if (openParen < 0) continue;
    const closeParen = findMatching(source, openParen, '(', ')');
    if (closeParen < 0) continue;
    const openBrace = functionBodyOpenBrace(source, closeParen + 1);
    if (openBrace < 0) continue;
    const closeBrace = findMatching(source, openBrace, '{', '}');
    if (closeBrace < 0) continue;
    blocks.push({ name, start: match.index, end: closeBrace + 1, bodyStart: openBrace + 1, bodyEnd: closeBrace });
  }

  const arrowPattern = /\bexport\s+const\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s+)?/g;
  while ((match = arrowPattern.exec(source)) !== null) {
    const name = match[1];
    if (name === undefined) continue;
    let after = match.index + match[0].length;
    if (source.charAt(after) === '<') {
      const close = findMatching(source, after, '<', '>');
      if (close < 0) continue;
      after = close + 1;
      while (/\s/.test(source.charAt(after))) after += 1;
    }
    if (source.charAt(after) === '(') {
      const closeParen = findMatching(source, after, '(', ')');
      if (closeParen < 0) continue;
      after = closeParen + 1;
    } else {
      const single = /^[A-Za-z_$][\w$]*/.exec(source.slice(after));
      if (single === null) continue;
      after += single[0].length;
    }
    const arrow = /^\s*(?::[\s\S]*?)?=>\s*\{/.exec(source.slice(after));
    if (arrow === null) continue;
    const openBrace = after + arrow[0].lastIndexOf('{');
    const closeBrace = findMatching(source, openBrace, '{', '}');
    if (closeBrace < 0) continue;
    blocks.push({ name, start: match.index, end: closeBrace + 1, bodyStart: openBrace + 1, bodyEnd: closeBrace });
  }
  return blocks;
}

function importBindings(source: string): Map<string, string> {
  const bindings = new Map<string, string>();
  const pattern = /^import\s*(?:type\s*)?\{([\s\S]*?)\}\s*from\s*['"]([^'"]+)['"]\s*;?/gm;
  for (const match of source.matchAll(pattern)) {
    const names = match[1] ?? '';
    const moduleName = match[2] ?? '';
    for (const part of names.split(',')) {
      const cleaned = part.trim();
      if (cleaned === '') continue;
      const pieces = /\s+as\s+/.exec(cleaned);
      const local = pieces === null ? cleaned : cleaned.slice((pieces.index ?? 0) + pieces[0].length);
      bindings.set(local.trim(), moduleName);
    }
  }
  return bindings;
}

function resolveModule(files: ReadonlySet<string>, fromFile: string, specifier: string): string | null {
  if (specifier.startsWith('@/')) {
    const rest = specifier.slice(2).replace(/\.(?:js|tsx?)$/, '');
    for (const prefix of ['src/', '']) {
      for (const extension of ['.ts', '.tsx']) {
        const candidate = `${prefix}${rest}${extension}`;
        if (files.has(candidate)) return candidate;
      }
    }
    return null;
  }
  if (specifier.startsWith('.')) {
    const parts = fromFile.split('/');
    parts.pop();
    for (const part of specifier.split('/')) {
      if (part === '.' || part === '') continue;
      if (part === '..') {
        if (parts.length === 0) return null;
        parts.pop();
      } else {
        parts.push(part);
      }
    }
    const base = parts.join('/').replace(/\.(?:js|tsx?)$/, '');
    for (const candidate of [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`]) {
      if (files.has(candidate)) return candidate;
    }
    return null;
  }
  return null;
}

/** The route pattern an app-router route handler file serves, or null when it is not one. */
function routePatternOf(file: string): string | null {
  const name = file.slice(file.lastIndexOf('/') + 1);
  if (!/^route\.(?:ts|tsx|js|jsx|mjs|cjs)$/.test(name)) return null;
  let rest: string;
  if (file.startsWith('app/')) rest = file.slice(4);
  else {
    const at = file.indexOf('/app/');
    if (at < 0) return null;
    rest = file.slice(at + 5);
  }
  const directory = rest.slice(0, -name.length).replace(/\/$/, '');
  // Route groups such as (shop) organize the files but are not part of the URL.
  const segments = directory.split('/').filter((segment) => segment !== '' && !(segment.startsWith('(') && segment.endsWith(')')));
  return `/${segments.join('/')}`;
}

/** The middleware matchers in a middleware file. */
function middlewareMatchers(source: string): string[] {
  const pattern = /matcher\s*:\s*(\[[^\]]*\]|['"][^'"]*['"])/;
  const match = pattern.exec(source);
  if (match === null) return [];
  const raw = match[1] ?? '';
  const matchers: string[] = [];
  for (const quoted of raw.matchAll(/['"]([^'"]*)['"]/g)) matchers.push(quoted[1] ?? '');
  return matchers;
}

function matcherCovers(matcher: string, route: string): boolean {
  if (matcher.endsWith('/:path*')) {
    const prefix = matcher.slice(0, -'/:path*'.length);
    return route === prefix || route.startsWith(`${prefix}/`);
  }
  return matcher === route;
}

interface MiddlewareGuard {
  id: string;
  file: string;
  matchers: string[];
  location: SourceLocation;
}

function middlewareGuards(repo: RepositoryView, files: ReadonlySet<string>): MiddlewareGuard[] {
  const guards: MiddlewareGuard[] = [];
  for (const file of [...files].sort(compareCodeUnits)) {
    if (!file.endsWith('middleware.ts')) continue;
    const source = repo.read(file);
    const block = functionBlocks(source).find((candidate) => candidate.name === 'middleware');
    if (block === undefined) continue;
    const matcherAt = source.search(/matcher\s*:/);
    const line = lineAt(source, matcherAt >= 0 ? matcherAt : block.start);
    guards.push({
      id: guardId(file, 'middleware'),
      file,
      matchers: middlewareMatchers(source),
      location: { file, startLine: line, endLine: line },
    });
  }
  return guards;
}

function policyCommand(text: string): 'select' | 'insert' | 'update' | 'delete' | 'all' {
  if (/\bfor\s+select\b/i.test(text)) return 'select';
  if (/\bfor\s+insert\b/i.test(text)) return 'insert';
  if (/\bfor\s+update\b/i.test(text)) return 'update';
  if (/\bfor\s+delete\b/i.test(text)) return 'delete';
  return 'all';
}

function policyRoles(text: string): string[] {
  const match = /\bto\s+([\w, ]+?)(?=\s+(?:using|with)\b|\s*$)/i.exec(text);
  // A policy with no TO clause applies to PUBLIC in PostgreSQL.
  if (match?.[1] === undefined) return ['public'];
  return match[1]
    .split(',')
    .map((role) => role.trim())
    .filter((role) => role !== '');
}

function enforcementKinds(expressions: string): GuardKind[] {
  const kinds: GuardKind[] = [];
  if (/\btenant_id\b|auth\.jwt/i.test(expressions)) kinds.push('tenant');
  if (/auth\.uid|user_id/i.test(expressions)) kinds.push('ownership');
  if (kinds.length === 0) kinds.push('data-policy');
  return kinds;
}

const SQL_NAME_PATTERN = '(?:"[^"]+"|[\\w]+)(?:\\.(?:"[^"]+"|[\\w]+))*';
const CREATE_TABLE_PATTERN = new RegExp(`create\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?(${SQL_NAME_PATTERN})`, 'gi');
const ALTER_TABLE_PATTERN = new RegExp(`alter\\s+table\\s+(${SQL_NAME_PATTERN})\\s+enable\\s+row\\s+level\\s+security`, 'gi');

function sqlName(raw: string): string {
  return raw.replaceAll('"', '');
}

export function addTableAssets(repo: RepositoryView, files: ReadonlySet<string>, nodes: Map<string, GraphNode>): void {
  for (const file of [...files].sort(compareCodeUnits)) {
    if (!file.endsWith('.sql')) continue;
    const source = repo.read(file);
    for (const match of source.matchAll(CREATE_TABLE_PATTERN)) {
      const raw = match[1];
      if (raw === undefined) continue;
      const name = sqlName(raw);
      const id = assetId('table', name);
      if (nodes.has(id)) continue;
      const at = lineAt(source, match.index ?? 0);
      const statementEnd = source.indexOf(');', match.index ?? 0);
      const statement = source.slice(match.index ?? 0, statementEnd < 0 ? source.length : statementEnd + 2);
      nodes.set(id, {
        id,
        kind: 'asset',
        location: { file, startLine: at, endLine: at },
        rowLevelSecurity: false,
        tenantColumn: /\btenant_id\b/.test(statement) ? 'tenant_id' : null,
        userColumn: /\buser_id\b/.test(statement) ? 'user_id' : null,
      });
    }
    for (const match of source.matchAll(ALTER_TABLE_PATTERN)) {
      const raw = match[1];
      if (raw === undefined) continue;
      const node = nodes.get(assetId('table', sqlName(raw)));
      if (node !== undefined) node.rowLevelSecurity = true;
    }
  }
}

export function addPolicies(
  repo: RepositoryView,
  files: ReadonlySet<string>,
  nodes: Map<string, GraphNode>,
  edges: Map<string, GraphEdge>,
): void {
  for (const file of [...files].sort(compareCodeUnits)) {
    if (!file.endsWith('.sql')) continue;
    const source = repo.read(file);
    const pattern = new RegExp(`create\\s+policy\\s+(?:"([^"]+)"|([\\w]+))\\s+on\\s+(${SQL_NAME_PATTERN})([\\s\\S]*?);`, 'gi');
    for (const match of source.matchAll(pattern)) {
      const name = match[1] ?? match[2];
      const rawTable = match[3];
      if (name === undefined || rawTable === undefined) continue;
      const table = sqlName(rawTable);
      const statement = match[0];
      const cleaned = statement.replace(/;\s*$/, '');
      const usingMatch = /\busing\b/i.exec(cleaned);
      const checkMatch = /\bwith\s+check\b/i.exec(cleaned);
      let using: string | null = null;
      let withCheck: string | null = null;
      if (usingMatch !== null) {
        const from = usingMatch.index + usingMatch[0].length;
        const to = checkMatch !== null && checkMatch.index > usingMatch.index ? checkMatch.index : cleaned.length;
        using = cleaned.slice(from, to).trim();
      }
      if (checkMatch !== null) withCheck = cleaned.slice(checkMatch.index + checkMatch[0].length).trim();
      const expressions = `${using ?? ''} ${withCheck ?? ''}`;
      const enforces = enforcementKinds(expressions);
      const id = guardId(file, name);
      const startLine = lineAt(source, match.index ?? 0);
      const endLine = lineAt(source, (match.index ?? 0) + statement.length);
      const node: GraphNode = {
        id,
        kind: 'guard',
        guardKind: 'data-policy',
        guardPlacement: 'data',
        enforces,
        location: { file, startLine, endLine },
        policy: {
          command: policyCommand(statement),
          roles: policyRoles(statement),
          using,
          withCheck,
        },
      };
      nodes.set(id, node);
      const asset = assetId('table', table);
      edges.set(`${id}\u0000protects\u0000${asset}`, { from: id, to: asset, kind: 'protects' });
    }
  }
}

function sinkKindFor(operation: string): SinkKind {
  if (operation === 'select') return 'read';
  if (operation === 'delete') return 'delete';
  return 'write';
}

interface GuardCall {
  id: string;
  kind: GuardKind;
  at: number;
}

function guardCallsIn(files: ReadonlySet<string>,
  file: string,
  source: string,
  block: FunctionBlock,
  bindings: ReadonlyMap<string, string>,
): GuardCall[] {
  const body = source.slice(block.bodyStart, block.bodyEnd);
  const calls: GuardCall[] = [];
  for (const [local, kind] of Object.entries(GUARD_KINDS)) {
    const moduleName = bindings.get(local);
    if (moduleName === undefined) continue;
    const resolved = resolveModule(files, file, moduleName);
    if (resolved === null) continue;
    const pattern = new RegExp(`\\b${local}\\s*\\(`, 'g');
    for (const match of body.matchAll(pattern)) {
      calls.push({ id: guardId(resolved, local), kind, at: block.bodyStart + (match.index ?? 0) });
    }
  }
  // The Supabase auth helper is the common real-code check: supabase.auth.getUser().
  for (const match of body.matchAll(/\b([A-Za-z_$][\w$]*)\s*\.\s*auth\s*\.\s*getUser\s*\(/g)) {
    const receiver = match[1];
    if (receiver === undefined) continue;
    calls.push({ id: guardId(file, `${receiver}.auth.getUser`), kind: 'authn', at: block.bodyStart + (match.index ?? 0) });
  }
  for (const match of body.matchAll(/\b([A-Za-z_$][\w$]*Schema)\s*\.parse\s*\(/g)) {
    const symbol = match[1];
    if (symbol === undefined) continue;
    const moduleName = bindings.get(symbol);
    if (moduleName === undefined) continue;
    const resolved = resolveModule(files, file, moduleName);
    if (resolved === null) continue;
    calls.push({ id: guardId(resolved, symbol), kind: 'validation', at: block.bodyStart + (match.index ?? 0) });
  }
  calls.sort((a, b) => a.at - b.at || compareCodeUnits(a.id, b.id));
  const seen = new Set<string>();
  return calls.filter((call) => {
    if (seen.has(call.id)) return false;
    seen.add(call.id);
    return true;
  });
}

interface SinkCall {
  table: string;
  operation: 'select' | 'insert' | 'update' | 'delete' | 'upsert';
  taintedIdentifier: boolean;
  at: number;
}

/** The names a handler takes from `context.params`. */
function parameterNames(body: string): Set<string> {
  const names = new Set<string>();
  for (const match of body.matchAll(/\{\s*([^}]+)\s*\}\s*=\s*await\s+context\.params/g)) {
    const inside = match[1] ?? '';
    for (const part of inside.split(',')) {
      const local = (part.split(':').pop() ?? '').trim();
      if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(local)) names.add(local);
    }
  }
  return names;
}

function sinkCallsIn(source: string, block: FunctionBlock): SinkCall[] {
  const body = source.slice(block.bodyStart, block.bodyEnd);
  const params = parameterNames(body);
  const calls: SinkCall[] = [];
  for (const match of body.matchAll(/\.from\(\s*['"]([\w.]+)['"]\s*\)/g)) {
    const table = match[1];
    if (table === undefined) continue;
    const at = match.index ?? 0;
    const tail = body.slice(at + match[0].length);
    const stop = tail.indexOf(';');
    const chain = stop < 0 ? tail : tail.slice(0, stop);
    const found = /\.(select|insert|update|delete|upsert)\s*\(/.exec(chain)?.[1];
    const operation =
      found === 'insert' || found === 'update' || found === 'delete' || found === 'upsert' ? found : 'select';
    let taintedIdentifier = false;
    for (const filter of chain.matchAll(/\.eq\(\s*['"][\w]+['"]\s*,\s*([^)]+?)\)/g)) {
      if (params.has((filter[1] ?? '').trim())) taintedIdentifier = true;
    }
    calls.push({ table, operation, taintedIdentifier, at: block.bodyStart + at });
  }
  return calls;
}

function entryPathOf(id: string): string | null {
  const space = id.indexOf(' ');
  if (!id.startsWith('entry:') || space < 0) return null;
  return id.slice(space + 1);
}

/** Marks the entries that client code with a role condition calls (rule SP-04). */
export function markClientRoleChecks(repo: RepositoryView, files: ReadonlySet<string>, nodes: Map<string, GraphNode>): void {
  const entries = [...nodes.values()].filter((node) => node.kind === 'entry');
  if (entries.length === 0) return;
  for (const file of [...files].sort(compareCodeUnits)) {
    if (!file.endsWith('.tsx') && !file.endsWith('.ts') && !file.endsWith('.jsx') && !file.endsWith('.js')) continue;
    const source = repo.read(file);
    if (!/^\s*['"]use client['"]/m.test(source.split('\n').slice(0, 5).join('\n'))) continue;
    if (!/(\.role\s*[!=]==?)|([!=]==?[^\n]*\.role\b)/.test(source)) continue;
    for (const quoted of source.matchAll(/['"`](\/api\/[^'"`\s]+)['"`]/g)) {
      const path = quoted[1];
      for (const entry of entries) {
        if (entryPathOf(entry.id) === path) entry.clientRoleCheck = true;
      }
    }
  }
}

/** Extracts the security property graph of a Next.js + Supabase repository. */
export function extractNextjsSupabase(repo: RepositoryView): Graph {
  const fileList = repo.list('**');
  const files = new Set(fileList);
  const nodes = new Map<string, GraphNode>();
  const edges = new Map<string, GraphEdge>();
  const addEdge = (from: string, to: string, kind: GraphEdge['kind']): void => {
    edges.set(`${from}\u0000${kind}\u0000${to}`, { from, to, kind });
  };

  addTableAssets(repo, files, nodes);
  addPolicies(repo, files, nodes, edges);

  const middleware = middlewareGuards(repo, files);
  for (const guard of middleware) {
    if (nodes.has(guard.id)) continue;
    const node: GraphNode = {
      id: guard.id,
      kind: 'guard',
      guardKind: 'authn',
      guardPlacement: 'edge',
      location: guard.location,
    };
    nodes.set(guard.id, node);
  }

  for (const file of [...files].sort(compareCodeUnits)) {
    const route = routePatternOf(file);
    if (route === null) continue;
    const source = repo.read(file);
    const bindings = importBindings(source);
    for (const block of functionBlocks(source)) {
      if (!ROUTE_METHODS.has(block.name)) continue;
      const method = block.name;
      const entry = entryId(method, route);
      const handler = handlerId(file, method);
      const startLine = lineAt(source, block.start);
      const endLine = lineAt(source, block.end);
      const location: SourceLocation = { file, startLine, endLine };
      nodes.set(entry, { id: entry, kind: 'entry', untrusted: true, location });
      nodes.set(handler, { id: handler, kind: 'handler', location });

      const code = withoutComments(file, source);
      const sinks = sinkCallsIn(code, block);
      const firstSinkAt = sinks.length === 0 ? Number.POSITIVE_INFINITY : Math.min(...sinks.map((sink) => sink.at));
      const guards = guardCallsIn(files, file, code, block, bindings).filter((call) => call.at < firstSinkAt);
      for (const call of guards) {
        if (!nodes.has(call.id)) {
          const placement: GuardPlacement = 'handler';
          nodes.set(call.id, {
            id: call.id,
            kind: 'guard',
            guardKind: call.kind,
            guardPlacement: placement,
            location: null,
          });
        }
      }

      const chain = [entry];
      for (const guard of middleware) {
        if (guard.matchers.some((matcher) => matcherCovers(matcher, route))) chain.push(guard.id);
      }
      for (const call of guards) chain.push(call.id);
      chain.push(handler);
      for (let i = 0; i + 1 < chain.length; i += 1) {
        const from = chain[i];
        const to = chain[i + 1];
        if (from !== undefined && to !== undefined) addEdge(from, to, 'flows-to');
      }

      const entryKinds = new Set<GuardKind>();
      for (const guard of middleware) {
        if (guard.matchers.some((matcher) => matcherCovers(matcher, route))) entryKinds.add('authn');
      }
      for (const call of guards) entryKinds.add(call.kind);
      const entryNode = nodes.get(entry);
      if (entryNode !== undefined) entryNode.guardKinds = [...entryKinds].sort(compareCodeUnits);

      for (const sink of sinks) {
        const line = lineAt(source, sink.at);
        const id = sinkId(file, line);
        if (!nodes.has(id)) {
          const node: GraphNode = {
            id,
            kind: 'sink',
            sinkKind: sinkKindFor(sink.operation),
            operation: sink.operation,
            location: { file, startLine: line, endLine: line },
          };
          if (sink.taintedIdentifier) node.taintedIdentifier = true;
          nodes.set(id, node);
        }
        addEdge(handler, id, 'flows-to');
        const table = sink.table.includes('.') ? sink.table : `public.${sink.table}`;
        const asset = assetId('table', table);
        if (!nodes.has(asset)) {
          nodes.set(asset, { id: asset, kind: 'asset', location: null, rowLevelSecurity: false, tenantColumn: null });
        }
        addEdge(id, asset, sink.operation === 'select' ? 'reads' : 'writes');
      }
    }
  }

  markClientRoleChecks(repo, files, nodes);

  return {
    nodes: [...nodes.values()].sort((a, b) => compareCodeUnits(a.id, b.id)),
    edges: [...edges.values()].sort(
      (a, b) => compareCodeUnits(a.from, b.from) || compareCodeUnits(a.kind, b.kind) || compareCodeUnits(a.to, b.to),
    ),
  };
}

function safeRead(repo: RepositoryView, file: string): string | null {
  try {
    return repo.read(file);
  } catch {
    return null;
  }
}

function detectNextjsSupabase(repo: RepositoryView): boolean {
  try {
    const files = repo.list('**');
    if (!files.some((file) => routePatternOf(file) !== null)) return false;
    const manifest = files.includes('package.json') ? safeRead(repo, 'package.json') : null;
    if (manifest !== null) {
      const parsed = JSON.parse(manifest) as { dependencies?: Record<string, unknown> };
      const dependencies = parsed.dependencies ?? {};
      if ('next' in dependencies || '@supabase/supabase-js' in dependencies) return true;
    }
    return files.some((file) => file.endsWith('.sql') && /create\s+table/i.test(safeRead(repo, file) ?? ''));
  } catch {
    return false;
  }
}

export const nextjsSupabase: StackAdapter = {
  id: NEXTJS_SUPABASE,
  detect: detectNextjsSupabase,
  extract: extractNextjsSupabase,
};

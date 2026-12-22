// The Express adapter (specification, section 4.3). Its current slice reads the routes and
// their handler guards: an `app.<method>('/path', [guard,] handler)` registration is one
// entry, and a named middleware argument is a handler guard. Sinks and data policies are
// added by later slices.

import { compareCodeUnits, splitLines } from '../core/text.js';
import type { GuardKind, RepositoryView } from '../core/types.js';
import { assetId, entryId, guardId, sinkId } from './ids.js';
import { addPolicies, addTableAssets, markClientRoleChecks } from './nextjs-supabase.js';
import type { Graph, GraphEdge, GraphNode, SinkKind, StackAdapter } from './types.js';

export const EXPRESS = 'express';

const ROUTE = /^\s*app\.(get|post|put|patch|delete)\(\s*['"]([^'"]+)['"]\s*,/;
const GUARD_ARG = /^\s*(requireUser|requireOwner|requireTenant|requireRole)\s*,/;
const DB_CALL = /db\.from\('([^']+)'\)\.(select|insert|update|delete)\(/;
const MIDDLEWARE = /^\s*app\.use\(\s*['"]([^'"]+)['"]\s*,\s*(requireUser|requireOwner|requireTenant|requireRole)\s*\);/;
const GUARD_KINDS: Record<string, GuardKind> = {
  requireUser: 'authn',
  requireOwner: 'ownership',
  requireTenant: 'tenant',
  requireRole: 'role',
};

function coversPrefix(prefix: string, path: string): boolean {
  if (prefix === '/') return true;
  const normalized = prefix.endsWith('/') ? prefix.slice(0, -1) : prefix;
  return path === normalized || path.startsWith(`${normalized}/`);
}

function detectExpress(repo: RepositoryView): boolean {
  try {
    if (!repo.list('**').includes('package.json')) return false;
    const parsed = JSON.parse(repo.read('package.json')) as { dependencies?: Record<string, unknown> };
    return 'express' in (parsed.dependencies ?? {});
  } catch {
    return false;
  }
}

export function extractExpress(repo: RepositoryView): Graph {
  const nodes: GraphNode[] = [];
  const guards = new Map<string, GraphNode>();
  const edges = new Map<string, GraphEdge>();
  const sinkTables = new Map<string, string>();
  for (const file of repo.list('**')) {
    if (!file.endsWith('.js')) continue;
    let content: string;
    try {
      content = repo.read(file);
    } catch {
      continue;
    }
    let entry: string | null = null;
    let routeGuard: string | null = null;
    let routeEdges: string[] = [];
    const edgeGuards: { prefix: string; id: string }[] = [];
    splitLines(content).forEach((line, index) => {
      const match = ROUTE.exec(line);
      if (match !== null) {
        const method = (match[1] as string).toUpperCase();
        const path = match[2] as string;
        entry = entryId(method, path);
        nodes.push({
          id: entry,
          kind: 'entry',
          untrusted: true,
          location: { file, startLine: index + 1, endLine: index + 1 },
        });
        routeEdges = edgeGuards.filter((edge) => coversPrefix(edge.prefix, path)).map((edge) => edge.id);
        const guard = GUARD_ARG.exec(line.slice(match[0].length));
        const symbol = guard?.[1];
        routeGuard = null;
        if (symbol !== undefined) {
          const id = guardId(file, symbol);
          routeGuard = id;
          if (!guards.has(id)) {
            guards.set(id, {
              id,
              kind: 'guard',
              guardKind: GUARD_KINDS[symbol] as GuardKind,
              guardPlacement: 'handler',
              location: { file, startLine: index + 1, endLine: index + 1 },
            });
          }
        }
        return;
      }
      const middleware = MIDDLEWARE.exec(line);
      if (middleware !== null) {
        const prefix = middleware[1] as string;
        const symbol = middleware[2] as string;
        const id = guardId(file, `use:${symbol}`);
        if (!guards.has(id)) {
          guards.set(id, {
            id,
            kind: 'guard',
            guardKind: GUARD_KINDS[symbol] as GuardKind,
            guardPlacement: 'edge',
            location: { file, startLine: index + 1, endLine: index + 1 },
          });
        }
        edgeGuards.push({ prefix, id });
        return;
      }
      const call = DB_CALL.exec(line);
      if (call === null || entry === null) return;
      const operation = call[2] as 'select' | 'insert' | 'update' | 'delete';
      const sinkNodeId = sinkId(file, index + 1);
      sinkTables.set(sinkNodeId, call[1] as string);
      nodes.push({
        id: sinkNodeId,
        kind: 'sink',
        sinkKind: (operation === 'select' ? 'read' : operation === 'delete' ? 'delete' : 'write') as SinkKind,
        operation,
        taintedIdentifier: line.includes('req.params.id'),
        location: { file, startLine: index + 1, endLine: index + 1 },
      });
      let previous = entry;
      for (const guardNodeId of [...routeEdges, ...(routeGuard === null ? [] : [routeGuard])]) {
        edges.set(`${previous}\u0000flows-to\u0000${guardNodeId}`, { from: previous, to: guardNodeId, kind: 'flows-to' });
        previous = guardNodeId;
      }
      edges.set(`${previous}\u0000flows-to\u0000${sinkNodeId}`, { from: previous, to: sinkNodeId, kind: 'flows-to' });
    });
  }
  const nodeMap = new Map<string, GraphNode>();
  for (const node of [...nodes, ...guards.values()]) nodeMap.set(node.id, node);
  const files = new Set(repo.list('**'));
  addTableAssets(repo, files, nodeMap);
  addPolicies(repo, files, nodeMap, edges);
  markClientRoleChecks(repo, files, nodeMap);
  for (const [sinkNodeId, table] of sinkTables) {
    const target = assetId('table', `public.${table}`);
    if (!nodeMap.has(target)) continue;
    const sinkNode = nodeMap.get(sinkNodeId);
    const kind: GraphEdge['kind'] = sinkNode?.sinkKind === 'read' ? 'reads' : 'writes';
    edges.set(`${sinkNodeId}\u0000${kind}\u0000${target}`, { from: sinkNodeId, to: target, kind });
  }
  const all = [...nodeMap.values()].sort((a, b) => compareCodeUnits(a.id, b.id));
  const allEdges = [...edges.values()].sort((a, b) =>
    compareCodeUnits(`${a.from}\u0000${a.kind}\u0000${a.to}`, `${b.from}\u0000${b.kind}\u0000${b.to}`),
  );
  return { nodes: all, edges: allEdges };
}

export const express: StackAdapter = {
  id: EXPRESS,
  detect: detectExpress,
  extract: extractExpress,
};

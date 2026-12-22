// The FastAPI adapter (specification, section 4.3). This slice reads route decorators,
// Depends(...) handler guards and db.table(...) sink calls from a seeded FastAPI app.

import { compareCodeUnits, splitLines } from '../core/text.js';
import type { GuardKind, RepositoryView } from '../core/types.js';
import { assetId, entryId, guardId, sinkId } from './ids.js';
import { addPolicies, addTableAssets, markClientRoleChecks } from './nextjs-supabase.js';
import type { Graph, GraphEdge, GraphNode, SinkKind, StackAdapter } from './types.js';

export const FASTAPI = 'fastapi';

const DECORATOR = /^\s*@app\.(get|post|put|patch|delete)\(\s*["']([^"']+)["']\s*\)/;
const DEPENDS = /Depends\((requireUser|requireOwner|requireTenant|requireRole)\)/;
const GLOBAL_EDGE = /FastAPI\([^)]*dependencies\s*=\s*\[Depends\((requireUser|requireOwner|requireTenant|requireRole)\)/;
const DB_CALL = /db\.table\("([^"]+)"\)\.(select|insert|update|delete)\(/;
const GUARD_KINDS: Record<string, GuardKind> = {
  requireUser: 'authn',
  requireOwner: 'ownership',
  requireTenant: 'tenant',
  requireRole: 'role',
};

function detectFastApi(repo: RepositoryView): boolean {
  try {
    const files = repo.list('**');
    if (files.includes('requirements.txt') && /^\s*fastapi\b/im.test(repo.read('requirements.txt'))) return true;
    return files.some((file) => file.endsWith('.py') && /^\s*from\s+fastapi\s+import/im.test(repo.read(file)));
  } catch {
    return false;
  }
}

export function extractFastApi(repo: RepositoryView): Graph {
  const nodes: GraphNode[] = [];
  const guards = new Map<string, GraphNode>();
  const edges = new Map<string, GraphEdge>();
  const sinkTables = new Map<string, string>();
  for (const file of repo.list('**')) {
    if (!file.endsWith('.py')) continue;
    let content: string;
    try {
      content = repo.read(file);
    } catch {
      continue;
    }
    const lines = splitLines(content);
    const edge = GLOBAL_EDGE.exec(content);
    let edgeGuardId: string | null = null;
    if (edge !== null) {
      const symbol = edge[1] as string;
      edgeGuardId = guardId(file, `use:${symbol}`);
      if (!guards.has(edgeGuardId)) {
        guards.set(edgeGuardId, {
          id: edgeGuardId,
          kind: 'guard',
          guardKind: GUARD_KINDS[symbol] as GuardKind,
          guardPlacement: 'edge',
          location: { file, startLine: 1, endLine: 1 },
        });
      }
    }
    let entry: string | null = null;
    let routeGuard: string | null = null;
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index] as string;
      const decorator = DECORATOR.exec(line);
      if (decorator !== null) {
        const method = (decorator[1] as string).toUpperCase();
        const path = decorator[2] as string;
        entry = entryId(method, path);
        routeGuard = null;
        nodes.push({
          id: entry,
          kind: 'entry',
          untrusted: true,
          location: { file, startLine: index + 1, endLine: index + 1 },
        });
        const signature = lines[index + 1] ?? '';
        const depends = DEPENDS.exec(signature);
        const symbol = depends?.[1];
        if (symbol !== undefined) {
          const id = guardId(file, symbol);
          routeGuard = id;
          if (!guards.has(id)) {
            guards.set(id, {
              id,
              kind: 'guard',
              guardKind: GUARD_KINDS[symbol] as GuardKind,
              guardPlacement: 'handler',
              location: { file, startLine: index + 2, endLine: index + 2 },
            });
          }
        }
        continue;
      }
      const call = DB_CALL.exec(line);
      if (call === null || entry === null) continue;
      const operation = call[2] as 'select' | 'insert' | 'update' | 'delete';
      const sinkNodeId = sinkId(file, index + 1);
      sinkTables.set(sinkNodeId, call[1] as string);
      nodes.push({
        id: sinkNodeId,
        kind: 'sink',
        sinkKind: (operation === 'select' ? 'read' : operation === 'delete' ? 'delete' : 'write') as SinkKind,
        operation,
        taintedIdentifier: line.includes('.eq("id", id)'),
        location: { file, startLine: index + 1, endLine: index + 1 },
      });
      let previous = entry;
      const chain = [
        ...(edgeGuardId === null ? [] : [edgeGuardId]),
        ...(routeGuard === null ? [] : [routeGuard]),
      ];
      for (const target of chain) {
        edges.set(`${previous}\u0000flows-to\u0000${target}`, { from: previous, to: target, kind: 'flows-to' });
        previous = target;
      }
      edges.set(`${previous}\u0000flows-to\u0000${sinkNodeId}`, { from: previous, to: sinkNodeId, kind: 'flows-to' });
    }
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
  return {
    nodes: [...nodeMap.values()].sort((a, b) => compareCodeUnits(a.id, b.id)),
    edges: [...edges.values()].sort((a, b) =>
      compareCodeUnits(`${a.from}\u0000${a.kind}\u0000${a.to}`, `${b.from}\u0000${b.kind}\u0000${b.to}`),
    ),
  };
}

export const fastapi: StackAdapter = {
  id: FASTAPI,
  detect: detectFastApi,
  extract: extractFastApi,
};

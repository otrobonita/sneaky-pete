// The Django adapter (specification, section 4.3). This slice reads urlpatterns and
// DRF-style api_view view functions: routes from urls.py, method and handler guards from
// the decorators on the view, and db.table(...) sink calls in the view body.

import { compareCodeUnits, splitLines } from '../core/text.js';
import type { GuardKind, RepositoryView } from '../core/types.js';
import { assetId, entryId, guardId, sinkId } from './ids.js';
import { addPolicies, addTableAssets, markClientRoleChecks } from './nextjs-supabase.js';
import type { Graph, GraphEdge, GraphNode, SinkKind, StackAdapter } from './types.js';

export const DJANGO = 'django';

const URL_PATTERN = /path\(\s*"([^"]+)"\s*,\s*views\.(\w+)\s*\)/;
const API_VIEW = /^@api_view\(\["([A-Z]+)"\]\)$/;
const GUARD_DECORATOR = /^@(requireUser|requireOwner|requireTenant|requireRole)$/;
const DEF = /^def\s+(\w+)\s*\(/;
const DB_CALL = /db\.table\("([^"]+)"\)\.(select|insert|update|delete)\(/;
const GUARD_KINDS: Record<string, GuardKind> = {
  requireUser: 'authn',
  requireOwner: 'ownership',
  requireTenant: 'tenant',
  requireRole: 'role',
};

const EDGE_MIDDLEWARE = /MIDDLEWARE\s*=\s*\[[^\]]*RequireUserMiddleware/;

function detectDjango(repo: RepositoryView): boolean {
  try {
    const files = repo.list('**');
    if (files.includes('requirements.txt') && /^\s*django\b/im.test(repo.read('requirements.txt'))) return true;
    return files.some((file) => file.endsWith('.py') && /^\s*from\s+django\b/im.test(repo.read(file)));
  } catch {
    return false;
  }
}

interface UrlRoute {
  path: string;
  file: string;
  line: number;
}

export function extractDjango(repo: RepositoryView): Graph {
  const nodes: GraphNode[] = [];
  const guards = new Map<string, GraphNode>();
  const edges = new Map<string, GraphEdge>();
  const sinkTables = new Map<string, string>();
  const routesByName = new Map<string, UrlRoute>();
  const allFiles = repo.list('**');
  for (const file of allFiles) {
    if (!file.endsWith('.py')) continue;
    let content: string;
    try {
      content = repo.read(file);
    } catch {
      continue;
    }
    splitLines(content).forEach((line, index) => {
      const match = URL_PATTERN.exec(line);
      if (match === null) return;
      routesByName.set(match[2] as string, { path: match[1] as string, file, line: index + 1 });
    });
  }

  let edgeGuardId: string | null = null;
  for (const file of allFiles) {
    if (!file.endsWith('.py')) continue;
    let settings: string;
    try {
      settings = repo.read(file);
    } catch {
      continue;
    }
    if (!EDGE_MIDDLEWARE.test(settings)) continue;
    edgeGuardId = guardId(file, 'use:requireUser');
    guards.set(edgeGuardId, {
      id: edgeGuardId,
      kind: 'guard',
      guardKind: 'authn',
      guardPlacement: 'edge',
      location: { file, startLine: 1, endLine: 1 },
    });
    break;
  }

  for (const file of allFiles) {
    if (!file.endsWith('.py')) continue;
    let content: string;
    try {
      content = repo.read(file);
    } catch {
      continue;
    }
    const lines = splitLines(content);
    let entry: string | null = null;
    let routeGuards: string[] = [];
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index] as string;
      const def = DEF.exec(line);
      if (def !== null) {
        entry = null;
        routeGuards = edgeGuardId === null ? [] : [edgeGuardId];
        const route = routesByName.get(def[1] as string);
        if (route === undefined) continue;
        let method: string | null = null;
        const guardSymbols: string[] = [];
        for (let back = index - 1; back >= 0 && lines[back]?.startsWith('@') === true; back -= 1) {
          const decorator = (lines[back] as string).trim();
          const view = API_VIEW.exec(decorator);
          if (view !== null) method = view[1] as string;
          const guard = GUARD_DECORATOR.exec(decorator);
          if (guard !== null) guardSymbols.unshift(guard[1] as string);
        }
        if (method === null) continue;
        entry = entryId(method, route.path);
        nodes.push({
          id: entry,
          kind: 'entry',
          untrusted: true,
          location: { file: route.file, startLine: route.line, endLine: route.line },
        });
        for (const symbol of guardSymbols) {
          const id = guardId(file, symbol);
          if (!guards.has(id)) {
            guards.set(id, {
              id,
              kind: 'guard',
              guardKind: GUARD_KINDS[symbol] as GuardKind,
              guardPlacement: 'handler',
              location: { file, startLine: index + 1, endLine: index + 1 },
            });
          }
          routeGuards.push(id);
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
      for (const guardNodeId of routeGuards) {
        edges.set(`${previous}\u0000flows-to\u0000${guardNodeId}`, { from: previous, to: guardNodeId, kind: 'flows-to' });
        previous = guardNodeId;
      }
      edges.set(`${previous}\u0000flows-to\u0000${sinkNodeId}`, { from: previous, to: sinkNodeId, kind: 'flows-to' });
    }
  }

  const nodeMap = new Map<string, GraphNode>();
  for (const node of [...nodes, ...guards.values()]) nodeMap.set(node.id, node);
  const files = new Set(allFiles);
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

export const django: StackAdapter = {
  id: DJANGO,
  detect: detectDjango,
  extract: extractDjango,
};

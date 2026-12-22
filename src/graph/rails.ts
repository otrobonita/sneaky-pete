// The Rails adapter (specification, section 4.3), the older Ruby stack. This slice reads
// routes.rb verbs and controller#action pairs, controller before_action guards, and
// db.table(...) sink calls in the action body.

import { compareCodeUnits, splitLines } from '../core/text.js';
import type { GuardKind, RepositoryView } from '../core/types.js';
import { assetId, entryId, guardId, sinkId } from './ids.js';
import { addPolicies, addTableAssets, markClientRoleChecks } from './nextjs-supabase.js';
import type { Graph, GraphEdge, GraphNode, SinkKind, StackAdapter } from './types.js';

export const RAILS = 'rails';

const ROUTE = /^\s*(get|post|put|patch|delete)\s+["']([^"']+)["']\s*,\s*to:\s*["'](\w+)#(\w+)["']/;
const BEFORE_ACTION = /^\s*before_action\s+:(\w+)\s*,\s*only:\s*\[([^\]]*)\]/;
const DEF = /^\s*def\s+(\w+)\s*$/;
const DB_CALL = /db\.table\("([^"]+)"\)\.(select|insert|update|delete)\(/;
const EDGE_MIDDLEWARE = /middleware\.use\s+\w*RequireUser/;
const GUARD_KINDS: Record<string, GuardKind> = {
  requireUser: 'authn',
  requireOwner: 'ownership',
  requireTenant: 'tenant',
  requireRole: 'role',
};

function detectRails(repo: RepositoryView): boolean {
  try {
    if (repo.list('**').includes('Gemfile') && /^\s*gem\s+["']rails["']/m.test(repo.read('Gemfile'))) return true;
    return repo.list('**').some((file) => file.endsWith('.rb') && /\bActionController::Base\b/.test(repo.read(file)));
  } catch {
    return false;
  }
}

interface RailsUrlRoute {
  path: string;
  method: string;
  file: string;
  line: number;
}

export function extractRails(repo: RepositoryView): Graph {
  const nodes: GraphNode[] = [];
  const guards = new Map<string, GraphNode>();
  const edges = new Map<string, GraphEdge>();
  const sinkTables = new Map<string, string>();
  const allFiles = repo.list('**');
  const rubyFiles: { file: string; content: string }[] = [];
  for (const file of allFiles) {
    if (!file.endsWith('.rb')) continue;
    try {
      rubyFiles.push({ file, content: repo.read(file) });
    } catch {
      // an unreadable file has nothing to read
    }
  }

  const routesByAction = new Map<string, RailsUrlRoute>();
  for (const { file, content } of rubyFiles) {
    splitLines(content).forEach((line, index) => {
      const match = ROUTE.exec(line);
      if (match === null) return;
      routesByAction.set(match[4] as string, {
        path: match[2] as string,
        method: (match[1] as string).toUpperCase(),
        file,
        line: index + 1,
      });
    });
  }

  let edgeGuardId: string | null = null;
  for (const { file, content } of rubyFiles) {
    if (!EDGE_MIDDLEWARE.test(content)) continue;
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

  for (const { file, content } of rubyFiles) {
    const lines = splitLines(content);
    const beforeActions = new Map<string, string[]>();
    for (const line of lines) {
      const match = BEFORE_ACTION.exec(line);
      if (match === null) continue;
      const symbol = match[1] as string;
      for (const word of (match[2] as string).matchAll(/(\w+)/g)) {
        const action = word[1] as string;
        const list = beforeActions.get(action);
        if (list === undefined) beforeActions.set(action, [symbol]);
        else if (!list.includes(symbol)) list.push(symbol);
      }
    }
    let entry: string | null = null;
    let routeGuards: string[] = [];
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index] as string;
      const def = DEF.exec(line);
      if (def !== null) {
        entry = null;
        routeGuards = edgeGuardId === null ? [] : [edgeGuardId];
        const action = def[1] as string;
        const route = routesByAction.get(action);
        if (route === undefined) continue;
        entry = entryId(route.method, route.path);
        nodes.push({
          id: entry,
          kind: 'entry',
          untrusted: true,
          location: { file: route.file, startLine: route.line, endLine: route.line },
        });
        for (const symbol of beforeActions.get(action) ?? []) {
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

export const rails: StackAdapter = {
  id: RAILS,
  detect: detectRails,
  extract: extractRails,
};

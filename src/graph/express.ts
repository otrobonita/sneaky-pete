// The Express adapter (specification, section 4.3). Its current slice reads the routes and
// their handler guards: an `app.<method>('/path', [guard,] handler)` registration is one
// entry, and a named middleware argument is a handler guard. Sinks and data policies are
// added by later slices.

import { compareCodeUnits, splitLines } from '../core/text.js';
import type { GuardKind, RepositoryView } from '../core/types.js';
import { entryId, guardId } from './ids.js';
import type { Graph, GraphNode, StackAdapter } from './types.js';

export const EXPRESS = 'express';

const ROUTE = /^\s*app\.(get|post|put|patch|delete)\(\s*['"]([^'"]+)['"]\s*,/;
const GUARD_ARG = /^\s*(requireUser|requireOwner|requireTenant)\s*,/;
const GUARD_KINDS: Record<string, GuardKind> = {
  requireUser: 'authn',
  requireOwner: 'ownership',
  requireTenant: 'tenant',
};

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
  for (const file of repo.list('**')) {
    if (!file.endsWith('.js')) continue;
    let content: string;
    try {
      content = repo.read(file);
    } catch {
      continue;
    }
    splitLines(content).forEach((line, index) => {
      const match = ROUTE.exec(line);
      if (match === null) return;
      const method = (match[1] as string).toUpperCase();
      const path = match[2] as string;
      nodes.push({
        id: entryId(method, path),
        kind: 'entry',
        untrusted: true,
        location: { file, startLine: index + 1, endLine: index + 1 },
      });
      const guard = GUARD_ARG.exec(line.slice(match[0].length));
      const symbol = guard?.[1];
      if (symbol !== undefined) {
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
      }
    });
  }
  const all = [...nodes, ...guards.values()];
  all.sort((a, b) => compareCodeUnits(a.id, b.id));
  return { nodes: all, edges: [] };
}

export const express: StackAdapter = {
  id: EXPRESS,
  detect: detectExpress,
  extract: extractExpress,
};

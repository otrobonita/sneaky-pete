// The Express adapter (specification, section 4.3). Its first slice reads the routes of an
// Express app: an `app.<method>('/path', handler)` registration is one entry. Guards and
// sinks are added by later slices; the manifest-recovery test covers only what exists here.

import { compareCodeUnits, splitLines } from '../core/text.js';
import type { RepositoryView } from '../core/types.js';
import { entryId } from './ids.js';
import type { Graph, GraphNode, StackAdapter } from './types.js';

export const EXPRESS = 'express';

const ROUTE = /^\s*app\.(get|post|put|patch|delete)\(\s*['"]([^'"]+)['"]\s*,/;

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
    });
  }
  nodes.sort((a, b) => compareCodeUnits(a.id, b.id));
  return { nodes, edges: [] };
}

export const express: StackAdapter = {
  id: EXPRESS,
  detect: detectExpress,
  extract: extractExpress,
};

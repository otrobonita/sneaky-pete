// The first seeded app of the Express adapter (specification, section 4.3). Each seed is a
// small Express project with a manifest of its routes. The adapter must recover every route
// in the manifest, and none else.

import { Prng } from '../core/prng.js';
import { compareCodeUnits } from '../core/text.js';
import { entryId } from '../graph/ids.js';

export const EXPRESS_APP_VERSION = 'sneaky-pete.express-app.v1';
export const EXPRESS_SEEDS = { from: 1, to: 20 } as const;
export const EXPRESS_APP_FILE = 'src/app.js';

export interface ExpressRoute {
  id: string;
  method: string;
  path: string;
  file: string;
  line: number;
}

export interface ExpressAppManifest {
  version: typeof EXPRESS_APP_VERSION;
  seed: number;
  routes: ExpressRoute[];
}

export interface ExpressApp {
  files: Map<string, string>;
  manifest: ExpressAppManifest;
}

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;
const RESOURCES = ['items', 'orders', 'notes', 'tasks', 'projects', 'sessions', 'accounts', 'roles'] as const;

export function generateExpressApp(seed: number): ExpressApp {
  const prng = new Prng(`sneaky-pete.express-app.v1:${String(seed)}`);
  const req = 'require';
  const lines = ["'use strict';", `const express = ${req}('express');`, 'const app = express();', ''];
  const routeCount = 2 + prng.int(3);
  const routes: ExpressRoute[] = [];
  const used = new Set<string>();
  for (let index = 0; index < routeCount; index += 1) {
    let method = prng.pick(METHODS);
    let resource = prng.pick(RESOURCES);
    let path = `/api/${resource}`;
    if (prng.int(2) === 0) {
      resource = prng.pick(RESOURCES);
      path = `/api/${resource}/:id`;
    }
    let id = entryId(method.toUpperCase(), path);
    while (used.has(id)) {
      method = prng.pick(METHODS);
      resource = prng.pick(RESOURCES);
      path = `/api/${resource}`;
      id = entryId(method.toUpperCase(), path);
    }
    used.add(id);
    const line = lines.length + 1;
    lines.push(`app.${method}('${path}', (req, res) => {`);
    lines.push('  res.json({ ok: true });');
    lines.push('});');
    lines.push('');
    routes.push({ id, method: method.toUpperCase(), path, file: EXPRESS_APP_FILE, line });
  }
  lines.push('module.exports = app;');
  lines.push('');
  routes.sort((a, b) => compareCodeUnits(a.id, b.id));
  const files = new Map<string, string>([
    ['package.json', `${JSON.stringify({ name: `express-app-${String(seed)}`, private: true, dependencies: { express: '^5.0.0' } }, null, 2)}\n`],
    [EXPRESS_APP_FILE, `${lines.join('\n')}\n`],
    ['README.md', `# Express app ${String(seed)}\n`],
  ]);
  return {
    files,
    manifest: { version: EXPRESS_APP_VERSION, seed, routes },
  };
}

// The stack-adapter registry the family A and B checks use (specification, section 4.3).

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { generateGraphApp } from '../src/bench/graph-apps.js';
import { STACK_ADAPTERS, stackAdapterFor } from '../src/graph/adapters.js';
import { nextjsSupabase } from '../src/graph/nextjs-supabase.js';
import { MemoryRepositoryView } from '../src/repo/memory-view.js';

describe('the stack adapter registry', () => {
  it('has the nextjs-supabase adapter and returns it for a generated app', () => {
    assert.ok(STACK_ADAPTERS.includes(nextjsSupabase));
    const app = generateGraphApp(1);
    assert.equal(stackAdapterFor(new MemoryRepositoryView(app.files)), nextjsSupabase);
  });

  it('returns null when no stack adapter detects the repository', () => {
    assert.equal(stackAdapterFor(new MemoryRepositoryView(new Map([['README.md', 'x\n']]))), null);
  });

  it('gives every registered adapter a unique id', () => {
    const ids = STACK_ADAPTERS.map((adapter) => adapter.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) assert.ok(id.length > 0);
  });
});

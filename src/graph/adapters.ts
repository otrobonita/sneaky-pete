// The stack adapters of section 4.3. A check asks the registry for the adapter that detects
// the repository; it never names a stack itself. The four Milestone 4 adapters will be added
// here as they arrive.

import type { RepositoryView } from '../core/types.js';
import { django } from './django.js';
import { express } from './express.js';
import { rails } from './rails.js';
import { fastapi } from './fastapi.js';
import { nextjsSupabase } from './nextjs-supabase.js';
import type { StackAdapter } from './types.js';

export const STACK_ADAPTERS: readonly StackAdapter[] = [nextjsSupabase, express, fastapi, django, rails];

/** The first adapter that detects this repository, or null when no stack is known. */
export function stackAdapterFor(view: RepositoryView): StackAdapter | null {
  for (const adapter of STACK_ADAPTERS) {
    if (adapter.detect(view)) return adapter;
  }
  return null;
}

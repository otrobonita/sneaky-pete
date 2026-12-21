// The security property graph of section 4.1 of the specification: the node and edge shapes
// every stack adapter emits.

import type { GuardKind, RepositoryView, SourceLocation } from '../core/types.js';

export type NodeKind = 'entry' | 'handler' | 'guard' | 'sink' | 'asset';
export type GuardPlacement = 'edge' | 'handler' | 'data';
export type SinkKind =
  | 'read'
  | 'write'
  | 'delete'
  | 'raw-query'
  | 'html'
  | 'shell'
  | 'eval'
  | 'deserialize'
  | 'file'
  | 'outbound'
  | 'log'
  | 'model-call'
  | 'tool-call';

export interface GraphNode {
  id: string;
  kind: NodeKind;
  guardKind?: GuardKind;
  guardPlacement?: GuardPlacement;
  /** For a data-policy guard: the guard kinds the policy enforces (section 4.1). */
  enforces?: GuardKind[];
  /** For a data-policy guard: its command, roles and expressions (section 4.3). */
  policy?: {
    command: 'select' | 'insert' | 'update' | 'delete' | 'all';
    roles: string[];
    using: string | null;
    withCheck: string | null;
  };
  /** For a sink: what the query does, when the adapter knows. */
  operation?: 'select' | 'insert' | 'update' | 'delete' | 'upsert';
  /** For a sink: the query filters by a request-derived identifier. */
  taintedIdentifier?: boolean;
  sinkKind?: SinkKind;
  untrusted?: boolean; // entries only
  /** For an entry: a role condition exists only in client code that calls this route. */
  clientRoleCheck?: boolean;
  /** For an entry: the guard kinds its own chain calls: edge middleware and handler guards. */
  guardKinds?: GuardKind[];
  location: SourceLocation | null;
  /** For an asset: whether a migration enables row-level security on it. */
  rowLevelSecurity?: boolean;
  /** For an asset: the tenant column the table has, or null. */
  tenantColumn?: string | null;
  /** For an asset: the user column the table has, or null. */
  userColumn?: string | null;
}

export type EdgeKind = 'flows-to' | 'reads' | 'writes' | 'protects';

export interface GraphEdge {
  from: string;
  to: string;
  kind: EdgeKind;
}

export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface StackAdapter {
  id: string; // 'nextjs-supabase'
  detect(repo: RepositoryView): boolean;
  extract(repo: RepositoryView): Graph;
}

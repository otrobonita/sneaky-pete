// Self-scheduled trigger planner (specification, sections 5.8 and 7.11).
// The planner only decides what a self-scheduled run may do. The scope gate still
// has to approve every run and every outbound request.

import { sha256OfCanonical } from '../core/hash.js';
import type {
  Catalog,
  CatalogId,
  EnvironmentClass,
  FamilyId,
  Impact,
  Lane,
  ScopeEnvironment,
  ScopeFile,
  ScopeToken,
  TriggerKind,
} from '../core/types.js';
import { inWindow } from '../gate/gate.js';

export const DEBOUNCE_MS = 10 * 60 * 1000;

export interface TriggerEvent {
  kind: TriggerKind;
  environment: string | null;
  /** Milliseconds since the epoch. */
  at: number;
  originalFinding?: { catalogId: CatalogId; lane: Lane };
}

export interface TriggerPlannerOptions {
  catalog: Catalog;
  scopeFile: ScopeFile | null;
  token: ScopeToken | null;
  /** Production environment names the owner has explicitly opted in. */
  productionOptIns?: readonly string[];
}

export type TriggerAction = 'scan' | 'verify-hypothesis' | 'confirm-hosts-answer';

export interface PlannedLane {
  lane: Lane;
  checks: CatalogId[];
  maxImpact: Impact;
}

export interface TriggerRunPlan {
  kind: 'run';
  trigger: TriggerKind;
  environment: string;
  action: TriggerAction;
  lanes: PlannedLane[];
}

export type TriggerAlertReason =
  | 'unknown-environment'
  | 'self-scheduled-not-granted'
  | 'environment-not-covered'
  | 'trigger-not-enabled'
  | 'outside-window'
  | 'trigger-not-allowed-for-environment'
  | 'production-not-opted-in'
  | 'missing-original-finding'
  | 'original-finding-not-available';

export interface TriggerAlert {
  kind: 'alert';
  trigger: TriggerKind;
  environment: string | null;
  reason: TriggerAlertReason;
}

export interface TriggerMerged {
  kind: 'merged';
  trigger: TriggerKind;
  environment: string;
}

export type TriggerDecision = TriggerRunPlan | TriggerAlert | TriggerMerged;

function alertFor(event: TriggerEvent, reason: TriggerAlertReason): TriggerAlert {
  return { kind: 'alert', trigger: event.kind, environment: event.environment, reason };
}

const IMPACT_ORDER: Record<Impact, number> = { 'read-only': 0, 'canary-write': 1, intrusive: 2 };

function capImpact(impact: Impact, maximum: Impact): Impact {
  return IMPACT_ORDER[impact] <= IMPACT_ORDER[maximum] ? impact : maximum;
}

function checksWithLane(catalog: Catalog, lane: Lane, families?: readonly FamilyId[]): CatalogId[] {
  return catalog.entries
    .filter((entry) => entry.lanes.some((profile) => profile.lane === lane))
    .filter((entry) => families === undefined || families.includes(entry.family))
    .map((entry) => entry.id);
}

function allowedForClass(kind: TriggerKind, environmentClass: EnvironmentClass): boolean {
  switch (kind) {
    case 'commit':
    case 'dependency-change':
    case 'identity-change':
    case 'agent-change':
    case 'retest':
    case 'teardown':
      return true;
    case 'schedule':
      return environmentClass === 'local' || environmentClass === 'ephemeral';
    case 'deploy':
    case 'new-environment':
    case 'promotion':
      return environmentClass === 'staging' || environmentClass === 'production';
    case 'manual':
      return false;
  }
}

function planWork(
  event: TriggerEvent,
  environment: ScopeEnvironment,
  catalog: Catalog,
): { action: TriggerAction; lanes: PlannedLane[] } | { reason: TriggerAlertReason } {
  switch (event.kind) {
    case 'commit':
      return {
        action: 'scan',
        lanes: [{ lane: 0, checks: checksWithLane(catalog, 0), maxImpact: 'read-only' }],
      };
    case 'dependency-change':
      return {
        action: 'scan',
        lanes: [{ lane: 0, checks: checksWithLane(catalog, 0, ['H']), maxImpact: 'read-only' }],
      };
    case 'identity-change':
    case 'agent-change':
      return {
        action: 'scan',
        lanes: [
          { lane: 0, checks: checksWithLane(catalog, 0, ['C', 'J']), maxImpact: 'read-only' },
          { lane: 1, checks: checksWithLane(catalog, 1, ['C', 'J']), maxImpact: capImpact('intrusive', environment.maxImpact) },
        ],
      };
    case 'schedule':
      return {
        action: 'scan',
        lanes: [{ lane: 1, checks: checksWithLane(catalog, 1), maxImpact: capImpact('intrusive', environment.maxImpact) }],
      };
    case 'deploy':
      return {
        action: 'scan',
        lanes: [
          {
            lane: 2,
            checks: catalog.entries
              .filter((entry) => entry.lanes.some((profile) => profile.lane === 2 && profile.impact === 'read-only'))
              .map((entry) => entry.id),
            maxImpact: 'read-only',
          },
        ],
      };
    case 'new-environment':
    case 'promotion':
      return {
        action: 'scan',
        lanes: [{ lane: 2, checks: checksWithLane(catalog, 2), maxImpact: environment.maxImpact }],
      };
    case 'retest': {
      const finding = event.originalFinding;
      if (finding === undefined) return { reason: 'missing-original-finding' };
      const entry = catalog.entries.find((candidate) => candidate.id === finding.catalogId);
      const profile = entry?.lanes.find((candidate) => candidate.lane === finding.lane);
      if (entry === undefined || profile === undefined) return { reason: 'original-finding-not-available' };
      return {
        action: 'verify-hypothesis',
        lanes: [{ lane: finding.lane, checks: [entry.id], maxImpact: capImpact(profile.impact, environment.maxImpact) }],
      };
    }
    case 'teardown':
      return {
        action: 'confirm-hosts-answer',
        lanes: [{ lane: 2, checks: [], maxImpact: 'read-only' }],
      };
    case 'manual':
      return { reason: 'trigger-not-enabled' };
  }
}

export class TriggerPlanner {
  private readonly lastRunAt = new Map<string, number>();

  constructor(private readonly options: TriggerPlannerOptions) {}

  offer(event: TriggerEvent): TriggerDecision {
    const scope = this.options.scopeFile;
    const token = this.options.token;
    const environment = scope?.environments.find((candidate) => candidate.name === event.environment);
    if (scope === null || environment === undefined) return alertFor(event, 'unknown-environment');
    if (token === null || !token.selfScheduled) return alertFor(event, 'self-scheduled-not-granted');
    if (
      token.scopeFile === null ||
      token.scopeFile.digest !== sha256OfCanonical(scope) ||
      !token.scopeFile.environmentTags.every((tag) => environment.tags.includes(tag))
    ) {
      return alertFor(event, 'environment-not-covered');
    }
    if (!scope.triggers.includes(event.kind)) return alertFor(event, 'trigger-not-enabled');
    if (!scope.windows.some((window) => inWindow(new Date(event.at), window))) {
      return alertFor(event, 'outside-window');
    }
    if (!allowedForClass(event.kind, environment.class)) {
      return alertFor(event, 'trigger-not-allowed-for-environment');
    }
    const optIns = this.options.productionOptIns ?? [];
    if (
      environment.class === 'production' &&
      (event.kind === 'deploy' || event.kind === 'new-environment' || event.kind === 'promotion') &&
      !optIns.includes(environment.name)
    ) {
      return alertFor(event, 'production-not-opted-in');
    }

    const key = `${environment.name}\u0000${event.kind}`;
    const prior = this.lastRunAt.get(key);
    if (prior !== undefined && event.at - prior < DEBOUNCE_MS) {
      return { kind: 'merged', trigger: event.kind, environment: environment.name };
    }
    const work = planWork(event, environment, this.options.catalog);
    if ('reason' in work) return alertFor(event, work.reason);
    this.lastRunAt.set(key, event.at);
    return {
      kind: 'run',
      trigger: event.kind,
      environment: environment.name,
      action: work.action,
      lanes: work.lanes,
    };
  }
}

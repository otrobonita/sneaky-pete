// The canonical data model. Source of truth: specs/sneaky-pete-spec.md, section 2.

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

// ---- 2.1 Catalog ----

export type CatalogId = `SP-${string}`; // 'SP-01' through 'SP-50'
export type FamilyId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J';
export type Lane = 0 | 1 | 2;
export type EvidenceGrade = 'A' | 'B' | 'C';
export type ProofType = 'structural' | 'canary-read' | 'canary-write' | 'observation';
export type BuildStatus = 'not built' | 'built' | 'calibrated';
export type Impact = 'read-only' | 'canary-write' | 'intrusive';

export interface LaneProfile {
  lane: Lane;
  impact: Impact;
  maxRequestsPerSubject: number; // 0 in lane 0
}

export interface CatalogEntry {
  id: CatalogId;
  family: FamilyId;
  title: string;
  whyRulesMissIt: string;
  lanes: LaneProfile[]; // one per lane the entry runs in, in lane order
  evidence: EvidenceGrade;
  cwe: string[];
  owaspTop10_2025: string;
  mappingStatus: 'draft' | 'confirmed';
  references: string[];
  proofTypes: ProofType[];
  status: BuildStatus;
}

export interface Catalog {
  catalogVersion: string; // a date string
  entries: CatalogEntry[];
}

// ---- 2.2 Findings and proofs ----

export type FindingLabel = 'proven' | 'probable' | 'indicator';

export interface SourceLocation {
  file: string; // repository-relative, forward slashes
  startLine: number;
  endLine: number;
}

export type GuardKind =
  | 'authn'
  | 'ownership'
  | 'role'
  | 'tenant'
  | 'validation'
  | 'rate-limit'
  | 'csrf'
  | 'signature'
  | 'quota'
  | 'data-policy';

export interface PathStep {
  nodeId: string;
  location: SourceLocation | null;
}

export type Proof =
  | { kind: 'structural'; guardKind: GuardKind; defenseDepth: 0; path: PathStep[] }
  | { kind: 'canary-read'; canaryId: string; owner: string; intruder: string; responseEventIndex: number }
  | {
      kind: 'canary-write';
      canaryId: string;
      owner: string;
      intruder: string;
      beforeEventIndex: number;
      afterEventIndex: number;
    }
  | { kind: 'observation'; eventIndex: number; what: string };

export interface Finding {
  id: string; // SHA-256 of canonical({ catalogId, lane, subject, primaryLocation })
  catalogId: CatalogId;
  lane: Lane;
  label: FindingLabel;
  probability: number; // exactly 1 for 'proven'
  subject: string;
  primaryLocation: SourceLocation | null;
  proof: Proof | null; // required for 'proven'
  evidenceEventIndexes: number[];
  fixHint: string;
}

// ---- 2.3 Evidence events ----

export type EvidenceKind =
  | 'trigger-received'
  | 'run-started'
  | 'scope-checked'
  | 'file-read'
  | 'graph-built'
  | 'check-ran'
  | 'request-sent'
  | 'response-received'
  | 'request-refused'
  | 'canary-planted'
  | 'canary-removed'
  | 'finding-recorded'
  | 'alert-recorded'
  | 'run-finished';

export interface EvidenceEvent {
  index: number; // 0-based position in the chain
  kind: EvidenceKind;
  payload: Record<string, JsonValue>;
  hash: string; // lowercase hex SHA-256, see section 9.1
}

// ---- 2.4 Scope files and scope tokens ----

export type EnvironmentClass = 'local' | 'ephemeral' | 'staging' | 'production';
export type TriggerKind =
  | 'manual'
  | 'commit'
  | 'dependency-change'
  | 'deploy'
  | 'new-environment'
  | 'promotion'
  | 'identity-change'
  | 'agent-change'
  | 'schedule'
  | 'retest'
  | 'teardown';

export interface ScopeHost {
  scheme: 'https' | 'http';
  hostname: string;
  port: number;
}

export interface ScopeEnvironment {
  name: string;
  class: EnvironmentClass;
  hosts: ScopeHost[];
  tags: string[]; // 'test-ok' marks an environment a standing token may cover
  lanes: Lane[];
  maxImpact: Impact;
}

export interface RequestBudget {
  total: number;
  perSecond: number;
  burst: number;
}

export interface ScopeFile {
  version: 'sneaky-pete.scope.v1';
  service: string;
  environments: ScopeEnvironment[];
  excludedPaths: string[];
  budget: RequestBudget; // per run
  windows: { days: string[]; from: string; to: string; timeZone: string }[];
  triggers: TriggerKind[];
  contacts: { role: string; address: string }[];
  stopFile: string; // the kill switch, see section 5.7
}

export type ScopeTarget =
  | { kind: 'repository'; commit: string }
  | { kind: 'host'; scheme: 'https' | 'http'; hostname: string; port: number };

export type ControlProof =
  | { kind: 'dns-txt'; record: string; value: string }
  | { kind: 'well-known-file'; url: string; value: string };

export interface ScopeToken {
  version: 'sneaky-pete.token.v1';
  tokenId: string;
  issuedTo: { kind: 'person' | 'bot'; id: string };
  signedBy: { id: string; publicKey: string }; // Ed25519 public key, base64url
  country: string; // ISO 3166-1 alpha-2 of the target
  targets: ScopeTarget[];
  scopeFile: { digest: string; environmentTags: string[] } | null;
  selfScheduled: boolean;
  lanes: Lane[];
  families: FamilyId[];
  notBefore: string; // ISO 8601, UTC
  notAfter: string;
  requestBudget: RequestBudget;
  controlProof: ControlProof | null; // required when lanes includes 2
  signature: string; // Ed25519, base64url
}

// ---- 2.5 Jurisdiction packs ----

export interface JurisdictionPack {
  version: 'sneaky-pete.jurisdiction.v1';
  country: string;
  packVersion: string;
  reviewedBy: string; // the legal reviewer, or the literal 'unreviewed'
  lanesAllowed: Lane[];
  authorization: {
    requiredFields: string[];
    controlProofRequired: boolean;
    maxValidityDays: number;
  };
  evidenceRetentionDays: number;
  reporting: { duty: string; to: string; withinHours: number | null }[];
  notes: string[];
  sources: { title: string; url: string }[];
}

// ---- 2.6 Reports, hypotheses and verdicts ----

export interface CoverageRow {
  catalogId: CatalogId;
  lane: Lane;
  state: 'tested' | 'not tested' | 'cannot test';
  reason: string; // why not; for 'tested', what the check left out, or empty
}

export interface FamilyEstimate {
  family: FamilyId;
  found: number;
  recall: number | null;
  recallInterval: [number, number] | null;
  estimatedMissed: number | null;
}

export interface Trigger {
  kind: TriggerKind;
  source: string;
  environment: string | null;
}

export interface ContentStamp {
  catalogVersion: string;
  catalogDigest: string; // SHA-256 of the canonical catalog
  snapshots: { name: string; cutoff: string; ageDays: number; maxAgeDays: number }[];
  override: { reason: string; expires: string } | null;
}

export interface RunHeader {
  runId: string; // SHA-256 of canonical({ seed, now, repositoryCommit, trigger })
  mode: 'manual' | 'sneaky';
  trigger: Trigger;
  content: ContentStamp;
  seed: number;
  now: string; // the only clock value in the report
  lanes: Lane[];
  repositoryCommit: string | null;
  scopeTokenId: string | null;
  jurisdictionPack: { country: string; packVersion: string } | null;
  priors: 'uncalibrated' | 'measured'; // section 7.7
}

export interface RunSummary {
  proven: number;
  probable: number;
  indicators: number;
  notTested: number; // coverage rows whose state is not 'tested'
}

export interface RunReport {
  version: 'sneaky-pete.report.v1';
  run: RunHeader;
  summary: RunSummary;
  findings: Finding[]; // sorted by catalogId, then subject, then id
  coverage: CoverageRow[]; // one row per catalog entry and requested lane, in that order
  estimates: FamilyEstimate[]; // one per family, A to J
  fixSet: { findingIds: string[]; pathsClosed: number; pathsTotal: number } | null;
  evidence: EvidenceEvent[]; // the whole chain, in order (section 9.1)
  evidenceRoot: string; // the hash of the last event
  signature: string | null;
}

export interface Hypothesis {
  catalogId: CatalogId;
  lane: Lane;
  subject: string;
  location: SourceLocation | null;
}

export interface Verdict {
  verdict: 'proven' | 'refuted' | 'inconclusive';
  finding: Finding | null;
  reason: string;
}

// ---- 8 The calibration bench ----

export interface TwinManifest {
  version: 'sneaky-pete.twin.v1';
  catalogId: CatalogId;
  seed: number;
  variant: string; // which form of the flaw this seed plants
  subject: string; // the subject the finding must carry
  location: SourceLocation; // where the flaw is, in vulnerable/
  files: string[]; // the files that differ between the two trees
}

export interface RecallRow {
  catalogId: CatalogId;
  lane: Lane;
  seeded: number; // vulnerable twins of the entry, calibration seeds
  found: number; // of those, twins where the check reported the seeded flaw and nothing else
  recall: number;
  recallInterval: [number, number]; // 95% Wilson interval, section 7.5
  fixedTwins: number; // fixed twins of the entry
  findingsOnFixed: number; // of those, twins where the check reported anything
  falsePositiveRate: number;
  likelihoodRatio: number; // section 7.7
}

export interface RecallMatrix {
  version: 'sneaky-pete.recall.v1';
  catalogVersion: string;
  seeds: { from: number; to: number };
  rows: RecallRow[]; // sorted by catalogId, then lane
}

// ---- 4.3 The view a check gets of a repository ----

export interface RepositoryView {
  list(glob: string): string[]; // sorted
  read(file: string): string;
  history(file: string): string[]; // earlier contents, newest first
  readonly historyAvailable: boolean; // false when the reader cannot read history
  /** Files the reader left out by reason; readers that count them expose this. */
  readonly skipped?: {
    readonly binary: number;
    readonly tooLarge: number;
    readonly links: number;
    readonly ignored?: number;
    readonly invalidNames?: number;
  };
}

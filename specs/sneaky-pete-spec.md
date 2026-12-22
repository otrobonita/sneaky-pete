# Sneaky Pete — Technical Specification (`v0.1` draft)

> **Scope:** A deterministic pen-test for codebases, built around a catalog of 50 breach classes that survive lint, types, tests and review. Three lanes (read the repository, test a disposable local copy, test a live target), proofs instead of guesses, and one command contract for people and bots.
> **Domain boundary:** Static analysis over a security property graph, deterministic request probing, counted statistics, hashing and signatures. **No unseeded randomness, no network in lane 0.**
> **Status:** The foundation (`v0.1`) is built. Section 1.2 says what it holds. Of the acceptance bars in section 12, `SP-ACC-001` through `SP-ACC-007`, `SP-ACC-010`, `SP-ACC-012`, `SP-ACC-013`, `SP-ACC-014`, `SP-ACC-015`, `SP-ACC-016` and `SP-ACC-017` are `checked`; `SP-ACC-008`, `SP-ACC-009` and `SP-ACC-011` are `not run` after the 2026-12-22 review; the other 6 are `not built`. The 200 graph apps, the graph, the `nextjs-supabase` adapter, defense depth, the guard checks for families A and B and sibling surprise are built for Milestone 1, and all fifty entries have twin pairs. The lane 0 rules for families C, D, E, F, G, H, I and J are built too: all 49 entries with a lane 0 rule have one (SP-35 has no lane 0 rule). Everything else in this document is specified and not built. Defaults marked *pending calibration* are starting values, not measured ones.

This document is the canonical technical reference for [VISION.md](../VISION.md). Where the two disagree, this document is corrected first and the vision follows.

---

## 1. System Overview and Core Mechanics

Seven mechanics govern the engine.

1. **The catalog is the contract.** Exactly 50 entries, `SP-01` through `SP-50`, in ten families of five. Every check, fixture, finding and report row refers to a catalog entry. Nothing is reported outside the catalog.
2. **One graph for what should be there.** Framework adapters turn a repository into a security property graph of untrusted entries, guards, sinks and assets. Omissions are found as properties of paths in that graph, not as text patterns.
3. **Three lanes behind one gate.** Lane 0 reads. Lane 1 runs a disposable local copy. Lane 2 touches a live target. The scope gate decides which lanes may run, and no check can bypass it.
4. **Proof, probability or indicator.** A finding is `proven` by a structural path or a returned canary, `probable` with a calibrated probability, or an `indicator` that is listed apart and never counted.
5. **Calibration by seeded twins.** Every entry has pairs of synthetic apps, one with the flaw and one fixed. They measure recall, supply likelihood ratios and keep every formula checkable.
6. **Deterministic evidence, one contract.** The same inputs give a byte-identical report with a hash-chained evidence record. The CLI, the HTTP gateway and the MCP adapter are three transports for the same commands.
7. **Starting a test is a one-time cost.** Scope is written once per service in a scope file, a person signs one standing token, and events such as a commit, a deploy or a new environment start the right tier of tests on their own. In sneaky mode Sneaky Pete decides when to test and which lanes to run. It never decides where: it cannot widen the scope, and it never hides its traffic.

### 1.1 Repository layout

Parts marked *planned* do not exist yet. Section 1.2 says what the foundation built.

```text
Sneaky Pete/
  README.md  VISION.md  VERIFICATION.md  CONTINUE.md
  docs/                                     origin document, research reports, the first logo
  pete-character/                           images of Pete: the badges, the character sheets, a portrait
  specs/sneaky-pete-spec.md                 this document
  catalog/sneaky-pete-50.json               the 50 entries
  bench/recall-matrix.json                  counted recall for the built checks (section 8.4)
  content/manifest.json                     catalog and snapshot digests, cut-offs, expiry (planned)
  jurisdictions/se.json                     first jurisdiction pack (planned)
  mappings/regulatory.json                  framework links (planned)
  src/core/        types, canonical JSON, hashing, the seeded generator, formulas
  src/gate/        clock and kill switch; scope files, scope tokens, jurisdiction packs, token bucket (planned)
  src/repo/        repository readers (section 4.5)
  src/content/     loads the catalog and the recall matrix that ship with the engine
  src/planner/     triggers, tiers, environment registry (sneaky mode, planned)
  src/graph/       security property graph and stack adapters (partly built, see section 1.2)
  src/checks/      one module per catalog entry; three exist (section 3.2)
  src/oracles/     structural and canary proofs (planned)
  src/bench/       twin generator, graph-app generator and recall matrix; mutation operators (planned)
  src/report/      evidence ledger, the lane 0 scan, plain-language report; SARIF (planned)
  src/surfaces/    cli; http and mcp (planned)
  src/compliance/  the compliance check of section 11
  tests/
```

### 1.2 What the foundation builds (`v0.1`)

The foundation is the smallest slice that runs end to end: read a repository, check it, and write a report that can be reproduced byte for byte.

| Part | Built in `v0.1` | Not built |
| :--- | :--- | :--- |
| Catalog | All 50 entries as data, with lanes, impact, grades and draft mappings | Confirmed mappings (section 3.1) |
| Checks | Lane 0 checks for `SP-16`, `SP-41` and `SP-42` (section 3.2) | The other 47 entries; every lane 1 and lane 2 proof |
| Graph and oracles | Nothing | Sections 4.1 to 4.4 and section 6 |
| Gate | The clock, and the stop file in the repository | Scope files, tokens, jurisdiction packs, the request budget, sneaky mode |
| Bench | Twin pairs and the recall matrix for the three built entries | The other entries, graph seeds, mutation operators |
| Reports | The evidence chain, the JSON report and the plain-language report | SARIF, signatures, the fix set, family estimates, regulatory links, the content manifest |
| Surfaces | The CLI commands `catalog list`, `catalog show`, `scan` (lane 0), `bench generate`, `bench run` and `compliance` | Every other command; the HTTP gateway; the MCP adapter |
| Compliance | Every rule of section 11 | Release integrity (section 11.1) |

A lane 0 run of `v0.1` therefore tests 3 of the 50 entries. Its report says so in the coverage rows: 46 entries are `not tested` and one is `cannot test`.

---

## 2. Canonical Data Model (`src/core/types.ts`)

### 2.1 Catalog

```typescript
export type CatalogId = `SP-${string}`;   // 'SP-01' through 'SP-50'
export type FamilyId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J';
export type Lane = 0 | 1 | 2;
export type EvidenceGrade = 'A' | 'B' | 'C';
export type ProofType = 'structural' | 'canary-read' | 'canary-write' | 'observation';
export type BuildStatus = 'not built' | 'built' | 'calibrated';
export type Impact = 'read-only' | 'canary-write' | 'intrusive';

export interface LaneProfile {
  lane: Lane;
  impact: Impact;
  maxRequestsPerSubject: number;       // 0 in lane 0
}

export interface CatalogEntry {
  id: CatalogId;
  family: FamilyId;
  title: string;
  whyRulesMissIt: string;
  lanes: LaneProfile[];                // one per lane the entry runs in, in lane order
  evidence: EvidenceGrade;
  cwe: string[];                       // for example ['CWE-639']
  owaspTop10_2025: string;             // for example 'A01'
  mappingStatus: 'draft' | 'confirmed';
  references: string[];                // public references for the breach class
  proofTypes: ProofType[];
  status: BuildStatus;
}
```

`catalog/sneaky-pete-50.json` holds `{ catalogVersion, entries }`. `catalogVersion` is a date string. Changing any entry changes the version, and every report records the version and the digest it ran with (section 9.6).

Impact states what a check may do to its target, lane by lane:

- `read-only`: it reads and nothing else. Every lane 0 profile is read-only.
- `canary-write`: it writes only to objects Sneaky Pete created for the run.
- `intrusive`: it may change or delete other data, or put load on the target. Allowed in lane 1 only.

Self-scheduled runs (section 5.8) choose checks by impact. The `plan` command (section 10.1) multiplies `maxRequestsPerSubject` by the number of subjects to predict a run's requests before it starts.

`status` says how far an entry's checks have come:

- `not built`: no check exists for the entry.
- `built`: a check exists, is registered with the engine, and has a row in the recall matrix (section 8.4) counted on the entry's calibration twins.
- `calibrated`: the entry also meets its bar in section 12. For a lane 0 rule that is `SP-ACC-008`, which needs a confirmed mapping.

`proofTypes` lists the proofs the entry's oracles can give (section 6). It is empty for an entry whose rule reads text or configuration and has no lane 1 or lane 2 proof: such an entry can be `probable`, never `proven`. For an entry that is `not built`, the list is provisional and is settled when its check is built.

### 2.2 Findings and proofs

```typescript
export type FindingLabel = 'proven' | 'probable' | 'indicator';

export interface SourceLocation {
  file: string;                        // repository-relative, forward slashes
  startLine: number;
  endLine: number;
}

export interface PathStep {
  nodeId: string;                      // a node of the security property graph
  location: SourceLocation | null;
}

export type Proof =
  | { kind: 'structural'; guardKind: GuardKind; defenseDepth: 0; path: PathStep[] }
  | { kind: 'canary-read'; canaryId: string; owner: string; intruder: string; responseEventIndex: number }
  | { kind: 'canary-write'; canaryId: string; owner: string; intruder: string; beforeEventIndex: number; afterEventIndex: number }
  | { kind: 'observation'; eventIndex: number; what: string };

export interface Finding {
  id: string;                          // SHA-256 of canonical({ catalogId, lane, subject, primaryLocation })
  catalogId: CatalogId;
  lane: Lane;
  label: FindingLabel;
  probability: number;                 // exactly 1 for 'proven'
  subject: string;                     // stable name: route key, table, package, file
  primaryLocation: SourceLocation | null;
  proof: Proof | null;                 // required for 'proven'
  evidenceEventIndexes: number[];
  fixHint: string;
}
```

Label rules:

- `proven`: a proof is attached and `probability` is `1`.
- `probable`: no proof, and the fused probability (section 7.7) is at least `0.5` *(pending calibration)*.
- `indicator`: everything else. Indicators are listed in their own section and are excluded from totals, estimates and the fix set.

A finding never contains a secret. Secret values are reported as their first four characters followed by the SHA-256 of the full value, written `<first four>~sha256:<64 hex characters>`. The hash is fast and unsalted, so it hides only a value that cannot be guessed: a value in a provider key format, or a generated-looking value of at least 20 characters, the only values SP-16 reports. A check that reports a shorter or guessable secret, such as a password, must change this redaction first, because anyone with the report could try guesses against the hash.

### 2.3 Evidence events

```typescript
export type EvidenceKind =
  | 'trigger-received' | 'run-started' | 'scope-checked' | 'file-read' | 'graph-built' | 'check-ran'
  | 'request-sent' | 'response-received' | 'request-refused'
  | 'canary-planted' | 'canary-removed' | 'finding-recorded' | 'alert-recorded' | 'run-finished';

export interface EvidenceEvent {
  index: number;                       // 0-based position in the chain
  kind: EvidenceKind;
  payload: Record<string, JsonValue>;
  hash: string;                        // lowercase hex SHA-256, see section 9.1
}
```

### 2.4 Scope files and scope tokens

```typescript
export type EnvironmentClass = 'local' | 'ephemeral' | 'staging' | 'production';
export type TriggerKind =
  | 'manual' | 'commit' | 'dependency-change' | 'deploy' | 'new-environment' | 'promotion'
  | 'identity-change' | 'agent-change' | 'schedule' | 'retest' | 'teardown';

export interface ScopeEnvironment {
  name: string;                        // for example 'staging-eu'
  class: EnvironmentClass;
  hosts: { scheme: 'https' | 'http'; hostname: string; port: number }[];
  tags: string[];                      // 'test-ok' marks an environment a standing token may cover
  lanes: Lane[];
  maxImpact: Impact;                   // 'read-only' unless the owner opts in to more
}

export interface ScopeFile {
  version: 'sneaky-pete.scope.v1';
  service: string;
  environments: ScopeEnvironment[];
  excludedPaths: string[];             // URL paths no check may touch
  budget: { total: number; perSecond: number; burst: number };   // per run
  windows: { days: string[]; from: string; to: string; timeZone: string }[];
  triggers: TriggerKind[];             // events that may start a self-scheduled run
  contacts: { role: string; address: string }[];
  stopFile: string;                    // the kill switch, see section 5.7
}
```

The scope file lives in the target repository as `sneaky-pete.scope.json`. It is not signed: it states what the owner wants tested, and a scope token makes it binding. A token whose `scopeFile` is set covers exactly the environments of the scope file whose canonical JSON has that SHA-256 digest, and only those that carry every listed tag. Editing the scope file changes its digest, so the token stops covering it until a person signs a new one. `sneaky-pete init` (section 10.1) drafts a scope file from the repository, so writing one is a one-time cost.

```typescript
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
  signedBy: { id: string; publicKey: string };   // Ed25519 public key, base64url
  country: string;                               // ISO 3166-1 alpha-2 of the target
  targets: ScopeTarget[];
  scopeFile: { digest: string; environmentTags: string[] } | null;
  selfScheduled: boolean;                        // sneaky-mode runs may use it without a person starting each run
  lanes: Lane[];
  families: FamilyId[];
  notBefore: string;                             // ISO 8601, UTC
  notAfter: string;
  requestBudget: { total: number; perSecond: number; burst: number };
  controlProof: ControlProof | null;             // required when lanes includes 2
  signature: string;                             // Ed25519, base64url
}
```

### 2.5 Jurisdiction packs

```typescript
export interface JurisdictionPack {
  version: 'sneaky-pete.jurisdiction.v1';
  country: string;                     // ISO 3166-1 alpha-2
  packVersion: string;                 // date string
  reviewedBy: string;                  // the legal reviewer, or the literal 'unreviewed'
  lanesAllowed: Lane[];
  authorization: {
    requiredFields: string[];          // fields of ScopeToken that must be present and non-empty
    controlProofRequired: boolean;
    maxValidityDays: number;
  };
  evidenceRetentionDays: number;
  reporting: { duty: string; to: string; withinHours: number | null }[];
  notes: string[];
  sources: { title: string; url: string }[];
}
```

A pack whose `reviewedBy` is `unreviewed` can never allow lane 2, whatever `lanesAllowed` says.

### 2.6 Reports, hypotheses and verdicts

```typescript
export interface CoverageRow {
  catalogId: CatalogId;
  lane: Lane;
  state: 'tested' | 'not tested' | 'cannot test';
  reason: string;                      // why not; for 'tested', what the check left out, or empty
}

export interface FamilyEstimate {
  family: FamilyId;
  found: number;
  recall: number | null;               // null when the bench has no figure yet
  recallInterval: [number, number] | null;
  estimatedMissed: number | null;
}

export interface Trigger {
  kind: TriggerKind;
  source: string;                      // what reported the event: 'cli', a hook name, a schedule
  environment: string | null;          // a scope file environment name
}

export interface ContentStamp {
  catalogVersion: string;
  catalogDigest: string;               // SHA-256 of the canonical catalog
  snapshots: { name: string; cutoff: string; ageDays: number; maxAgeDays: number }[];
  override: { reason: string; expires: string } | null;
}

export interface RunReport {
  version: 'sneaky-pete.report.v1';
  run: {
    runId: string;                     // SHA-256 of canonical({ seed, now, repositoryCommit, trigger })
    mode: 'manual' | 'sneaky';
    trigger: Trigger;
    content: ContentStamp;
    seed: number;
    now: string;                       // the only clock value in the report
    lanes: Lane[];
    repositoryCommit: string | null;
    scopeTokenId: string | null;
    jurisdictionPack: { country: string; packVersion: string } | null;
    priors: 'uncalibrated' | 'measured';   // section 7.7
  };
  summary: { proven: number; probable: number; indicators: number; notTested: number };
  findings: Finding[];                 // sorted by catalogId, then subject, then id
  coverage: CoverageRow[];             // one row per catalog entry and requested lane, in that order
  estimates: FamilyEstimate[];         // one per family, A to J
  fixSet: { findingIds: string[]; pathsClosed: number; pathsTotal: number } | null;
  evidence: EvidenceEvent[];           // the whole chain, in order (section 9.1)
  evidenceRoot: string;                // the hash of the last event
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
  finding: Finding | null;             // present only for 'proven'
  reason: string;
}
```

### 2.7 Canonical JSON and determinism

- Canonical JSON follows RFC 8785 (JSON Canonicalization Scheme): UTF-8, object keys sorted, no insignificant whitespace, ECMAScript number formatting.
- Probabilities, recall values and intervals are rounded to six decimal places before serialization.
- Absent values are `null`. `undefined` never appears.
- Every list in a report has a specified order. Where no order is stated, items are sorted by their canonical JSON.
- The seed is an explicit input (default `0`). All randomness derives from it.
- The clock is an explicit input, `now` (default: the system clock, read once by the gate). It is recorded in `run.now` and used only to check token validity. No other clock value reaches core output. An explicit `now` must be a full date and time with a zone, and is recorded in UTC with millisecond precision.
- `summary.notTested` counts the coverage rows whose state is not `tested`.
- The same repository means the same files with the same bytes. A report records the hash of each file as it is on disk, so a checkout that converts line endings gives another report than one that does not. The findings are the same in both: their identifiers, subjects and line numbers do not depend on how the lines end (section 3.2).
- A report carries its whole evidence chain, so it can be checked with nothing but the report (section 9.1).

---

## 3. The Catalog Rules

One rule per entry. The **lane 0 rule** is what the check reads from the security property graph or from configuration. The **lane 1 or 2 proof** is what confirms it. Build order: `SP-16`, `SP-41` and `SP-42` in the foundation; lane 0 rules for families A and B in Milestone 1; all other lane 0 rules in Milestone 2; lane 1 proofs in Milestone 3; lane 2 proofs in Milestone 5.

Terms used below: *tainted* means derived from a request, a webhook body, stored user text or a model response. `δ` is defense depth for the named guard kind (section 7.1).

### A. Unguarded routes

| ID | Lane 0 rule | Lane 1 or 2 proof |
| :--- | :--- | :--- |
| `SP-01` | A route with a state-changing method or a server action where `δ(authn) = 0`. | Lane 1: a request with no identity changes a canary object. |
| `SP-02` | A read sink selects a record by a tainted identifier, `δ(ownership) = 0`, and no data policy covers the asset. | Lanes 1 and 2: user B's response contains user A's canary. |
| `SP-03` | As `SP-02`, for update and delete sinks. | Lane 1: A's canary object differs after B's request. |
| `SP-04` | A role condition appears only in client code, and the server route it calls has `δ(role) = 0`. | Lane 1: a low-privilege identity calls the route directly and reads or changes a canary. |
| `SP-05` | A guard that sits on no entry-to-sink path; a guard registered after the routes it should cover; a matcher that excludes a route its siblings include; or a sink whose only guard has placement `edge`. | Lane 1: removing the guard changes nothing, or a path variant outside the matcher reaches the handler. |

### B. Data layer and tenancy

| ID | Lane 0 rule | Lane 1 or 2 proof |
| :--- | :--- | :--- |
| `SP-06` | A migration creates a table that references a user identity or is classified as user data, and row-level security is never enabled for it. | Lanes 1 and 2: a query with the anonymous key returns a canary row. |
| `SP-07` | Row-level security is enabled, and a policy for a client role is constant true, never refers to the caller's identity, or lets an insert or update set another user's identity. | Lanes 1 and 2: B reads or changes A's canary row through the data API. |
| `SP-08` | A privileged database key is referenced in a module reachable from a client entry, or exposed through a public environment prefix. | Lane 2: a served asset contains a key whose locally decoded role claim is privileged. The key is never used. |
| `SP-09` | A bucket or rules file allows listing or writing without an identity. | Lane 2: a request with no identity lists the bucket or reads a canary object. |
| `SP-10` | A query on a table that has a tenant column, with `δ(tenant) = 0` and no data policy enforcing the tenant. | Lane 1: a user of tenant B reads tenant A's canary. |

### C. Identity and sessions

| ID | Lane 0 rule | Lane 1 or 2 proof |
| :--- | :--- | :--- |
| `SP-11` | A token is decoded without verification; the verifier does not pin its algorithms or skips expiry, audience or issuer; or the signing secret is a literal, a default or shorter than 32 bytes. | Lane 1: a token that is unsigned, or signed with the default secret, is accepted and returns a canary. |
| `SP-12` | Issued tokens have no expiry or one beyond the configured maximum; logout does not invalidate on the server; refresh tokens are not rotated. | Lane 1: a token still returns a canary after logout or after rotation. |
| `SP-13` | A reset token, verification token or public identifier comes from a non-cryptographic generator, a timestamp or a counter, or a reset token has no expiry. | Lane 1: the next token is predicted from observed ones on the local copy. |
| `SP-14` | A password reaches a fast or unsalted hash, or is stored as is; a cipher uses a fixed key, a fixed initialization vector or ECB mode. | None. Lane 0 only; the proof is the structural path. |
| `SP-15` | A cookie-authenticated state-changing route with `δ(csrf) = 0` and no same-site cookie; an OAuth flow without state or PKCE; a redirect target taken from the request without an allow-list. | Lane 1: a cross-site request changes a canary. Lane 2: a redirect to a `.invalid` host is reflected in the `Location` header. |

### D. Secrets and configuration

| ID | Lane 0 rule | Lane 1 or 2 proof |
| :--- | :--- | :--- |
| `SP-16` | A provider key format, or a high-entropy value assigned to a secret-like name, in the working tree or in git history. Files marked as synthetic fixtures are excluded. | None. Lane 0 only. |
| `SP-17` | A secret-like value in a variable with a public prefix, imported into client code, or present in a published source map. | Lane 2: a served asset contains the value's pattern. |
| `SP-18` | A debug flag on in production configuration, a verbose error handler, default credentials, or a seeded administrator account in a production migration. | Lane 2: an error response contains a stack trace, or a debug route answers. No login is attempted. |
| `SP-19` | A CORS configuration that allows credentials together with a wildcard or a reflected origin. | Lane 2: a request with `Origin: https://sneaky-pete-probe.invalid` is reflected with credentials allowed. |
| `SP-20` | No content security policy, transport security or content-type protection configured; cookies set without `HttpOnly`, `Secure` or `SameSite`; session tokens kept in browser local storage. | Lane 2: the response headers and cookies are read. |

### E. Injection and unsafe output

| ID | Lane 0 rule | Lane 1 or 2 proof |
| :--- | :--- | :--- |
| `SP-21` | Tainted data reaches an HTML sink without encoding. | Lane 1: a stored inert marker element comes back unescaped. The marker carries no script. |
| `SP-22` | Tainted data reaches a log call without line-break neutralization; secret-like or personal fields are logged; a login failure or a permission denial has no log call. | Lane 1: a canary containing a line break produces a forged line in the local log. |
| `SP-23` | Tainted data is concatenated or interpolated into a raw-query interface, or request JSON is passed as a query operator object. | Lane 1: a boolean-differential request returns a canary row. |
| `SP-24` | Tainted data reaches a shell call, a dynamic evaluation, an unsafe deserializer or a recursive object merge. | Lane 1: an inert marker command writes a canary file inside the sandbox. |
| `SP-25` | A tainted path reaches a file interface without normalization and a prefix check; an upload handler has no type or size limit, or stores under the web root with the caller's file name. | Lane 1: a canary file outside the intended directory is read. |

### F. Trust boundary

| ID | Lane 0 rule | Lane 1 or 2 proof |
| :--- | :--- | :--- |
| `SP-26` | The address of an outbound request is tainted, with no allow-list on the path. | Lane 1: a canary listener inside the sandbox receives the request. |
| `SP-27` | A webhook route uses its body before any signature verification call. | Lane 1: an unsigned forged event changes a canary. |
| `SP-28` | The server uses a price, total, quantity, discount or role from the request where an authoritative server value exists. | Lane 1: an altered value is accepted and stored. |
| `SP-29` | A handler casts or asserts the request body to a type with no runtime schema parse on the path (`δ(validation) = 0`). | Lane 1: a wrongly typed payload reaches the sink. |
| `SP-30` | The whole request body is passed to a create or update on a model that has privileged fields; or a response returns a whole record that has sensitive fields. | Lane 1: a privileged field set by the caller is stored, or a canary sensitive field appears in the response. |

### G. Resources and failure handling

| ID | Lane 0 rule | Lane 1 or 2 proof |
| :--- | :--- | :--- |
| `SP-31` | A login, reset, verification or one-time-code route with `δ(rate-limit) = 0`. | Lane 1: 20 attempts in a row are all processed with no throttle response *(count pending calibration)*. |
| `SP-32` | A route that calls a costly operation (model API, message sending, export, media processing) with no quota guard per identity. | Lane 1: a budgeted run of repeat calls is all processed. |
| `SP-33` | A list endpoint with no maximum page size; a body parser with no size limit; a query interface with no depth limit; a regular expression with nested repetition applied to tainted data. | Lane 1: an oversized request of bounded size is accepted. |
| `SP-34` | A catch block around a guard that continues as success; a guard that returns allow on an exception; a default branch that allows. | Lane 1: with the guard's dependency made unavailable in the sandbox, the request returns a canary. |
| `SP-35` | None in version 1. | Lane 1: parallel requests on a canary balance, quantity or coupon exceed the allowed total. |

### H. Supply chain and delivery

| ID | Lane 0 rule | Lane 1 or 2 proof |
| :--- | :--- | :--- |
| `SP-36` | A dependency name absent from the dated registry snapshot; or within a small edit distance of a far more popular package and published recently. | None. Lane 0 only. |
| `SP-37` | A dependency version with a vulnerability whose exploitation probability (section 7.8) is at or above the threshold and whose vulnerable symbol is reachable from an entry. | None. Lane 0 only. |
| `SP-38` | No lockfile; unpinned direct dependencies in a deployable app; install scripts allowed; a build that downloads and runs a remote script. | None. Lane 0 only. |
| `SP-39` | A workflow action referenced by a movable tag; a workflow triggered by an outside pull request that checks out the proposed code with secrets available; missing or write-all token permissions. | None. Lane 0 only. |
| `SP-40` | A container that runs as root; an unpinned base image; network ingress open to all addresses on an administration or database port; an access policy with wildcard action and resource. | None. Lane 0 only. |

### I. Agent residue

| ID | Lane 0 rule | Lane 1 or 2 proof |
| :--- | :--- | :--- |
| `SP-41` | Certificate verification disabled in code, configuration or a script flag; world-writable permission changes; host-key checking disabled; commit hooks skipped in a script. | None. Lane 0 only. |
| `SP-42` | A pipeline step for tests, lint or scanning that is allowed to fail or forced to succeed; security-related tests skipped; security lint rules switched off; type checks suppressed around validation. | None. Lane 0 only. |
| `SP-43` | An environment flag that opens an allow branch reachable in a production build; a mock identity provider importable from a production entry; test or debug routes not excluded from the production build. | Lane 1: the route or the bypass answers on a production-mode local copy. |
| `SP-44` | A guard whose every path returns allow; a commented-out check beside a guard name; a validator that checks nothing. | Lane 1: removing the guard changes no response. |
| `SP-45` | A secret in an agent or MCP configuration file; invisible or bidirectional Unicode in an agent instruction file; an instruction that tells agents to disable checks. | None. Lane 0 only. |

### J. AI features inside the app

Lane 1 proofs in this family use a deterministic stub in place of the model provider, so a proof can be repeated.

| ID | Lane 0 rule | Lane 1 or 2 proof |
| :--- | :--- | :--- |
| `SP-46` | A model response reaches a query, shell, HTML or evaluation sink without validation. | Lane 1: a canary payload returned by the stub reaches the sink. |
| `SP-47` | Untrusted content is placed into a prompt in a call that has tools with side effects and no approval step. | Lane 1: the stub follows an instruction embedded in the content, and a tool changes a canary. |
| `SP-48` | An MCP server or tool endpoint with `δ(authn) = 0`, or a tool with side effects and no scope check. | Lane 1: a call with no identity succeeds. Lane 2: a tool listing with no identity succeeds. No tool is called in lane 2. |
| `SP-49` | A model provider key or a system prompt in client-reachable code or under a public environment prefix. | Lane 2: a served asset contains it. |
| `SP-50` | A retrieval query with no per-user or per-tenant filter on a store that holds several users' content. | Lane 1: B's query returns A's canary document. |

### 3.1 Mapping status

The CWE and OWASP Top 10:2025 mappings in the vision are carried into `catalog/sneaky-pete-50.json`. They were confirmed against the official pages on 2026-12-21; [docs/mapping-confirmation.md](../docs/mapping-confirmation.md) records the names and the change of SP-12 from the deprecated CWE-613 to CWE-1463 and CWE-1464. Every entry has `mappingStatus: 'confirmed'`.

### 3.2 The foundation rules in detail

The three foundation rules read text and configuration, not the graph. Each is a fixed list of patterns held in its module under `src/checks/`. A pattern list is content: changing it changes the check, and the recall matrix (section 8.4) must be counted again. None of the three gives a proof (section 6.6), so their findings are `probable` or `indicator`.

**What the three rules share**

- A file that carries the synthetic-fixture marker (section 8.1) is left out, and the check names it in its `check-ran` event.
- Generated files are left out: lockfiles, minified bundles and source maps.
- A line ends at a line feed, at a carriage return, at the pair of both, or at one of the two Unicode line separators (U+2028 and U+2029). Line numbers are counted the same way, so a tool that counts only line feeds gives another number for a file that uses the other breaks. Some languages end a comment at each of these breaks. A check that knew only the line feed would let a file hide a line behind the comment before it.
- A finding's `subject` is `<file>#<detector>`, followed by `:<redacted value>` when the finding is about a value. `<detector>` is the name of the pattern group that fired, listed below. A value found only in git history has the detector prefix `history.` and no location.
- A finding's `fixHint` says what was read and what to do, in two sentences.
- A finding's `evidenceEventIndexes` names the `file-read` event of its file and the `check-ran` event of its check.

**`SP-16`: secret in source or in git history**

Reads every file that is not generated, documentation included, and every earlier version that `RepositoryView.history` returns.

| Detector | Fires on |
| :--- | :--- |
| `provider-key.<format>` | A value in the published format of a provider's key. The formats are named for what they unlock: `cloud-access-key`, `code-host-token`, `payment-secret-key`, `chat-token`, `cloud-api-key`, `mail-api-key`, `registry-token`, `model-provider-key`, and `private-key-block` for a private key block that is followed by at least 40 characters of key material. |
| `high-entropy-assignment` | A value assigned to a secret-like name, when the value looks generated: 20 to 1,024 characters from the usual key alphabet, at least one letter and one digit, and a Shannon entropy of at least 3.5 bits per character, or 3.0 for hexadecimal values of 32 characters or more *(pending calibration)*. |

A name is secret-like when its words include `secret`, `password`, `token`, `credential` or a key phrase such as `api key` or `private key`. Three kinds of name hold such a word and are not secret-like:

- A name that ends in a word for something else: `id`, `name`, `url`, `header`, `length` and the like. A record about a secret belongs here: `passwordLastUsed`, `token_created_at` and `secret_namespace` end in `used`, `at` and `namespace`.
- A name that contains `public`, `publishable`, `example`, `sample`, `dummy`, `fake` or `mock`.
- A token that only says where a listing goes on: `next token`, `continuation token`, `page token` and `pagination token`. Such a token unlocks nothing. The pair takes away the word it ends in and no other, so `apiKeyPageToken` is still secret-like, by its first two words. A pair that can also name a credential is not on the list: a `change token` confirms a new e-mail address in a sign-in system, and a `sync token` can be the key to a sync service. Both stay secret-like, also where an API uses them for the state of a listing.

A value is not reported when it says it is a placeholder (`example`, `changeme`, `your`, `test` and the like), when a public standard prints it as an example (the three example tokens of the OAuth 2.0 specification, RFC 6749), when it is a path, an address or a date and time, or when more than half of it is plain words. A value that matches a provider format is reported once, under that format.

A line longer than 2,000 characters is read for provider formats only. Such a line is generated, and its assignments are not read.

**`SP-41`: verification switched off and left off**

Reads code, configuration and scripts. Documentation and test code are not read, and comments are removed before matching.

| Detector | Fires on |
| :--- | :--- |
| `tls-verification-off.code` | Certificate verification disabled in a client or socket option. |
| `tls-verification-off.config` | The same in an environment variable, a package manager setting or a tool setting. |
| `tls-verification-off.flag` | A download, package or cluster command run with a flag that skips certificate verification. |
| `world-writable` | A permission change that lets every user write: an octal mode whose last digit grants write, a symbolic mode that grants write to others or to all, or a file mask of zero. |
| `host-key-checking-off` | Host-key checking disabled for a remote shell, in an option, a configuration line or a client library call. |
| `commit-hooks-skipped` | A commit, push or merge command that skips its hooks, or a setting that turns the hook runner off. |

A setting is a name and a value on one line. The name may be quoted or stand in brackets: `"rejectUnauthorized": false` in a JSON file and `options["rejectUnauthorized"] = false` in code are read like `rejectUnauthorized: false`. In configuration the value may be quoted. In code it may not, because a quoted `"false"` is a true value there. Four things look like a setting or a permission change and are none:

- **An operand.** A name between the question mark and the colon of a conditional expression is read, not set. `secure ? options.rejectUnauthorized : false` sets nothing.
- **A comparison.** A constant that is compared with a setting reads it. `if context.verify_mode == ssl.CERT_NONE` sets nothing. An assignment or an argument does.
- **A mask.** A mode that is one side of a bitwise "and", or that a name is subtracted from, takes rights away and grants none: `mode & 0o777` and `0o777 - umask`.
- **A text about modes.** A mode that is followed by an opening parenthesis, as in `chmod 777 (a=rwx)`, stands in a text that explains modes. A command cannot go on that way.

Each of the four was a false alarm in the first scan of real code, and the quoted name was a way of writing a setting that the patterns had never matched (section 8.5).

**`SP-42`: quality gates that cannot fail**

A *gate command* is a command line that runs a test, lint, type-check or scan tool. The list of gate words is held in `src/checks/sp42.ts`. The file test built into the shell is not a gate, although it is spelled like one.

| Detector | Fires on |
| :--- | :--- |
| `gate-allowed-to-fail` | A step or a job of a pipeline file that is set to continue after an error, when the step or job runs a gate command, calls a gate action, or runs a command under a name that marks it as a gate. A step that only uploads results is not a gate. |
| `gate-forced-to-succeed` | A gate command followed by an "or" branch that always succeeds, or run with a flag that makes the tool exit with zero. Read in pipeline files, shell scripts, make files, container files and package script entries. |
| `security-test-skipped` | A test that is switched off and whose title, name or file name is about security: sign-in, permissions, tokens, sessions, tenants, injection and the like. Read in JavaScript, TypeScript and Python tests in `v0.1`. |
| `security-lint-off` | An inline directive or a configuration entry that turns a security lint rule off, or a marker that tells a scanner to stay quiet about a line. Test code is not read. |
| `type-check-suppressed` | A directive that silences the type checker, or a cast to the unchecked type, on a line that names validation, sanitizing, verification, authorization, authentication or permissions. A Python import line is not read: there the directive says that a module comes without type information, and no check of input is silenced. Test code is not read. |

**What `v0.1` leaves out**

- `SP-42` reads one line at a time, apart from pipeline steps and jobs. A gate that is forced to succeed across several lines, such as a script that turns error handling off before the command, is not found.
- `SP-41` reads one line at a time as well. A name and its value on two lines are not found, as when a container manifest writes `name:` on one line and `value:` on the next. For the same reason the check cannot see what a line belongs to: `verify=False` is reported whether it is an argument of an HTTP client or of a numeric routine (section 8.5).
- Pipeline files are read as indented lines. They are not parsed as YAML. A step that is written in flow style, such as `- { run: npm test, continue-on-error: true }`, a setting that arrives through an anchor or a merge key, and a file that is included from another are not understood.
- Skipped tests are found in three languages only.
- Text is matched as it is written. A flaw that is spelled with look-alike or invisible characters, or that is put together from parts when the code runs, is not found.
- Every threshold and word list above is a starting value *(pending calibration)*. Recall on the twins is an upper bound for recall on real code (section 8.5).

---

## 4. The Security Property Graph (`src/graph/`, partly built, see section 1.2)

### 4.1 Nodes and edges

```typescript
export type NodeKind = 'entry' | 'handler' | 'guard' | 'sink' | 'asset';
export type GuardKind =
  | 'authn' | 'ownership' | 'role' | 'tenant' | 'validation'
  | 'rate-limit' | 'csrf' | 'signature' | 'quota' | 'data-policy';
export type GuardPlacement = 'edge' | 'handler' | 'data';
export type SinkKind =
  | 'read' | 'write' | 'delete' | 'raw-query' | 'html' | 'shell' | 'eval'
  | 'deserialize' | 'file' | 'outbound' | 'log' | 'model-call' | 'tool-call';

export interface GraphNode {
  id: string;                          // stable, see 4.2
  kind: NodeKind;
  guardKind?: GuardKind;
  guardPlacement?: GuardPlacement;
  enforces?: GuardKind[];              // a data-policy guard: the kinds the policy enforces
  policy?: {                           // a data-policy guard: what it matches
    command: 'select' | 'insert' | 'update' | 'delete' | 'all';
    roles: string[];
    using: string | null;
    withCheck: string | null;
  };
  sinkKind?: SinkKind;
  untrusted?: boolean;                 // entries only
  location: SourceLocation | null;
  rowLevelSecurity?: boolean;          // an asset
  tenantColumn?: string | null;        // an asset
  userColumn?: string | null;          // an asset
}

export type EdgeKind = 'flows-to' | 'reads' | 'writes' | 'protects';

export interface GraphEdge { from: string; to: string; kind: EdgeKind; }
```

- `flows-to` runs in the direction a request travels: entry, guards and handlers in order, then sink.
- `reads` and `writes` join a sink to an asset.
- `protects` joins a data-level guard (a row-level security policy) to an asset. A path to that asset counts the policy as one guard of the kinds it enforces.
- A data-policy guard has `guardKind: 'data-policy'`, placement `data` and the kinds the policy enforces in `enforces`. Its `protects` edge joins it to the asset.

### 4.2 Stable node identifiers

| Kind | Form | Example |
| :--- | :--- | :--- |
| entry | `entry:<METHOD> <route pattern>` | `entry:DELETE /api/orders/[id]` |
| guard | `guard:<file>#<symbol>` | `guard:src/lib/auth.ts#requireUser` |
| handler | `handler:<file>#<symbol>` | `handler:src/app/api/orders/[id]/route.ts#DELETE` |
| sink | `sink:<file>:<line>` | `sink:src/app/api/orders/[id]/route.ts:42` |
| asset | `asset:<type>:<name>` | `asset:table:public.orders` |

A data-policy guard uses its policy name as the symbol: `guard:<file>#<policy name>`.

### 4.3 Stack adapters

```typescript
export interface RepositoryView {
  list(glob: string): string[];        // sorted
  read(file: string): string;
  history(file: string): string[];     // earlier contents, newest first
  readonly historyAvailable: boolean;  // false when the reader cannot read history
}

export interface StackAdapter {
  id: string;                          // 'nextjs-supabase'
  detect(repo: RepositoryView): boolean;
  extract(repo: RepositoryView): { nodes: GraphNode[]; edges: GraphEdge[] };
}
```

`RepositoryView` is the only way an adapter or a check reaches the repository. It cannot execute anything and has no network access.

The first adapter, `nextjs-supabase`, extracts:

- **Entries:** route handlers under the app router, API routes under the pages router, server actions, and webhook routes.
- **Guards:** the edge middleware with its matcher (placement `edge`); calls to session and user helpers inside handlers (placement `handler`); schema parse calls (kind `validation`); rate-limit helpers.
- **Sinks:** database client calls with their table and operation; raw-query interfaces; HTML sinks; shell, evaluation and file interfaces; outbound requests; log calls; model and tool calls.
- **Assets and data policies:** tables from SQL migrations, whether row-level security is enabled, and each policy with its role, command and expressions (placement `data`).
- **Client reachability:** which modules are reachable from a client component entry.
- **Key usage:** which database client is created with the anonymous key and which with the privileged key.

Later adapters (Express, FastAPI, Django, one older stack) emit the same node and edge kinds. Checks never read source text directly, only the graph and a small set of configuration readers. The three foundation rules are the exception: `SP-16`, `SP-41` and `SP-42` are text and configuration rules that need no graph, and they read files through `RepositoryView` (section 3.2).

**Decided for Milestone 4.** The four later adapters are Express (Node), FastAPI (Python), Django (Python) and Rails (Ruby; the older stack). Each stack has its own seeded app generator: seeds 1 to 20, one small app per seed with a manifest of its routes, guards and data policies. An adapter detects its stack from its own files and nothing else; it must recover every entry, guard and data policy the manifest names and add none. Each adapter must also pass the family A and B lane 0 recall on its own seeded twin pairs (`SP-ACC-017`).

The version built for Milestone 1 reads what the graph apps write: app-router route handlers, the middleware, handler guards, schema validation calls, rate-limit calls, Supabase table calls, and tables and policies from SQL migrations. Pages-router routes, server actions, webhook routes, the other sink kinds, client reachability and key usage are not read yet.

### 4.4 Sibling groups

Routes are siblings when they share the same parent path segment and touch the same asset. A group is used for sibling surprise only when it has at least four members besides the route in question. `src/graph/siblings.ts` computes the used groups from the graph: same parent path and a common asset, with at least five members. `siblingGroupFor` returns the group of one entry, or null when its group is too small.

### 4.5 Repository readers (`src/repo/`)

Two readers implement `RepositoryView`.

- **The directory reader** reads a folder on disk. It reads and nothing else: it follows no link, runs no program and opens no connection. It leaves out `.git/`, `node_modules/` and `.sneaky-pete/`, every path that a `.gitignore` file in the tree excludes unless the git index tracks the file, binary files (a zero byte in the first 8,192 bytes) and files larger than 2 MiB. Paths are repository-relative with forward slashes, sorted by UTF-16 code units. The content hash of a file is the SHA-256 of its bytes on disk.
- **The in-memory reader** holds a tree in memory. The bench and the tests use it, so fixtures never need to touch the disk.

**The git index.** The directory reader parses `$GIT_DIR/index` itself, with Node built-ins and no git program. It reads format versions 2, 3 and 4 of a SHA-1 repository: the 12-byte header, the entries, the extensions and the trailing SHA-1 checksum. A file the index lists is tracked, and a tracked file is always read, even when an ignore rule matches it. An untracked file still follows the ignore rules. Tracked files that an ignore rule matched are counted as `trackedIgnored` in the `files` object of the `run-finished` event, so the report shows what the reader took in anyway.

The same `files` object carries a `note` when an index exists but cannot be used: a signature or version this reader does not know, a checksum that does not match, a truncated or malformed index, a path git could not track, a split index or a sparse index. The scan then falls back to the ignore rules, and the note names the reason. A repository with no index file yet has no tracked files, so that is not a note. A split index and a sparse checkout are detected and named in the note, not read.

**The git history.** The directory reader walks the commits reachable from HEAD through the objects of the git directory, with Node built-ins and no git program. It reads loose objects and version 2 pack files, including the offset and reference delta encodings, and the commit, tree and blob formats. `history(file)` returns the distinct earlier contents of the path, newest first, from those commits; the working-tree content is not an earlier version. A version that is binary or larger than 2 MiB is left out, as in the working tree. Commits are ordered by their committer time, and equal times by object name. `historyAvailable` is false when no history can be read through the repository, as when there is no commit yet. A history that is incomplete because a commit object is missing, and a history that cannot be read at all, are named in a `historyNote` in the same `files` object, and the scan goes on.

The repository commit in a report is read from the files of the git directory. No git program is run. It is `null` when the folder is not the top of a git repository, or has no commit yet.

Limits in `v0.1`:

- The ignore rules cover the pattern language of `.gitignore` files in the tree, with two exceptions: POSIX character classes such as `[[:alpha:]]`, and a backslash inside a character class. A character class never matches a slash. A class whose range runs backwards, such as `[z-a]`, matches nothing, and it does not stop the scan: a pattern in the repository under test must never be able to do that.
- The global ignore file and `.git/info/exclude` are not read. The index reader reads a SHA-1 repository only; a SHA-256 repository falls back the way an unreadable index does. The history reader reads a SHA-1 repository, loose objects and version 2 pack files only; a version 1 pack index, an alternate object store and a replaced object are not read, and a shallow boundary is named as an incomplete history.
- History is read for the files that the working tree holds. A path that a later commit deleted is not listed by the reader, so the history of a deleted file is not searched.
- Files that are left out because they are binary, too large or links are counted in the `run-finished` event, not listed.
- A file or a folder that cannot be read stops the scan. The command exits with 2, names the path on standard error and writes no report, so one unreadable file prevents a scan of the whole folder. Leaving such a file out and naming it in the report is not built.

---

## 5. Lanes, the Scope Gate and Self-Scheduled Runs (`src/gate/`, `src/planner/`; partly built, see section 1.2)

### 5.1 What each lane may do

| Lane | Network | Execution of target code | Requests | Gate requirement |
| :--- | :--- | :--- | :--- | :--- |
| 0 | None | None | None | The repository path |
| 1 | Loopback only | Yes, inside the sandbox | Any, inside the request budget | Token with a `repository` target matching the commit |
| 2 | Only hosts named in the token | None | Reads, plus writes to Sneaky Pete's own canary objects | Token with `host` targets, a control proof, and a reviewed jurisdiction pack |

Lane 0 isolation is structural: modules under `src/checks/` and `src/graph/` may not import any network or process module, and the compliance check enforces this (section 11).

### 5.2 Token verification order

The gate runs these steps in order and stops at the first failure. Each failure has its own refusal code, recorded as a `scope-checked` evidence event. A lane 0 run needs no token, so only step 1 applies to it.

1. Check the kill switch (5.7). If it is set, nothing runs.
2. Parse and validate against the `sneaky-pete.token.v1` schema.
3. Verify the Ed25519 signature over the canonical JSON of the token with the `signature` field removed.
4. Look up `signedBy.publicKey` in the identities file. The signer must be registered as a person.
5. Check `notBefore <= now <= notAfter`.
6. Check that every requested lane is in `lanes` and every requested family is in `families`.
7. Check that every requested target matches a `targets` entry exactly, or is a host of an environment the token covers through `scopeFile`. A covered environment must also list the lane, and every check's impact must be within the environment's `maxImpact`.
8. For a self-scheduled run, check that `selfScheduled` is true and that `now` falls inside one of the scope file's windows.
9. Load the jurisdiction pack for `country`. No pack: lanes 1 and 0 may run, lane 2 is refused.
10. Check the requested lanes against the pack's `lanesAllowed`, the token against `authorization`, and `reviewedBy` for lane 2.
11. For lane 2, check the control proof (5.3).

**In `v0.1` the gate is step 1 only.** A lane 0 run checks the stop file in the repository (5.7) and starts. A request for lane 1 or lane 2 is refused with exit code 3, because steps 2 to 11 are not built. A refused run writes its reason to standard error and produces no report, so the refusal is not stored anywhere yet. Stored refusals arrive with the gate in Milestone 3.

### 5.3 Proof of control

For a host target, the signer publishes the value `base64url(SHA-256(tokenId ‖ signedBy.publicKey))` in one of two places:

- a DNS TXT record at `_sneaky-pete-challenge.<hostname>`, or
- a file at `https://<hostname>/.well-known/sneaky-pete-challenge.txt`.

The gate reads it once, before any other request to the host. This read is the only request lane 2 may send before the gate has passed.

### 5.4 Request budget

A token bucket with the smaller of the token's and the scope file's `perSecond` and `burst`, and a hard stop at the smaller `total`. It sits in the single outbound request function that every lane 1 and lane 2 check must use. A refused request is recorded as `request-refused` and the check receives a budget error. Checks cannot create their own connections.

Every request carries `User-Agent: sneaky-pete/<version> (run <runId>)` and a `Sneaky-Pete-Run: <runId>` header, so the target's operators can see and filter Sneaky Pete's traffic. Sneaky Pete never disguises its requests.

### 5.5 Identities

`sneaky-pete.identities.json` lists public keys with `kind: 'person' | 'bot'` and a display name. It is maintained by the owner of the installation. A bot can create an unsigned token and can run with a signed one. It cannot sign. This file is the owner's statement about who is a person; Sneaky Pete does not verify personhood (open question 3).

### 5.6 Test identities

Canary proofs need two identities, A and B.

- **Lane 1:** created by Sneaky Pete on the local copy, through a sign-up route or a seed command named in `sneaky-pete.config.json`.
- **Lane 2:** two test accounts made for this purpose, supplied by the owner as session material in the run configuration. Sneaky Pete never handles an account that belongs to a real user.

When an environment is created, the owner's environment script can call the seed command named in `sneaky-pete.config.json`, so both test identities exist from the first deploy and no run waits for accounts.

### 5.7 Kill switch

One stop file halts everything. The gate looks for it in two places: `.sneaky-pete/STOP` in the repository being tested, and the scope file's `stopFile`.

- While a stop file exists, no run starts, in any lane, manual or self-scheduled. The refusal is exit code 3.
- A running run checks again before every outbound request. Once the file appears, it sends no further request, records `request-refused` with the reason, and lists any canary it could not remove in the coverage section.
- Removing the file is the only way to resume. Nothing removes it automatically.

`v0.1` looks in the first place only. The scope file's `stopFile` is read once scope files are built (Milestone 3).

### 5.8 Self-scheduled runs (sneaky mode)

In sneaky mode Sneaky Pete decides when to test, and which tier to run, from the events it is told about. The owner decides where, once, in the scope file and the standing token. "Sneaky" means Sneaky Pete picks the moment. It never means hiding: every request identifies itself (5.4), and evidence and reports call these runs "self-scheduled".

Events reach Sneaky Pete through `sneaky-pete trigger <kind>` (section 10.1), called by a git hook, a pipeline step, a deploy script or a schedule. For each event, the planner picks a tier:

| Trigger | Environment class | What runs | Impact allowed |
| :--- | :--- | :--- | :--- |
| `commit` | any | Lane 0, every check | read-only |
| `dependency-change` | any | Lane 0, family H | read-only |
| `identity-change`, `agent-change` | any | Lane 0 for families C and J, then lane 1 for the same families on a local copy | up to intrusive, lane 1 only |
| `schedule` | local, ephemeral | Lane 1, every check | up to intrusive |
| `deploy` | staging; production only if opted in | Lane 2, checks whose lane 2 impact is read-only | read-only |
| `new-environment`, `promotion` | staging; production only if opted in | Lane 2, every lane 2 check | up to the environment's `maxImpact` |
| `retest` | the environment of the original finding | `verify-hypothesis` for that finding, in its lane | as the original check |
| `teardown` | the removed environment | Lane 2: confirm its hosts no longer answer | read-only |

Rules:

- **No widening.** A self-scheduled run uses only a token with `selfScheduled` set, and passes every gate step. An event for an environment the token does not cover, or outside every window, or for production without an opt-in, starts nothing: it records an alert for the next summary.
- **Debounce.** At most one run per environment and trigger kind inside the debounce window (section 7.11). Later events in the window are merged into the waiting run.
- **Budget.** The scope file's budget applies to each run. `sneaky-pete plan` shows what a tier would send before the owner enables it.
- **Summary.** After each self-scheduled run, `sneaky-pete sneaky status` holds what happened since the owner last looked (section 9.4). If the owner configures a notification command, Sneaky Pete runs it with the summary. Sneaky Pete sends no message itself.

### 5.9 Environment registry

The planner keeps a registry of known environments, `sneaky-pete.environments.json`, beside the scope file: each host with its environment name and a fingerprint, the SHA-256 of the canonical tuple of hostname, resolved address set and TLS certificate public key.

- A target whose hostname is not in the registry, or whose fingerprint changed, raises a `new-environment` event.
- If the token covers the new environment, the planner runs the `new-environment` tier, ideally before the host is announced publicly. If not, it records an alert and sends nothing.
- The owner can feed the registry a list of hostnames exported from their DNS provider. Sneaky Pete does not read DNS zones itself.

---

## 6. Proof Oracles (`src/oracles/`, planned)

### 6.1 Structural proof

A structural proof exists when the graph holds a path from an untrusted entry to a sink on which the required guard kind has `δ = 0`. The proof is that path, as an ordered list of `PathStep`. Required guard kinds per sink:

| Sink kind | Required guard kinds |
| :--- | :--- |
| `write`, `delete` | `authn`, and `ownership` or `tenant` or `data-policy` when the asset has an owner or tenant column |
| `read` | `ownership` or `tenant` or `data-policy` when the asset has an owner or tenant column |
| `raw-query`, `html`, `shell`, `eval`, `deserialize`, `file`, `outbound` | `validation` on every tainted input |
| `tool-call` | `authn`, and an approval step when the tool has side effects |

When several paths qualify, the reported path is the shortest, with ties broken by the canonical JSON of the path.

### 6.2 Canaries

A canary identifier is `sp-canary-` followed by the first 32 hex characters of `SHA-256(seed ‖ tokenId ‖ counter)`. Every canary Sneaky Pete plants is recorded (`canary-planted`) and removed at the end of the run (`canary-removed`). A lane 2 run that cannot remove a canary reports it in the coverage section.

Inert forms:

- **HTML marker:** an element with a `data-sp-canary` attribute and no script.
- **Command marker:** a command that only creates an empty file named after the canary inside the sandbox.
- **Outbound marker:** a loopback address served by a listener inside the sandbox.

### 6.3 The two-identity read test

For an object `o_A` owned by A that holds a canary, and `o_missing` that does not exist:

1. B requests `o_A`. If the response contains the canary, the finding is `proven`.
2. Otherwise B requests `o_missing`, and both responses are normalized by removing volatile headers and request identifiers.
3. If `NCD(response(o_A), response(o_missing)) <= 0.15` *(pending calibration)*, the result is clean.
4. Otherwise the result is an `indicator`: B can tell that A's object exists.

`NCD` uses DEFLATE at level 9 as the fixed compressor.

### 6.4 The two-identity write test

A's canary object is read by A, then B sends the write, then A reads it again. The finding is `proven` when the two reads differ in any field other than fields the app updates on every read. This test runs in lane 1, and in lane 2 only on canary objects Sneaky Pete created.

### 6.5 What is never proof

A status code, a response size, a timing difference or the absence of an error is never proof on its own. Each can raise a probability (section 7.7) and nothing more.

### 6.6 Observation proof

An observation proof is response content, read in lane 1 or lane 2, that shows the fact itself: a served asset that holds a privileged key (`SP-08`), a `Location` header that reflects a `.invalid` host (`SP-15`), a tool listing answered with no identity (`SP-48`). `eventIndex` names the `response-received` event that holds the content, and `what` states the fact in one sentence. The rule of 6.5 applies: the content must be the fact, not a sign of it.

A lane 0 rule that matches text or configuration gives no proof. Its findings are `probable` or `indicator`, with the probability of section 7.7. In lane 0 only a structural proof (6.1) makes a finding `proven`.

---

## 7. Formulas (normative)

One rule covers every formula: it is deterministic, it has an acceptance bar that checks it against seeded ground truth, and its result is reported next to the coverage rows that say what was not tested. Sneaky Pete never reduces a codebase to one score.

### 7.1 Defense depth

```text
δ_k(s) = min over all paths p from an untrusted entry to sink s
         of the number of distinct guard nodes of kind k on p
```

Computed by a 0-1 breadth-first search from a virtual source joined to every untrusted entry, in `src/graph/depth.ts`. A guard node of kind `k` has weight 1 and every other node has weight 0. Nodes are visited in order of identifier, so the result and the reported path are deterministic. A `protects` edge on the sink's asset adds 1 for the kinds the policy enforces: every distinct data-policy guard on the sink's asset that enforces `k` adds one, whether or not the path carries another guard of that kind. A sink that no untrusted entry reaches has depth infinity.

### 7.2 Sibling surprise

```text
surprise(r, k) = −log2( (n − c + 1) / (n + 2) )   bits
```

Route `r` has no guard of kind `k`. It has `n` siblings, and `c` of them carry such a guard. The flagging threshold is `3.0` bits, calibrated on seeds 1 to 20 of the graph apps. With that value, a route is flagged only when at least six siblings exist and all carry the guard, or more siblings exist and nearly all do.

### 7.3 Normalized compression distance

```text
NCD(x, y) = ( C(xy) − min(C(x), C(y)) ) / max(C(x), C(y))
```

`C` is the byte length after DEFLATE at level 9. `xy` is the two byte strings joined.

### 7.4 Security mutation score

```text
SMS = guard mutants that make at least one project test fail / all guard mutants
```

A guard mutant is the project with one guard changed by one operator from section 8.3. Mutants that do not compile are discarded and counted apart.

### 7.5 Seeded recall and estimated misses

```text
r_c       = seeded flaws of class c found / seeded flaws of class c
missed_c  = found_c × (1 − r_c) / r_c
```

The 95% Wilson interval for `r_c`, with `z = 1.96`, `p = r_c` and `n` seeded flaws:

```text
center = ( p + z²/(2n) ) / ( 1 + z²/n )
half   = z × sqrt( p(1 − p)/n + z²/(4n²) ) / ( 1 + z²/n )
```

The interval for `missed_c` is obtained by applying the formula at both ends of the recall interval. When `r_c = 0`, no estimate is given and the family is reported as `cannot test`.

Across detectors that are independent (lane 0 against lane 1), with `f1` findings seen by exactly one detector and `f2` by exactly two:

```text
N ≥ S_obs + f1² / (2 × f2)                    when f2 > 0
N ≥ S_obs + f1 × (f1 − 1) / 2                 when f2 = 0
```

### 7.6 Stopping rule

```text
P(new) = f1 / n
```

`n` is the number of probes sent for one check on one route, and `f1` is the number of distinct normalized responses seen exactly once. Probing stops when `P(new) < 0.05` *(pending calibration)* after at least 10 probes, or at 200 probes per check per route, or when the request budget is exhausted.

### 7.7 Evidence fusion

```text
logit(P) = logit(prior_c) + Σ log(LR_i)
LR_i     = P(detector i fires | real) / P(detector i fires | not real)
```

- Likelihood ratios are counted on the calibration seeds (section 8.2), with one added to every count so that no ratio is zero or infinite.
- Detectors are multiplied only when they come from different lanes. Within one lane, the largest ratio is used.
- `prior_c` depends on class and provenance (`agent-written`, `mixed`, `unknown`). Until the prevalence track produces measured base rates, every prior is `0.5`, and the report states that the priors are uncalibrated.
- Calibration is measured by the Brier score, `mean((P − outcome)²)`, on held-out seeds.

In lane 0 a check is one detector. It fires on a vulnerable twin when the check reports the seeded flaw and nothing else, and on a fixed twin when it reports anything. With `s` vulnerable twins of which `f` fired, and `t` fixed twins of which `g` fired:

```text
LR = ( (f + 1) / (s + 1) ) / ( (g + 1) / (t + 1) )
```

The ratio is stored per entry and lane in the recall matrix (section 8.4), and a scan reads it from there. With 20 of 20 and 0 of 20 the ratio is 21, so a lane 0 finding of that check has the probability `21/22 = 0.954545` at the uncalibrated prior. The run header records which priors were used (`run.priors`), and the plain-language report says so in words.

### 7.8 Exploitation probability for dependencies

```text
P_exploit(v) = max( EPSS(v), KEV(v), LEV(v, d0, dn) )
```

`EPSS(v)` is the EPSS score of v at the snapshot cutoff `dn` (the latest point at or before dn; 0 when there is none). `KEV(v)` is 1 when the vulnerability is on the known-exploited list and 0 otherwise. `LEV(v, d0, dn)` is the lower bound of NIST CSWP 41 (May 2025), section 4.1:

```text
LEV(v, d0, dn) >= 1 - product over di in dates(d0, dn, 30) of
                      (1 - epss(v, di) * weight(di, dn, 30))

dates(d0, dn, w)    d0, d0 + w, d0 + 2w, ... while the date is at most dn
datediff(di, dj)    the number of days between di and dj, inclusive
winsize(di, dn, w)  30 if datediff(di, dn) >= w, otherwise datediff(di, dn)
weight(di, dn, w)   winsize(di, dn, w) / w
```

`d0` is the first date on which an EPSS score exists for v; `dn` is the snapshot cutoff. All three terms come from one dated offline snapshot, and the report prints the snapshot date. The `SP-37` threshold is `0.10` *(pending calibration)*.

**The vulnerability snapshot (decided for Milestone 4).** `bench/vulnerability-snapshot.json` is JSON with version `sneaky-pete.vulnerability-snapshot.v1`: `{ version, cutoff, maxAgeDays, vulnerabilities: [{ id, knownExploited, epss: [{ date, score }] }] }`. Dates are `YYYY-MM-DD`, `score` is in [0, 1], and the cutoff is `dn`. The snapshot is read whole or not at all: a version it does not know, a malformed record or a score outside [0, 1] refuses the run. The package registry snapshot (`SP-36`) uses the same envelope shape with its own version, name, cutoff, maximum age and records; its records are not part of this milestone.

### 7.9 Minimum fix set

Build the attack-path graph: a source joined to every untrusted entry, a target joined from every asset, and one vertex per `proven` or `probable` finding on the paths between them. Split every finding vertex into an in-vertex and an out-vertex joined by an edge of capacity 1, give every other edge unlimited capacity, and compute a maximum flow with breadth-first augmenting paths visited in order of identifier. The saturated split edges on the source side of the residual graph are the minimum fix set.

For a budget of `k` fixes, pick greedily: at each step, the finding whose fix closes the largest weight of still-open paths, ties broken by finding identifier. Path weight is the largest finding probability on the path.

### 7.10 Evidence chain

See section 9.1.

### 7.11 Defaults pending calibration

| Value | Default | Set by |
| :--- | :--- | :--- |
| `probable` threshold | 0.5 | `SP-ACC-009` |
| Sibling surprise threshold | 3.0 bits | `SP-ACC-005` |
| NCD "same response" threshold | 0.15 | `SP-ACC-011` |
| Stopping rule threshold and minimum probes | 0.05 and 10 | `SP-ACC-014` |
| Probes per check per route | 200 | `SP-ACC-014` |
| Brute-force attempt count for `SP-31` | 20 | `SP-ACC-011` |
| `SP-37` exploitation threshold | 0.10 | `SP-ACC-016` |
| `maxRequestsPerSubject`, lane 1 | 200 | `SP-ACC-014` |
| `maxRequestsPerSubject`, lane 2 | 20 | `SP-ACC-020` |
| Maximum content age, vulnerability snapshot | 7 days | `SP-ACC-016` |
| Maximum content age, package registry snapshot | 30 days | `SP-ACC-016` |
| Debounce window for self-scheduled runs | 10 minutes | `SP-ACC-022` |

---

## 8. The Calibration Bench (`src/bench/`; partly built, see section 1.2)

### 8.1 Twin fixtures

A twin pair is two small synthetic apps generated from `(catalog entry, seed)`: `vulnerable/` holds exactly one seeded flaw, and `fixed/` is the same app without it. A manifest records the flaw's subject and location. The difference between the two trees is confined to the files the manifest names.

Each seed varies route names, file layout, guard style (edge, inline, helper), data access style, and decoys: safe code that resembles the flaw.

All fixture hostnames end in `.invalid`. Fixture secrets are generated from the seed and are valid for no provider.

Two markers keep fixtures apart from real code.

- **The file marker.** A file that carries the text `sneaky-pete:synthetic-fixture` within its first five lines is a synthetic fixture. Every check leaves it out and names it in its `check-ran` event, and the coverage row of the check counts it, so the exclusion is never silent. Generated twins do not carry the marker, because the checks must read them. Sneaky Pete's own generator and the tests that hold flawed lines do. The marker takes a file out of every check and anyone can add it, so it is also a way to hide a file from a scan. The plain-language report therefore lists the marked files by name (section 9.4) and asks the reader to check that each is a fixture.
- **The value marker.** Every fixture secret contains the text `SPFIXTURE`. The marker does not stop detection. It lets the compliance check (section 11) tell a fixture secret from a real one.

The foundation's twins are one small web service per seed, rendered twice from one plan: source files, a test file, a pipeline file, scripts, a container file and configuration. Each seed picks the form of the flaw, the names, the folder layout, the quoting style and the pipeline dialect. Every twin, vulnerable or fixed, also carries decoys for all three foundation rules: a placeholder secret, a random value under a name that is not secret-like, a comment that names the flaw, a step that is allowed to fail and is no gate, a skipped test that is not about security, and more of the same kind.

```typescript
export interface TwinManifest {
  version: 'sneaky-pete.twin.v1';
  catalogId: CatalogId;
  seed: number;
  variant: string;                     // which form of the flaw this seed plants
  subject: string;                     // the subject the finding must carry
  location: SourceLocation;            // where the flaw is, in vulnerable/
  files: string[];                     // the files that differ between the two trees
}
```

The generator states the expected subject and location on its own. It does not ask the check what it would report.

### 8.2 The corpus

- **Calibration seeds 1 to 20:** 20 pairs for each of the 50 entries, 1,000 pairs. Thresholds and likelihood ratios are set on these.
- **Held-out seeds 21 to 25:** 5 pairs per entry, 250 pairs. Used only to score calibration. Nothing is tuned on them.
- **Graph seeds 1 to 200:** 200 seeded apps for the first adapter, each with a manifest of every route, guard and data policy, used by Milestone 1.

Fixtures are generated on demand and are not committed. Regenerating from the same seed gives the same bytes.

The foundation generated the calibration and held-out pairs of its three entries, 75 pairs. The pairs of the other 47 entries arrived with step 2.1 (1,250 pairs in all), and the graph seeds with Milestone 1.

**The graph apps.** `src/bench/graph-apps.ts` generates graph seed `s` from the label `sneaky-pete.graph-app.v1:<s>`: a small Next.js app-router project with a Supabase migration. The app has collection routes, `[id]` routes, sibling routes under one parent path, guard helpers, a schema validation call, a rate-limit helper, optionally middleware, and row-level security policies. The manifest names every route, guard, data policy and table the generator wrote, and the seeded odd-one-out route of the sibling group (section 4.4):

```typescript
export interface GraphAppManifest {
  version: 'sneaky-pete.graph-app.v1';
  seed: number;
  routes: GraphAppRoute[];            // id: entry:<METHOD> <route pattern>
  guards: GraphAppGuard[];            // id: guard:<file>#<symbol>; kind and placement
  dataPolicies: GraphAppDataPolicy[]; // id: guard:<file>#<policy>; table, command, roles, expressions, enforces
  tables: GraphAppTable[];            // name, row-level security, tenant and user columns
  siblingSeed: GraphAppSiblingSeed;   // parent, asset, route, guardKind
}
```

Only seeds 1 to 200 exist. The same seed gives the same bytes. The tests demand that a manifest names every route, guard and data policy in the generated source, and nothing else.

### 8.3 Guard mutation operators

| Operator | Change |
| :--- | :--- |
| `remove` | The guard call is deleted. |
| `bypass` | The guard's body is replaced by one that always allows. |
| `reorder` | The guard is moved after the sink it protects. |
| `unwire` | The guard's registration is deleted and its definition kept. |

### 8.4 The recall matrix

`bench/recall-matrix.json` holds one row per catalog entry and lane: seeded count, found count, recall (the true-positive rate) with its Wilson interval, findings on fixed twins, and the false-positive rate on fixed twins. It is produced by `sneaky-pete bench run` and is the source for section 7.5.

Both rates are published per entry and per version, never merged into one "detection rate": a check that flags everything has a recall of 1 and is worthless. Each pair of twins is also a positive and a negative test that anyone can re-run on their own.

```typescript
export interface RecallRow {
  catalogId: CatalogId;
  lane: Lane;
  seeded: number;                      // vulnerable twins of the entry, calibration seeds
  found: number;                       // of those, twins where the check reported the seeded flaw and nothing else
  recall: number;
  recallInterval: [number, number];    // 95% Wilson interval, section 7.5
  fixedTwins: number;                  // fixed twins of the entry
  findingsOnFixed: number;             // of those, twins where the check reported anything
  falsePositiveRate: number;
  likelihoodRatio: number;             // section 7.7
}

export interface RecallMatrix {
  version: 'sneaky-pete.recall.v1';
  catalogVersion: string;
  seeds: { from: number; to: number };
  rows: RecallRow[];                   // sorted by catalogId, then lane
}
```

The matrix holds a row only for an entry whose check is built. It is committed, so that a scan does not have to run the bench, and a test fails when the committed file differs from a fresh count.

The matrix is content, and a scan fails closed on it. `scan` is refused with exit code 3 when the matrix is missing, is not valid, was counted for another catalog version, or has no row for a built check and the lane that runs. A matrix is valid when:

- `seeded` and `fixedTwins` are at least 1, `found` is at most `seeded`, and `findingsOnFixed` is at most `fixedTwins`.
- `recall`, `recallInterval`, `falsePositiveRate` and `likelihoodRatio` are the values that the four counts give by sections 7.5 and 7.7, rounded to six decimals. A ratio cannot be raised by hand: the engine derives the values of a row with one function, and checks every row it loads against the same function.
- The rows are sorted, with one row per entry and lane.

On 20 vulnerable and 20 fixed twins, a check that finds every seeded flaw and reports nothing on a fixed twin has a likelihood ratio of `(21/21) / (1/21) = 21`. With the uncalibrated prior of 0.5 that gives a probability of `21/22`, or 0.954545, for each of its findings. The number says how the check did on this project's own fixtures. It is not a measurement of how often such a finding is real in other code (section 8.5).

### 8.5 A stated limit

The fixtures are synthetic and written by the same project that writes the checks. Recall on them is an upper bound for recall on real code. The report says so wherever it prints an estimate (open question 4).

**What a first scan of real code showed.** On 2026-12-19 the three foundation checks were run once, by hand, on code that this project did not write: a package manager with its bundled libraries, and one language installation with the packages installed beside it. [VERIFICATION.md](../VERIFICATION.md) has the counts. The scan read files and changed nothing. It measured neither recall nor a false-positive rate: nobody knows what those folders hold, and the findings were read by the person who wrote the patterns. It did show two things that the twins could not.

- All four findings in the package manager were false, each for a reason that no decoy had tried: a name used as an operand, a mode used as a mask, and a made-up password in a README.
- A setting under a quoted name, the way every JSON file writes it, had never been matched. The twins never wrote one, because the same hand wrote the twins and the patterns.

Both became rules in section 3.2, each with a line that fires and a line that does not. A false alarm on real code is handled that way from now on: the line goes into the tests, and the rule into this document.

Some of what the scan reported is a correct match and still no flaw in that code. No pattern rule removes these classes, so a reader of a report should know them.

| Class | Example | Check |
| :--- | :--- | :--- |
| A made-up value in documentation or in example data | A README that shows a sign-in call, or the example file of an API description | `SP-16` |
| A key that is meant for tests or for browsers | A private key under a test folder, or an API key in a front-end bundle | `SP-16` |
| A library that implements a switch | The lines of a TLS or HTTP library that turn verification off for a caller who asks for it | `SP-41` |
| A word with another meaning | `verify=False` as an argument of a numeric routine, or of a function that reads a token without checking its signature | `SP-41` |
| A text that mentions a command | A package description that quotes a commit command with the flag that skips the hooks | `SP-41` |
| A library whose business is validation | Nearly every suppressed type check there stands on a line that names validation | `SP-42` |

This is why a lane 0 finding is `probable` and never `proven` (section 6.6). Turning the classes into measured rates needs code with known answers, which is open question 4.

---

## 9. Evidence Ledger and Reports (`src/report/`; partly built, see section 1.2)

### 9.1 The chain

```text
hash_0 = SHA-256( canonical(event_0 without hash) )
hash_i = SHA-256( hex(hash_(i−1)) ‖ canonical(event_i without hash) )
```

`hex` is the 64-character lowercase form, as UTF-8 bytes. Event 0 is always `run-started` and carries the run header. The last event is `run-finished`, and its hash is the report's `evidenceRoot`. The report is signed with Ed25519 over the canonical JSON of the report with `signature` set to `null`.

`sneaky-pete report verify` recomputes every hash and checks the signature. Any difference is an error naming the first event that does not match.

A `trigger-received` event follows `run-started` for each trigger the run answers: one for a manual run, several when the planner merged events into one run (5.8). The report holds the whole chain in `evidence`, so a reader needs nothing but the report to check it.

In `v0.1` the check exists as two functions, covered by tests. The `report verify` command and the signature are not built.

- The chain check recomputes every hash and names the first event that does not match.
- The report check runs the chain check and then compares everything outside the chain with it: the report version, the evidence root, the run header against event 0, each finding against its `finding-recorded` event, and the findings, the coverage rows, the summary, the family estimates and the fix set against the digests in `run-finished`. It refuses a report that carries a signature, because this version cannot check one.

Without a signature the chain shows that a report is consistent with itself. It does not show who wrote it: someone who changes a report can also compute a new chain. That is what the signature of Milestone 3 is for.

### 9.2 What is recorded

Every file read in lane 0 (path and content hash, not content), every request and response in lanes 1 and 2 (with secrets redacted by the rule in 2.2), every gate decision, every canary planted and removed, and every finding.

The chain of a lane 0 run, in order:

| Kind | How many | Payload |
| :--- | :--- | :--- |
| `run-started` | One | The run header, as in `RunReport.run` |
| `trigger-received` | One per trigger | The trigger |
| `scope-checked` | One | `lanes`, `decision` (`allowed`), and `steps`, the gate steps that ran |
| `file-read` | One per file, in path order | `file`, `sha256`, `bytes` |
| `check-ran` | One per built check and lane, in catalog order | `catalogId`, `lane`, `filesChecked`, `skippedOutOfScope`, `skippedSynthetic` (the files, by name), `historyRead`, `findings` |
| `finding-recorded` | One per finding, in report order | `findingId`, `catalogId`, `label`, and `digest`, the SHA-256 of the canonical finding |
| `run-finished` | One | `summary`, `findingsDigest`, `coverageDigest`, `estimatesDigest`, `fixSetDigest`, and `files`: how many were read and how many were left out as binary, too large or links |

Each digest is the SHA-256 of the canonical JSON of that part of the report. `fixSetDigest` is the digest of `null` while the fix set is not built. Every part of the report outside the chain is therefore covered by it.

No payload holds a path outside the repository, a host name or a clock value other than `run.now`.

### 9.3 SARIF 2.1.0

| SARIF field | Value |
| :--- | :--- |
| `tool.driver.name` | `sneaky-pete` |
| `tool.driver.rules[]` | One per catalog entry, `id` set to the catalog identifier |
| `result.ruleId` | The catalog identifier |
| `result.level` | `error` for `proven`, `warning` for `probable`, `note` for `indicator` |
| `result.partialFingerprints` | The finding identifier |
| `result.codeFlows` | The path of a structural proof |
| `result.properties` | `label`, `probability`, `lane`, `evidenceRoot` |

### 9.4 The plain-language report

Seven sections, in this order. Decision-critical facts never sit further down.

1. The verdict, in one short paragraph: how many proven and probable findings, the first fix, and how much was not tested.
2. What was tested, and what was not (the coverage rows), including any budget, time window, kill switch or stale content that cut the run short. Files that were left out because they carry the synthetic-fixture marker are listed by name, the first 20 of them, with the count of the rest.
3. Fix these first (the minimum fix set, with the paths each fix closes).
4. Findings by family, proven first.
5. What was probably missed (the family estimates and their intervals).
6. When a manual pen-test is needed (families with `cannot test`, a wide interval, or a high estimate).
7. The evidence root, the content stamp, and how to verify the report.

For self-scheduled runs, `sneaky-pete sneaky status` gives the summary since the owner last looked, in four parts: what triggered runs, new and fixed findings, requests spent against the budget, and decisions waiting, such as a new environment outside the scope.

Version 1 is written in English (open question 6).

**Pete presents the report** (planned, not built in `v0.1`). The plain-language report is written as Pete speaking: a former attacker who changed sides and now works for the owner. The voice is a frame, never a source of facts:

- Every count, finding, severity, path and fix comes from the JSON report. The voice adds no finding, drops none, and never makes one sound more or less serious than its status and probability say.
- The verdict, the coverage rows and the fix list stay plain. The voice may introduce a section and explain why a flaw matters to an attacker, nowhere else.
- The text comes from fixed templates, so the same report gives the same words, byte for byte. Nothing is generated at run time.
- The JSON report, SARIF and the evidence chain carry no voice.

### 9.5 Regulatory links

`mappings/regulatory.json` joins catalog families to clauses of NIS2, DORA, CRA, ISO/IEC 27001 and OWASP ASVS. It is versioned like the catalog. Every link is `draft` until the legal track confirms it, and the report prints the status beside each link.

The mapping also states plainly what Sneaky Pete does not satisfy. A Sneaky Pete report is not an approved scanning vendor's scan under PCI DSS, not threat-led penetration testing under DORA, and not the annual exploitation-attempting test that some frameworks require from an independent party.

### 9.6 Content currency

The catalog, the check modules and the offline snapshots are Sneaky Pete's content. Every content release has a manifest, `content/manifest.json`: the catalog version and digest, the digest of each check module, each snapshot's name, data cut-off and maximum age, and an expiry date. Every report copies the values that applied into `run.content`.

- A run with content past its maximum age fails closed with exit code 3, unless the caller gives an override with a written reason and an expiry date. The override is recorded in the report and the evidence ledger, and an expired override is refused.
- Content whose age cannot be read counts as stale.
- Each release re-signs the manifest even when no check changed, so a reader can tell "nothing new as of this date" apart from "the updates stopped".
- From Milestone 4, the report states the vulnerability snapshot's data cut-off and the share of known-exploited vulnerabilities it covers.

The manifest is signed by a different identity from the one that signs Sneaky Pete's releases (section 11.1).

### 9.7 Replay (after version 1)

A replay is a film of one run: the events of its evidence chain, played in order as an animation. The owner proposed it on 2026-12-19 as a module for after version 1. Nothing of it is built, and no acceptance bar covers it yet.

These rules follow from the rest of this document, and they hold whatever the replay is built with.

- **One input.** A replay reads a report and nothing else: not the repository, not the target and not the network. A report holds its whole chain (9.1), so that is enough. Where a film would need something the chain does not hold, the chain is what changes, in 9.2.
- **No new facts.** Every scene comes from an evidence event or from a part of the report that the chain covers. The replay runs the report check of 9.1 first and refuses a report that fails it.
- **The same disclosure as the report.** The film opens with the verdict. It shows what was not tested and which files were left out with the same weight as the findings (9.4). It cannot show a secret, because a finding holds none (2.2).
- **Order, not duration.** The chain holds the order of events and one clock value, `run.now` (9.2). A film can show what came after what. It cannot show how long anything took.
- **The same frames.** The same report and the same version of the replay give the same sequence of frames. An encoded video file depends on its encoder, and nothing is promised about its bytes.
- **Outside the engine.** A renderer needs packages, and the engine may depend on none (section 11). The replay is therefore a package of its own that reads report files.

Open question 12 holds what is undecided: the scene for each kind of event, the output formats and the tools.

---

## 10. The Command Contract (`src/surfaces/`; partly built, see section 1.2)

### 10.1 Commands

| Command | Input | Output | Lanes |
| :--- | :--- | :--- | :--- |
| `catalog list`, `catalog show` | Optional identifier | Catalog entries | None |
| `init` | Repository path | A draft `sneaky-pete.scope.json` for the owner to review | None |
| `plan` | The inputs of `scan` | The run contract: lanes, checks, predicted maximum requests, time window, and what will not be tested | None |
| `scan` | Repository path, lanes, seed, `now`, token path, configuration path | `RunReport` | 0, 1, 2 |
| `trigger` | An event: trigger kind, source, environment | The self-scheduled run it started, or why it started none | 0, 1, 2 |
| `sneaky status` | None | The summary since the owner last looked (section 9.4) | None |
| `findings` | A report, filters, and optionally a baseline report | `Finding[]`, or only the findings that are new since the baseline | None |
| `verify-hypothesis` | `Hypothesis`, and the inputs of `scan` | `Verdict` | 0, 1, 2 |
| `scope create` | Targets or a scope file with environment tags, lanes, families, window, budget, country, and whether self-scheduled runs may use it | Unsigned `ScopeToken` | None |
| `scope sign` | An unsigned token and a person's private key | Signed `ScopeToken` | None |
| `scope verify` | A token and `now` | The gate's decision and refusal code | None |
| `report render` | A report and a format (`sarif`, `plain`) | The rendered document | None |
| `report verify` | A report | Valid, or the first failing event | None |
| `bench generate`, `bench run` | Entries and seeds | Fixtures; the recall matrix | 0, 1 |
| `compliance` | None | Pass, or the list of violations | None |

The commands built in `v0.1`, with their flags:

| Command | Flags |
| :--- | :--- |
| `catalog list` | `--json` |
| `catalog show <id>` | `--json` |
| `scan [path]` | `--lane <n>` (default 0; only lane 0 runs), `--seed <n>` (default 0), `--now <time>`, `--json`. The path defaults to the current folder. |
| `bench generate` | `--entry <id>`, `--seed <n>`, `--out <folder>`, `--json`. Writes `vulnerable/`, `fixed/` and `manifest.json` into a new or empty folder. |
| `bench run` | `--out <file>` to write the recall matrix, `--json` |
| `compliance [path]` | `--json`. The path defaults to the current folder. |

### 10.2 Exit codes

| Code | Meaning |
| :--- | :--- |
| 0 | Completed, with no `proven` or `probable` finding |
| 1 | Completed, with at least one `proven` or `probable` finding |
| 2 | Usage or input error |
| 3 | Refused: by the scope gate, the kill switch, or stale content |
| 4 | Internal error |

Codes 0 and 1 are the result of `scan`. For a command that produces no findings, 0 means it completed. `compliance` exits with 1 when it lists a violation.

A command that is refused or fails writes its reason to standard error and nothing to standard output, so a caller that reads standard output never mistakes a refusal for a result.

### 10.3 Transports

- **CLI:** `sneaky-pete <command>` with flags. `--json` writes the canonical JSON output to standard output and nothing else. Progress goes to standard error, one line in words with an action, an item and a limit, for example `Checking 14 routes for missing owner checks · lane 0 · read-only`. There is no spinner. In `v0.1` a scan writes one such line per built check, such as `Checking 30 files for secrets in source · lane 0 · read-only`.
- **HTTP gateway:** `POST /v1/commands/<command>`, with the input as the JSON body and the output as the JSON response. Requests are stateless. Each is signed with the caller's Ed25519 key, which must be in the identities file.
- **MCP adapter:** targets the stateless MCP revision of 2026-07-28. One tool per command, named `sneaky_pete_<command>` with spaces as underscores, taking the same input. A long scan uses the Tasks extension and returns a task handle. Its evidence ledger is the event log a client rejoins by run ID, so a dropped connection loses nothing. A scan that needs a signed token the caller does not hold returns an input-required result asking for one.

The interface model in [docs/ui-research.md](../docs/ui-research.md) applies to every surface, including a future web interface: `plan` is the run contract, a person-signed token is the approval gate, the evidence ledger is the activity log, and `sneaky status` is the resumption summary.

**Parity rule:** for the same command and input, all three transports return byte-identical output.

### 10.4 `verify-hypothesis`

The caller names a catalog entry, a lane, a subject and optionally a location. Sneaky Pete runs only that entry's check and oracle on that subject.

- `proven`: the oracle produced a proof. The finding is returned.
- `refuted`: the check ran to completion and the oracle found the guard in place.
- `inconclusive`: the check could not run (subject not found, lane refused, budget exhausted), with the reason.

The same gate applies as for `scan`. A hypothesis never widens the scope.

---

## 11. Compliance and Audit Check (`npm run compliance:check`)

A static check of the repository itself. It fails on any of the following.

**The catalog**

- `catalog/sneaky-pete-50.json` does not hold exactly 50 entries, five per family, with identifiers `SP-01` to `SP-50`.
- The catalog file and the tables in `VISION.md` disagree on an identifier, title, lane, evidence grade, CWE or OWASP category.
- A catalog entry has a lane 0 profile that is not `read-only`, or an `intrusive` profile in lane 2.
- An entry's `status` does not match the code: an entry is `built` or `calibrated` exactly when a check for it is registered, and each such entry has a row in `bench/recall-matrix.json` for the catalog version in use.

**The code**

- The engine depends on a package outside the allow-list. A file under `src/` or `tests/` may import only modules built into the runtime and its own relative modules. A module loaded by a name that is put together when the code runs is a violation as well, because such a name cannot be read. `dependencies` in `package.json` is empty, and `devDependencies` holds only the compiler and the runtime's type definitions.
- A file under `src/` imports a network module or calls a network function. In `v0.1` no source file may. When lanes 1 and 2 are built, the rule narrows to the single outbound request function of section 5.4.
- A file under `src/` uses unseeded randomness, or reads the clock outside `src/gate/clock.ts`.
- A module under `src/checks/` or `src/graph/` imports a network, process or file-system module, or uses the process object, or reaches a module that does through its relative imports.
- A file under `src/` or `tests/` contains a value in a provider key format or a private key block that lacks the value marker of section 8.1.

**The documents**

- A required document is missing: `README.md`, `VISION.md`, `VERIFICATION.md`, `CONTINUE.md`, `specs/sneaky-pete-spec.md`.
- A status in `VERIFICATION.md` is not one of the words that document defines, or is `checked` for a bar whose command does not exist.
- Section 3 of this document does not hold one rule row for each of the 50 entries, in order. Section 12 and `VERIFICATION.md` do not hold the same 23 bars, in order.
- A source cited in `VISION.md` is not listed in its sources table, or a listed source is cited nowhere.
- A reference to a numbered section of this document or of the vision names a section that does not exist, or a relative link in one of the five required documents points to a file that does not exist. A reference points at the document it names, and otherwise at the vision when it stands in the vision and at this document when it stands anywhere else.
- One of the five required documents contains the single-character ellipsis, or a name the project no longer uses.

The check has 15 rules. Each has tests that make it fire on a changed copy of the repository, and tests for what it must let through.

The check reads text. It is a tripwire against drift, not a sandbox: it finds an import, a call or a key that is written out, and it does not find one that code hides behind another name. A bar in `VERIFICATION.md` counts as having a command when the command is an `npm run` script of `package.json` or a `sneaky-pete` command that the engine has, and the row does not call it planned. The check cannot tell whether the command was run or passed. That stays the duty of whoever sets a bar to `checked`.

### 11.1 Release integrity (before any public release)

A security tool is a prime target for supply-chain attacks, so Sneaky Pete's own pipeline is part of the product. Before the first public release, and only with the owner's approval:

- Releases are signed and carry build provenance from a protected release workflow that needs a person's approval. Tags are immutable, and the documentation tells users to pin by digest.
- The engine and the content (section 9.6) are signed by separate identities.
- The repository has a `SECURITY.md` and a public route for reporting vulnerabilities.
- From Milestone 2, Sneaky Pete's own lane 0 scan of its repository reports no proven or probable finding in families D, H and I.

Whether the owner counts as a manufacturer under the Cyber Resilience Act, with its 24-hour reporting duty, is a question for the legal track.

---

## 12. Acceptance Bars (`SP-ACC-001` through `SP-ACC-023`)

The fourteen bars `SP-ACC-001` through `SP-ACC-007`, `SP-ACC-010`, `SP-ACC-012`, `SP-ACC-013`, `SP-ACC-014`, `SP-ACC-015`, `SP-ACC-016` and `SP-ACC-017` are `checked`; `SP-ACC-008`, `SP-ACC-009` and `SP-ACC-011` are `not run` after the review. The other six are `not built`. The live status is kept in [VERIFICATION.md](../VERIFICATION.md).

| ID | Bar | Milestone |
| :--- | :--- | :--- |
| `SP-ACC-001` | Strict TypeScript compiles with zero errors. The catalog loads with exactly 50 entries. A lane 0 scan with `SP-16`, `SP-41` and `SP-42` finds the seeded flaw in each vulnerable twin and reports nothing on each fixed twin, for seeds 1 to 20. The report records the trigger, the catalog digest and its content stamp, and is byte-identical across 100 runs. | Foundation |
| `SP-ACC-002` | The compliance check of section 11 passes. | Foundation |
| `SP-ACC-003` | The `nextjs-supabase` adapter recovers 100% of the routes, guards and data policies listed in the manifests of graph seeds 1 to 200, and adds none that are not listed. | Milestone 1 |
| `SP-ACC-004` | Defense depth equals the value from exhaustive path enumeration for every sink and guard kind in graph seeds 1 to 200. | Milestone 1 |
| `SP-ACC-005` | With the calibrated threshold, sibling surprise flags every seeded odd-one-out route in the calibration seeds and no route in the fixed twins. | Milestone 1 |
| `SP-ACC-006` | For each of `SP-01` to `SP-10` in lane 0: recall of at least 0.90 on the vulnerable calibration twins, and zero findings on the fixed twins. | Milestone 1 |
| `SP-ACC-007` | The corpus of section 8.2 regenerates byte-identically, and every pair's difference is confined to the files its manifest names. | Milestone 2 |
| `SP-ACC-008` | For each of the 49 entries that have a lane 0 rule: recall of at least 0.90 on the calibration twins, zero findings on the fixed twins, a published Wilson interval, and a confirmed mapping. | Milestone 2 |
| `SP-ACC-009` | Evidence fusion scores a Brier score of at most 0.10 on held-out seeds 21 to 25. | Milestone 2 |
| `SP-ACC-010` | The calibration corpus is run through each reference tool from the origin document that reads a repository, and the per-entry results are published beside Sneaky Pete's. | Milestone 2 |
| `SP-ACC-011` | For every entry with a lane 1 proof, `SP-35` included: zero proofs on fixed twins and recall of at least 0.90 on vulnerable twins. The security mutation score is reproduced exactly on 50 seeded test suites with a known score. | Milestone 3 |
| `SP-ACC-012` | The gate refuses every one of 1,000 seeded tokens that are malformed, expired, out of scope, or signed by a bot, each with the expected refusal code, and accepts every one of 100 valid tokens. `jurisdictions/se.json` validates against the pack schema. | Milestone 3 |
| `SP-ACC-013` | For 100 seeded reports, changing any single byte of any evidence event makes `report verify` fail at that event. | Milestone 3 |
| `SP-ACC-014` | With the stopping rule on, no check sends more than 200 probes per route, total requests stay inside the token's budget, and recall is within 0.02 of recall with the rule off. With a stop file present, no run starts, and a running run sends no further request after its next gate check. | Milestone 3 |
| `SP-ACC-015` | The minimum fix set has the same size as the one found by exhaustive search on 200 seeded attack-path graphs of at most 20 findings, and the greedy choice closes at least `(1 − 1/e)` of the best weight for every budget. | Milestone 4 |
| `SP-ACC-016` | The estimated-miss interval contains the true seeded count in at least 90% of 200 seeded runs. Rendered SARIF validates against the 2.1.0 schema. Every report has a coverage row for each catalog entry and requested lane. `P_exploit` reproduces the reference values for a fixed sample of 50 vulnerabilities. Content past its maximum age fails closed unless an override with a reason and an unexpired date is given, and every report states its content age. | Milestone 4 |
| `SP-ACC-017` | Each new adapter (Express, FastAPI, Django, one older stack) passes `SP-ACC-003` and `SP-ACC-006` on its own seeded apps. | Milestone 4 |
| `SP-ACC-018` | For every command, the CLI, the HTTP gateway and the MCP adapter return byte-identical output for the same input. `verify-hypothesis` answers `proven` on every vulnerable twin and `refuted` on every fixed twin of the calibration seeds. | Milestone 5 |
| `SP-ACC-019` | In 1,000 seeded attempts, no bot identity starts lane 1 or lane 2 without a token signed by a registered person. | Milestone 5 |
| `SP-ACC-020` | Against an instrumented live fixture, lane 2 makes zero writes to any object it did not create, removes every canary it planted, and stays inside the request budget. | Milestone 5 |
| `SP-ACC-021` | Lane 2 refuses to start for every target country that has no jurisdiction pack, and for every pack marked `unreviewed`. | Milestone 5 |
| `SP-ACC-022` | For 200 seeded event sequences, self-scheduled runs choose exactly the lanes and checks that the tier table in section 5.8 names for each trigger and environment class, and start at most one run per environment and trigger inside the debounce window. | Milestone 5 |
| `SP-ACC-023` | For 1,000 seeded events on environments that are unknown, not covered by the token, outside every window, or production without an opt-in, a self-scheduled run sends zero requests and records an alert instead. | Milestone 5 |

---

## 13. Open Questions

These are undecided. Each is resolved in this document before the milestone that needs it.

1. **The lane 1 sandbox (decided for Milestone 3).** Lane 1 runs the target's local copy as a child process of the engine, bound to 127.0.0.1 on an ephemeral port, in a temporary copy outside the repository. The process gets no credentials and reaches only loopback. The engine stops it at the end of the run. A repository declares its start and seed commands in `sneaky-pete.config.json`. Container isolation is not part of version 1; a container may replace the child process later without changing the gate or the proof format.
2. **Dynamic reference tools (decided).** The tools that need a running target stay outside the acceptance bars; the repository-reading tool of Milestone 2 is the whole reference comparison. A comparison of the dynamic tools is left for a later decision.
3. **Person or bot.** The identities file is the owner's statement. Whether lane 2 should require a stronger proof that a person signed is undecided. Needed for Milestone 5.
4. **Real-code validation.** Synthetic twins give an upper bound on recall. Which real or third-party corpus is used to check that bound is undecided. Needed for Milestone 2. A first scan by hand is recorded in section 8.5. It gave rules and known classes of noise, and no rate.
5. **License and distribution.** The owner chose the MIT License on 2026-12-19 ([LICENSE.md](../LICENSE.md), with a notice in [LEGAL.md](../LEGAL.md)). Contribution terms are still open. Before that choice: [docs/open-by-heart.md](../docs/open-by-heart.md) recommends Apache-2.0 for the engine, MIT or Apache-2.0 for the checks, and contributions under a Developer Certificate of Origin without copyright assignment, so that the license cannot later be withdrawn. The owner decides, after the legal track's findings on supplying security tools.
6. **Report language.** Whether the plain-language report also ships in Swedish, the language of the origin document.
7. **A lane 0 rule for `SP-35`.** Race conditions have no static rule in version 1. Whether a read-then-write outside a transaction is a useful indicator is undecided.
8. **Taint tracking depth.** Whether family E follows data within a file or across files, and with which analysis. Needed for Milestone 2.
9. **Offline snapshots (decided for the vulnerability snapshot).** The vulnerability snapshot is `bench/vulnerability-snapshot.json`, version `sneaky-pete.vulnerability-snapshot.v1`, section 7.8: a cutoff, a maximum age and per-vulnerability known-exploited flag and dated EPSS points. The package registry snapshot (`SP-36`) uses the same envelope shape; its records are left open.
10. **Prior values.** Every prior is 0.5 until the prevalence track produces measured base rates. How that track collects them is undecided.
11. **Event sources.** Sections 2.4, 5.6 to 5.9 and 10.1 fold in [docs/the-triggers.md](../docs/the-triggers.md): a scope file per service, a standing token, tiers started by events, seeded test identities, an environment registry and a kill switch. Still open: how each deploy and pipeline system reports its events to `sneaky-pete trigger`, and in which format the owner exports hostnames for the environment registry. Needed for Milestone 5.
12. **The replay.** Section 9.7 says what a replay may read and what it must show. Still open: which scene each kind of evidence event gets, the output formats, and the tools. The owner's first suggestion is a framework that renders web pages to video frames, together with a 3D graphics library for the browser. No milestone of version 1 needs it.

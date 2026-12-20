# Sneaky Pete — Vision

**A deterministic pen-test for the breaches AI coding agents leave in code that passes every check.**

> **Why "Sneaky Pete"?** An attacker gets in through the one door nobody guarded, and a tester has to look for that door the same way. Sneaky Pete does, but only through doors the owner has opened for it, and it never hides what it is doing. The name also describes its main feature, sneaky mode (section 5): it picks the moment to test by itself, on commits, deploys and new environments. A traditional penetration test is expensive, slow and needs a specialist, so most teams never get one. Sneaky Pete is the baseline every team can afford to run on every change: it looks for the 50 most common ways that agent-written code gets breached.

> **Status:** The foundation (`v0.1`) is built: three of the 50 checks, the catalog, the evidence chain, the report and the command line. Everything else in this document is planned. Section 8 lays out the foundation and five milestones.

> **Scope:** Authorized testing of your own code and systems only. Sneaky Pete produces the same report for the same input every time. This document is not legal advice; the legal questions are a separate track (section 9).

> **Origin:** [docs/baseline-references-benchmark.md](./docs/baseline-references-benchmark.md) (Swedish) describes the idea of an accessible baseline pen-test, the legal and regulatory questions to investigate, and the reference tools Sneaky Pete is compared against.

---

## 1. The Problem

Sneaky Pete starts from an assumption most scanners do not make: **the team did everything right.** The linter is clean, the types are strict, the tests are green, the pipeline passed, a reviewer approved, and the coding agent followed the project's guidelines. The code is still breached. Four findings explain why.

1. **Passing tests says little about security.** In the SusVibes benchmark, roughly 80% of the agent solutions that passed the functional tests still contained a vulnerability [S4]. A follow-on benchmark found that the best agent passed both the functional and the security suite on 25.1% of tasks [S5]. Veracode measures a flaw in about 44% of AI coding tasks, a rate that has barely moved between its reports [S1].
2. **The breaches are omissions, not mistakes.** In Apiiro's enterprise data, AI-assisted code had 76% fewer syntax errors, while privilege-escalation paths rose 322% and architectural design flaws rose 153% [S3]. DryRun's study of coding agents found mostly logic and authorization flaws: an object fetched with no ownership check, a destructive route with no authentication, tokens that cannot be revoked, missing brute-force protection [S2]. Every file looks correct. The flaw is a guard that is absent on one path, and tools that match known-bad code cannot see something that is not there.
3. **Most of these flaws never get a CVE.** They sit in first-party code written last week [S6]. Public risk scores such as CVSS, EPSS and KEV describe third-party vulnerabilities and say nothing about them. A baseline needs its own calibrated way to say how likely a finding is to be real, and how much it probably missed.
4. **A test anyone can run must be safe and lawful by construction.** A non-specialist with a scanner can take a service down, or probe a system they have no right to test, which in Sweden is data intrusion (Brottsbalken 4 kap. 9 c §). At the same time, the largest family of access-control flaws involves changing data, so a test limited to read-only requests misses it [S10]. Sneaky Pete has to resolve that conflict in its design, not in a disclaimer.

**Sneaky Pete** answers all four with one deterministic engine: a catalog of 50 breach classes, a model of the guards a codebase should have, proofs instead of guesses, and a report that states its own blind spots.

---

## 2. The Sneaky Pete 50

The catalog is the product. Each entry is a breach class that survives lint, types, tests and review, paired with a check that finds it and a proof that confirms it.

**The list is provisional.** Nobody has published a validated ranking of the 50 most common agent-made breaches, so each entry carries an evidence grade. Measuring the real ranking is a roadmap track (section 9).

- **Evidence:** `A` measured in two or more independent studies · `B` one study, or incident data · `C` expert hypothesis, not yet measured.
- **Lanes:** where the check can run (section 3): `0` reading the repository, `1` a disposable local copy, `2` a live target.
- **Mappings** to CWE and OWASP Top 10:2025 [S18] are first drafts. The [specification](./specs/sneaky-pete-spec.md) tracks each as `draft` until it is confirmed in Milestone 2.

### A. Unguarded routes

*Why the rules miss it: each handler compiles, is tested on its happy path and looks like its neighbors. Nothing fails when a guard is absent.*

| ID | Breach | Lanes | Evidence | CWE | OWASP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `SP-01` | State-changing route with no authentication | 0, 1 | A | CWE-306 | A07 |
| `SP-02` | Object read without an owner check | 0, 1, 2 | A | CWE-639 | A01 |
| `SP-03` | Object update or delete without an owner check | 0, 1 | B | CWE-639 | A01 |
| `SP-04` | Role check that exists only in the client | 0, 1 | C | CWE-602 | A06 |
| `SP-05` | Guard defined but not wired, wired in the wrong order, or enforced only at the edge | 0, 1 | B | CWE-862 | A01 |

### B. Data layer and tenancy

*Why the rules miss it: the application code is correct. The hole is in a policy file or a platform setting that no test exercises as an anonymous user [S8].*

| ID | Breach | Lanes | Evidence | CWE | OWASP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `SP-06` | Row-level security switched off on a table with user data | 0, 1, 2 | B | CWE-862 | A01 |
| `SP-07` | Row-level security on, but the policy allows everyone | 0, 1, 2 | B | CWE-863 | A01 |
| `SP-08` | Privileged database key reachable from client code | 0, 2 | B | CWE-798 | A07 |
| `SP-09` | Open storage bucket or open database rules | 0, 2 | C | CWE-732 | A02 |
| `SP-10` | Query without a tenant filter | 0, 1 | C | CWE-639 | A01 |

### C. Identity and sessions

*Why the rules miss it: login works and the tests log in successfully. Nobody tests what a token can do after logout, or how a reset token is made.*

| ID | Breach | Lanes | Evidence | CWE | OWASP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `SP-11` | Token not properly verified, or signed with a weak secret | 0, 1 | B | CWE-347 | A04 |
| `SP-12` | Tokens that cannot be revoked or never expire | 0, 1 | B | CWE-613 | A07 |
| `SP-13` | Predictable reset tokens and identifiers | 0, 1 | C | CWE-338 | A04 |
| `SP-14` | Weak password storage and misuse of cryptography | 0 | B | CWE-916 | A04 |
| `SP-15` | Missing CSRF or OAuth state protection, open redirect | 0, 1, 2 | C | CWE-352 | A01 |

### D. Secrets and configuration

*Why the rules miss it: in most pipelines configuration is not typed, not unit tested, and skimmed in review.*

| ID | Breach | Lanes | Evidence | CWE | OWASP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `SP-16` | Secret in source or in git history | 0 | A | CWE-798 | A07 |
| `SP-17` | Secret shipped to the browser | 0, 2 | B | CWE-200 | A02 |
| `SP-18` | Development defaults left on in production | 0, 2 | C | CWE-489 | A02 |
| `SP-19` | Permissive CORS combined with credentials | 0, 2 | C | CWE-942 | A02 |
| `SP-20` | Missing security headers and cookie flags | 0, 2 | C | CWE-693 | A02 |

### E. Injection and unsafe output

*Why the rules miss it: these are the classic flaws. Agents still produce them at high rates, because the unsafe form is the shortest form that works [S1].*

| ID | Breach | Lanes | Evidence | CWE | OWASP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `SP-21` | Cross-site scripting | 0, 1 | A | CWE-79 | A05 |
| `SP-22` | Log injection, secrets in logs, no security logging | 0, 1 | B | CWE-117 | A09 |
| `SP-23` | SQL or NoSQL injection through raw-query escape hatches | 0, 1 | B | CWE-89 | A05 |
| `SP-24` | Code-execution sinks: shell, eval, unsafe deserialization | 0, 1 | B | CWE-78 | A05 |
| `SP-25` | Path traversal and unrestricted upload | 0, 1 | C | CWE-22 | A01 |

### F. Trust boundary

*Why the rules miss it: the types say the input is well formed. Types disappear at runtime, and the official client is not the only caller.*

| ID | Breach | Lanes | Evidence | CWE | OWASP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `SP-26` | Server-side request forgery | 0, 1 | C | CWE-918 | A01 |
| `SP-27` | Webhook accepted without a signature check | 0, 1 | C | CWE-345 | A08 |
| `SP-28` | Server trusts values the client computed | 0, 1 | C | CWE-472 | A06 |
| `SP-29` | Types checked at compile time only, no validation at runtime | 0, 1 | B | CWE-20 | A05 |
| `SP-30` | Privileged fields writable by the caller, or returned to the caller | 0, 1 | C | CWE-915 | A01 |

### G. Resources and failure handling

*Why the rules miss it: functional tests send one small, valid request at a time. Abuse sends many, large or simultaneous ones.*

| ID | Breach | Lanes | Evidence | CWE | OWASP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `SP-31` | No brute-force limit on login and reset | 0, 1 | A | CWE-307 | A07 |
| `SP-32` | No quota on costly operations | 0, 1 | B | CWE-770 | A06 |
| `SP-33` | Unbounded inputs | 0, 1 | B | CWE-400 | A06 |
| `SP-34` | Errors that fail open | 0, 1 | C | CWE-636 | A10 |
| `SP-35` | Race conditions on state changes | 1 | C | CWE-362 | A06 |

### H. Supply chain and delivery

*Why the rules miss it: the build is green because the package installed. Whether it is the right package, or a safe version, is not what the build checks [S9].*

| ID | Breach | Lanes | Evidence | CWE | OWASP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `SP-36` | Hallucinated or look-alike package | 0 | A | CWE-1357 | A03 |
| `SP-37` | Known-exploited dependency that the code can reach | 0 | B | CWE-1395 | A03 |
| `SP-38` | Unpinned dependencies and install scripts | 0 | C | CWE-829 | A03 |
| `SP-39` | Weak settings in pipeline workflows | 0 | C | CWE-829 | A03 |
| `SP-40` | Unsafe container and infrastructure defaults | 0 | C | CWE-250 | A02 |

### I. Agent residue

*Why the rules miss it: an agent that is blocked removes the obstacle. It turns off a check, skips a test or adds a bypass. The task succeeds and the shortcut stays in the repository [S7].*

| ID | Breach | Lanes | Evidence | CWE | OWASP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `SP-41` | Verification switched off and left off | 0 | B | CWE-295 | A04 |
| `SP-42` | Quality gates that cannot fail | 0 | C | CWE-693 | A08 |
| `SP-43` | Test or debug backdoors reachable in production | 0, 1 | C | CWE-489 | A02 |
| `SP-44` | Placeholder security that always says yes | 0, 1 | C | CWE-358 | A06 |
| `SP-45` | Secrets or hidden instructions in agent configuration files | 0 | C | CWE-798 | A03 |

### J. AI features inside the app

*Why the rules miss it: the features are new and the frameworks are young. No lint rule or review habit covers them yet [S19].*

| ID | Breach | Lanes | Evidence | CWE | OWASP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `SP-46` | Model output sent to a dangerous sink | 0, 1 | C | CWE-94 | A05 |
| `SP-47` | Untrusted content driving tools that have side effects | 0, 1 | B | CWE-1427 | A06 |
| `SP-48` | MCP server or tool endpoint without authentication | 0, 1, 2 | C | CWE-306 | A07 |
| `SP-49` | Model key or system prompt exposed to the client | 0, 2 | C | CWE-200 | A02 |
| `SP-50` | Retrieval store without per-user isolation | 0, 1 | C | CWE-639 | A01 |

---

## 3. Three Lanes

The strongest checks change data. Sneaky Pete runs them where nothing can be harmed.

| Lane | Target | What is allowed | What it needs |
| :--- | :--- | :--- | :--- |
| **0 — Read** | The repository: source, configuration, policies, pipelines, dependencies | Reading only. No network, and nothing from the target is executed. | Access to the repository. |
| **1 — Local copy** | A disposable copy of the app, started from the repository with synthetic data | Everything, including checks that change or delete data. | A scope token that names the repository. |
| **2 — Live** | A deployed system | Read requests, plus changes only to canary objects Sneaky Pete created itself. A strict request budget. No load testing and no exploitation beyond proof. | A scope token signed by a person who proved control of the target, and a jurisdiction pack for the target's country. |

Testing the codebase first has two consequences. The destructive checks all run in lane 1, on a copy that is thrown away. And the legal risk is confined to lane 2, behind a gate that a person has to open.

---

## 4. End-to-End Workflow

```text
Repository (plus a signed scope token for lanes 1 and 2)
   │
   ▼
1. Scope & Authorization Gate ──► Decide which lanes may run, refuse active lanes without a
   │                              valid person-signed token, open the evidence chain
   ▼
2. Codebase Model Builder ──────► Extract entries, guards, sinks, assets, data policies,
   │                              configuration, pipelines and dependencies into one graph
   ▼
3. Check Engine (the Sneaky Pete 50) ─► Run every catalog check in each lane it supports
   │
   ▼
4. Proof Oracles ───────────────► Structural proof in lane 0, canary proof in lanes 1 and 2
   │
   ▼
5. Scoring & Prioritization ────► Fuse the evidence, estimate what was missed, compute the
   │                              smallest set of fixes that closes every attack path
   ▼
6. Evidence Ledger & Reports ───► Hash-chained evidence, SARIF and JSON for machines,
                                  a plain-language report for people
```

---

## 5. Core Subsystems

### A. Scope & Authorization Gate
- Every run starts here. Lane 0 needs only the repository. Lanes 1 and 2 need a **scope token**: a signed statement of the targets, the allowed catalog families, the time window and the request budget.
- For lane 2, the signer first proves control of the target with a DNS record or a file at a known path. A bot can request a token. Only a person can sign one.
- The limits are enforced by the engine and not by the checks. A target outside the token cannot be reached, and a token bucket caps the request rate.
- Scope is written once per service. A **scope file** in the repository lists its environments, the lanes and impact each allows, the time windows and the budget. A person signs one standing token that covers the environments carrying a tag such as `test-ok`, so a new environment built from the same template is covered from its first deploy.
- One **stop file** halts every run at once, and every request names Sneaky Pete and its run, so the target's operators can always see and filter Sneaky Pete's traffic.
- The legal rules are data, not code. A **jurisdiction pack** is a small, versioned rules file for one country: what a valid authorization must contain, which lanes are allowed, how long evidence may be kept, and what must be reported to whom. The gate picks the pack from the target's country. Where no pack exists, lane 2 does not start.

### B. Codebase Model Builder
- Framework adapters turn a repository into one **security property graph**: untrusted entries (routes, webhooks, tool endpoints), guards (authentication, ownership, validation, rate limits), sinks (queries, shells, HTML, files, outbound requests) and assets (tables, buckets, secrets).
- It also reads what is not application code: SQL migrations and row-level security policies, environment and build configuration, pipeline workflows, container and infrastructure files, lockfiles, and agent configuration files.
- The first adapter covers TypeScript on Next.js with Supabase/Postgres, where most of the published agent-made breaches are. Express, FastAPI and Django follow, then older stacks. An older codebase uses the same graph and the same 50 checks; it only needs an adapter.
- It records provenance signals, such as agent instruction files and agent configuration, which set the starting probabilities in scoring.

### C. Check Engine
- 50 checks, one per catalog entry. Each declares its lanes, its impact in each lane (read-only, canary writes only, or intrusive), the most requests it may send per subject, the graph facts it needs, its proof type and its twin fixtures.
- No check may execute target code in lane 0, send a request outside the scope token, or use randomness without a seed.

### D. Proof Oracles
- **Structural proof (lane 0):** a path in the graph from an untrusted entry to a sink with no guard on it, reported as the exact chain of files and lines.
- **Canary proof (lanes 1 and 2):** a unique planted value comes back to an identity that must not see it, or an object changes after a request from an identity that must not change it.
- Each finding is labeled `proven`, `probable` (with a calibrated probability) or `indicator`. A status code is never accepted as proof, because agents and scanners both misread a `200` as success [S15].

### E. Calibration Bench
- For each of the 50 entries, pairs of small synthetic apps generated from integer seeds: one with the flaw seeded, and a fixed twin without it.
- The bench measures Sneaky Pete's recall and false-positive rate per entry, supplies the likelihood ratios used in scoring, and runs the reference tools from the origin document on the same corpus. The two rates are always published side by side, never merged into one detection rate, because a check that flags everything has perfect recall.
- Guard-mutation operators remove, bypass, reorder or unwire one guard at a time [S12].

### F. Scoring & Prioritization
- Applies the formulas in section 6. The output is an ordered fix list, the minimum fix set, the estimated number of missed flaws per family, and a register of what was not tested.

### G. Evidence Ledger & Reports
- A hash-chained, signed record of every action Sneaky Pete took and every observation it made. It names the scope token and the jurisdiction pack version that applied to the run.
- For machines: canonical JSON and SARIF 2.1.0. For people: a plain-language report with prioritized fixes, each linked to the frameworks named in the origin document (NIS2, DORA, CRA, ISO/IEC 27001, OWASP ASVS).
- Every report states what Sneaky Pete did not test and when a manual pen-test by an independent party is still needed. The plain-language report opens with the verdict, and decision-critical facts never sit further down.
- Every report carries a **content stamp**: the catalog version and digest, and the age of each offline snapshot. Content past its maximum age fails closed unless the caller gives a written reason and an expiry date, and the override goes into the report.

### H. Access Surfaces
- One command contract with three transports: the CLI, an HTTP gateway and an MCP adapter. The same command returns the same canonical JSON on all three.
- **`verify-hypothesis`:** a caller proposes a catalog entry and a location, and Sneaky Pete's oracles answer `proven`, `refuted` or `inconclusive`. This is the seam for the future agent swarm: agents propose, Sneaky Pete proves.
- The MCP adapter is kept thin, because the protocol is still changing. Long scans map to tasks, and a request for human approval maps to an input-required response [S16].
- Every surface follows one interface model from the owner's [interface research](./docs/ui-research.md): `sneaky-pete plan` shows the run contract before anything is sent, the signed token is the approval gate, the evidence ledger is the activity log, and a summary tells a returning owner what happened while they were away.

### I. Trigger Planner (Sneaky Mode)
- Sneaky Pete decides when to test and which tier to run. The owner decides where, once, in the scope file and the standing token.
- Events start runs: a commit or a dependency change starts lane 0; a changed login flow or agent configuration starts lanes 0 and 1 for the identity and AI families; a deploy starts read-only lane 2 checks on staging; a new environment or a promotion starts the full lane 2 tier, ideally before the host is announced. A schedule runs lane 1 on local copies.
- An environment registry fingerprints each known host and raises a new-environment event when an unknown host or a changed fingerprint appears. An event outside the signed scope or the time window starts nothing and becomes an alert in the owner's summary.
- "Sneaky" means Sneaky Pete picks the moment. It never means hiding: the runs are labeled self-scheduled, their traffic identifies itself, and production is out of scope unless the owner opts in.

---

## 6. Formulas

One rule covers all of them: **no empty numbers.** A security score that cannot be checked is worse than none [S17]. Every formula below is deterministic, is checked against seeded ground truth on the calibration bench, and is reported next to what was not tested. Sneaky Pete never reduces a codebase to one score.

### 1. Defense depth

```text
δ(s) = min over all paths p from an untrusted entry to sink s of |guards(p)|
```

The number of independent guards on the weakest path to a sink. `δ = 0` is a breach path. `δ = 1` is a single point of failure, which is what an application has when its only check lives in edge middleware.
**Checked by:** removing any `δ(s) − 1` guards in lane 1 leaves every path closed, and removing the `δ(s)` guards on the weakest path opens it.

### 2. Sibling surprise

```text
surprise(r, x) = −log2( (n − k + 1) / (n + 2) )   bits
```

Route `r` lacks guard `x`, while `k` of its `n` sibling routes carry it. Nine siblings that all check ownership make a tenth without the check worth about 3.5 bits. This finds the endpoint an agent added without the guard its neighbors have, with no policy written in advance.
**Checked by:** the flagging threshold is set on the twin fixtures, where the truth is known.

### 3. Two-identity canary proof

```text
proven(read)   ⇔  canary(o_A) ∈ response(B, read o_A)
proven(write)  ⇔  state(o_A) after request(B, write o_A) ≠ state(o_A) before
NCD(x, y)      =  ( C(xy) − min(C(x), C(y)) ) / max(C(x), C(y))
```

User A owns object `o_A`, which holds a unique canary value. User B must not be able to read or change it. One account cannot prove a failure across users, so Sneaky Pete always uses two [S10], and it compares the content of responses and not their status codes [S11]. `NCD` is the normalized compression distance, with `C` the compressed length under one fixed compressor. It judges whether B's response for A's object is the same as B's response for an object that does not exist.
**Checked by:** zero proofs on every fixed twin.

### 4. Security mutation score

```text
SMS = guard mutants noticed by the project's own tests / all guard mutants
```

Sneaky Pete removes each guard in turn and runs the project's test suite. A mutant that no test notices is a guard nobody is testing. A low score explains how a codebase with green tests can be insecure [S4].
**Checked by:** fixtures whose test suites have a known score.

### 5. Seeded recall and estimated misses

```text
r_c       = seeded flaws of class c that Sneaky Pete found / seeded flaws of class c
missed_c  ≈ found_c × (1 − r_c) / r_c
N         ≥ S_obs + f1² / (2 × f2)
```

Seeded flaws are marked animals in a capture-recapture study. Their recapture rate `r_c`, with a Wilson interval, turns the number of findings in a class into an estimate of how many Sneaky Pete missed. Across independent detectors, the Chao bound gives a floor for the true total `N`, from the findings seen by exactly one detector (`f1`) and by exactly two (`f2`); the bias-corrected form applies when `f2 = 0` [S13]. A high estimate in a family Sneaky Pete covers poorly is the signal that a manual pen-test is needed.
**Checked by:** the interval contains the true seeded count at its stated rate.

### 6. Stopping rule

```text
P(next probe finds something new) ≈ f1 / n
```

The Good–Turing estimate, with `n` probes sent and `f1` behaviors seen exactly once [S13]. Sneaky Pete stops probing when the estimate falls below a set threshold or the request budget runs out, whichever comes first. This keeps a baseline run from turning into a load test.
**Checked by:** request counts on fixtures stay inside the budget without lowering recall.

### 7. Evidence fusion

```text
logit( P(real | evidence) ) = logit(prior_c) + Σ log(LR_i)
LR_i  = P(detector i fires | real) / P(detector i fires | not real)
Brier = mean( (P − outcome)² )
```

A finding that is not proven gets a probability. The prior is the base rate of class `c` given the code's provenance, and each likelihood ratio is measured on the bench. Only detectors from different lanes are multiplied, since detectors in the same lane are not independent. Proven findings are fixed at 1.
**Checked by:** the Brier score on fixtures that were held out of calibration.

### 8. Exploitation probability for dependencies

```text
P_exploit(v) = max( EPSS(v), KEV(v), LEV(v) )
LEV(v)       ≥ 1 − Π ( 1 − EPSS(v, d_i) × weight(d_i) )   over 30-day windows d_i
```

For third-party vulnerabilities Sneaky Pete uses the public signals as NIST combines them [S14], from a dated offline snapshot. The exact LEV equation is copied from the paper into the specification before Milestone 4. A vulnerability counts only when the vulnerable code is reachable from an entry.
**Checked by:** reproducing the published values for a fixed sample of CVEs.

### 9. Minimum fix set

```text
F*    = a minimum vertex cut between untrusted entries and assets in the attack-path graph
|F*|  = the maximum number of vertex-disjoint attack paths        (Menger's theorem)
```

The fewest fixes that close every attack path. One guard placed at the right spot can close a dozen findings. When the team can only make `k` fixes, Sneaky Pete picks them greedily; the weight of attack paths a set of fixes closes is a coverage function, so the greedy choice is within `(1 − 1/e)` of the best possible.
**Checked by:** agreement with exhaustive search on small seeded graphs.

### 10. Evidence chain

```text
h_0 = SHA-256( canonical(run header) )
h_i = SHA-256( h_(i−1) ‖ canonical(event_i) )
```

The last hash is the report's identity and is signed. Changing any recorded event changes every hash after it. The same repository, catalog version and seed give a byte-identical report.
**Checked by:** a one-byte change anywhere in the chain is detected.

---

## 7. Surfaces

| Surface | Primary user | Role |
| :--- | :--- | :--- |
| **`sneaky-pete` CLI (Node 22)** | Developers, pipelines, coding agents with a shell | Run scans, list the catalog, inspect findings, create and verify scope tokens, run the bench. `--json` gives the canonical output. The first surface to be built. |
| **HTTP gateway** | Services, dashboards, bots | The same commands over HTTP. Requests are stateless, and each carries its identity and scope token. |
| **MCP adapter** | AI agents and agent swarms | The same commands as MCP tools. |
| **Reports** | Engineers, managers, auditors | SARIF and JSON for tools, and a plain-language report with prioritized fixes and regulatory links for people. |

**Self-run first.** Every surface above is software the owner runs on their own machine or pipeline, against their own code. That includes the HTTP gateway and the MCP adapter. Offering Sneaky Pete as a hosted service that tests on behalf of customers is a different legal position: some countries license pen-testing as a service [S20], and the operator would be handling its customers' code and findings. A hosted service is outside version 1 and is decided in the legal track (section 9).

---

## 8. Milestone Roadmap (Foundation + 5 Milestones)

Each milestone delivers one complete, tested, measurable slice. Each bar is defined in full in the [specification](./specs/sneaky-pete-spec.md), section 12 (`SP-ACC-001` through `SP-ACC-023`), and its status is kept in [VERIFICATION.md](./VERIFICATION.md).

A milestone is larger than one piece of work, so it is built in steps. A step is one piece that is built, tested and counted on its own, with a measurable result, and the steps follow the order the code needs. The [README](./README.md) lists the steps of the next milestone. A later milestone is cut into steps when the one before it is done (finding 18 in section 10).

1. **Foundation Baseline (`v0.1` starting repository):**
   - Contracts for catalog entries (with impact per lane), findings, evidence events, scope files, scope tokens and reports (with trigger and content stamp). A catalog file declaring all 50 entries, honestly marked `not built`. The `sneaky-pete` CLI with `catalog` and a lane 0 `scan` running three simple checks (`SP-16`, `SP-41`, `SP-42`) on seeded twin fixtures. One command, `npm run verify`.
   - **Bars:** all three seeded flaws found, zero findings on the fixed twins, and a byte-identical report across 100 runs (`SP-ACC-001`–`SP-ACC-002`).
2. **Milestone 1 — Security Property Graph and the Guard Checks:**
   - The Next.js with Supabase adapter, the security property graph, families A and B in lane 0, defense depth and sibling surprise.
   - **Bars:** 100% of seeded routes, guards and policies recovered across 200 seeded apps; defense depth equal to the exhaustive value on every one; recall of at least 0.90 and zero findings on fixed twins for `SP-01`–`SP-10` (`SP-ACC-003`–`SP-ACC-006`).
3. **Milestone 2 — Full Lane 0 Catalog, Twin Fixtures and Calibration:**
   - Every remaining lane 0 check. At least 20 twin pairs per entry, 1,000 pairs in total, plus held-out pairs. The recall matrix with Wilson intervals. Calibrated evidence fusion. The same corpus run through the reference tools from the origin document that read a repository.
   - **Bars:** a recall figure with an interval for each of the 49 entries that has a lane 0 check (`SP-35` runs only in lane 1 and is measured in Milestone 3), a Brier score of at most 0.10 on held-out fixtures, and a published side-by-side comparison (`SP-ACC-007`–`SP-ACC-010`).
4. **Milestone 3 — Local-Copy Lane, Canary Proofs and the Scope Gate:**
   - The lane 1 runner, the two-identity canary oracle, guard-mutation runs with the security mutation score, the stopping rule, the scope gate with scope files, `sneaky-pete init`, `sneaky-pete plan`, the kill switch and its token bucket, the jurisdiction pack format with a first pack for Sweden, and the evidence chain.
   - **Bars:** zero canary proofs on any fixed twin; every one of 1,000 malformed or out-of-scope tokens refused; a one-byte change in the evidence chain detected; requests per check inside the budget, and nothing sent once a stop file appears (`SP-ACC-011`–`SP-ACC-014`).
5. **Milestone 4 — Prioritization, Honest Reporting and More Stacks:**
   - The attack-path graph and minimum fix set, dependency exploitation probability, estimated misses, SARIF 2.1.0, the plain-language report with regulatory links, the signed content manifest with fail-closed freshness, and adapters for Express, FastAPI, Django and one older stack.
   - **Bars:** the minimum fix set equal to exhaustive search on 200 seeded graphs; the estimated-miss interval containing the true seeded count in at least 90% of 200 runs; stale content refused unless overridden with a reason and an expiry; each new adapter meeting the Milestone 1 recall bar (`SP-ACC-015`–`SP-ACC-017`).
6. **Milestone 5 — Gateway, MCP Adapter, the Live Lane and Sneaky Mode:**
   - The HTTP gateway and the MCP adapter on the shared command contract, identities for people and bots, `verify-hypothesis`, lane 2, and the trigger planner with its environment registry.
   - **Bars:** byte-identical JSON for the same command on all three surfaces; a bot identity unable to start lane 1 or 2 without a person-signed token in 100% of attempts; lane 2 making zero writes outside its own canary objects on an instrumented fixture; lane 2 refusing to start whenever no jurisdiction pack covers the target's country; self-scheduled runs choosing exactly the tier the table names, and sending zero requests to anything outside the signed scope (`SP-ACC-018`–`SP-ACC-023`).

---

## 9. Tracks Beyond Version 1

- **Agent swarm (version 2).** Agents explore a codebase and propose hypotheses through `verify-hypothesis`. No finding enters a report unless the deterministic core proves it or gives it a calibrated probability. Sneaky Pete's own gateway is an agent surface, so the swarm inherits the rule that only a person can authorize an active test [S19].
- **Legal and regulatory track.** The investigation described in the origin document: data intrusion law and authorization templates, GDPR, NIS2, DORA, CRA, cloud-provider testing terms, and the EU AI Act for the swarm. Three subjects are added to it here, each to be confirmed country by country:
  - **Jurisdiction packs.** One per country Sneaky Pete supports, starting with Sweden and the EU. Testing law differs between Europe, the Americas and Asia, and nearly all of it turns on the owner's permission.
  - **Running a tool versus running a service.** What changes when Sneaky Pete is hosted for others, including licensing of pen-testing services [S20].
  - **Supplying the tool.** Some countries regulate making or distributing security tools separately from using them, and intrusion software is an export-controlled item under the Wassenaar Arrangement.

  The results become jurisdiction packs, requirements on the scope gate and the report, and a watch list of dated changes that is reviewed on a schedule. One example is the Cyber Resilience Act, whose reporting duties began on 11 September 2026 and whose main obligations apply from 11 December 2027 [S21]. A lawyer reviews the result before lane 2 ships.
- **Prevalence track.** Measure how often each of the 50 occurs, in codebases whose owners opt in, publishing aggregate counts only. Re-rank the catalog from the result and replace entries that turn out to be rare.
- **Replay module.** A film of one run: the evidence chain of a report, played in order as an animation, for the people who will never read a report. It reads the report and nothing else, adds no fact, opens with the verdict, and shows what was not tested as plainly as what was found. The same report gives the same frames. The rules are in section 9.7 of the specification. The scenes and the tools are not chosen.

---

## 10. Working Method: The Look-Back Rule

Sneaky Pete is designed with one habit: **every new finding sends you back to the previous one, and further back if it rings a bell.** A technique is not added to a list; it is used to re-read what was already decided. The trail below records how this vision was reached, and the same rule applies to every later design change.

| # | New finding | What it changed on looking back |
| :--- | :--- | :--- |
| 1 | AI coding tasks add a flaw about 44% of the time; cross-site scripting and log injection are the worst classes [S1]. | The starting point: a list of bad code patterns. |
| 2 | Syntax errors fall while privilege-escalation paths and design flaws rise; agent flaws are mostly logic and authorization [S2] [S3]. | Finding 1 describes the old kind of breach. The new kind is an omission, so Sneaky Pete must model what should be there. This produced the security property graph and defense depth. |
| 3 | Most functionally correct agent solutions are insecure [S4]. Security mutation testing seeds flaws to measure a detector [S12]. | It explains finding 1: agents optimize for passing tests, and the tests are blind. Sneaky Pete removes guards to measure that blindness, and uses the same seeding to measure itself. |
| 4 | Changing data is the largest access-control family, and one account cannot prove a failure across users [S10]. | It conflicts with the origin document's non-destructive baseline. The three lanes resolve it, and looking further back they also reduce the legal risk the origin document raises. |
| 5 | Capture-recapture, and testing treated as species discovery [S13]. | The seeded flaws from finding 3 are marked animals. Their recapture rate lets a report state what it probably missed, which answers the origin document's question of when a manual pen-test is still needed. |
| 6 | NIST's combined exploitation probability [S14]. | It covers only third-party CVEs. Seen against finding 2, most agent-made flaws have none, which is why evidence fusion exists. |
| 7 | The strongest AI pen-testers get their precision from validators that contain no AI [S15]. | "No AI in version 1" stops being a limit and becomes the architecture: agents propose, Sneaky Pete proves. Proof must be content, which sharpened the canary oracle from finding 4. |
| 8 | A fifth of agent runs include an insecure step [S7]; agentic applications have their own risk list [S19]. | Two more catalog families: agent residue, and AI features inside the app. Sneaky Pete's gateway is itself an agent surface, so a person signs every scope token. |
| 9 | The MCP specification became stateless and is still moving [S16]. | The MCP adapter stays thin, over one command contract shared with the CLI and the gateway. |
| 10 | An academic critique of a well-known pen-test score as an empty number [S17]. | A rule applied back to every formula above: checkable against seeded truth, reported with what was not tested, and never one score. |
| 11 | Testing law differs by country and keeps changing: one country licenses pen-testing services [S20], and EU product duties arrive in dated steps [S21]. | The scope gate from finding 4 cannot hard-code one country's law, so the rules moved into jurisdiction packs. Looking further back, the lanes gained a companion rule, self-run first, which keeps the legal exposure where the owner already stands. |
| 12 | Setting up a test is the main reason it never happens; tests belong to deploys and environment events, with scope written once and test accounts seeded with each environment ([the triggers report](./docs/the-triggers.md)). | The scope token from finding 4 was a per-run permission slip, which is exactly the setup cost. It became a standing token over a scope file, and the trigger planner (sneaky mode) starts runs on events. Looking further back to finding 8, a bot may now start a run, so the rule "only a person signs" had to hold for the standing token too, and a run outside the signed scope became an alert, never a test. |
| 13 | An open tool is trusted only when its claims can be checked: separate true- and false-positive rates, signed content with an expiry, and a refusal to run on stale data ([the openness report](./docs/open-by-heart.md)). | It sharpened finding 10: the recall matrix now publishes both rates, never one number. Looking back at finding 6, a dated vulnerability snapshot is only honest if its age is visible, so every report gained a content stamp, and stale content fails closed. |
| 14 | Calm interfaces over long-running work disclose by phase: a run contract before, a status line during, a verdict first after, and a summary on return ([the interface research](./docs/ui-research.md)). | Sneaky Pete's report already listed what was not tested (finding 10), but buried the verdict. The report now opens with it. Looking back at finding 12, self-scheduled runs happen while nobody watches, so the summary on return became `sneaky-pete sneaky status`, and `sneaky-pete plan` became the run contract. |
| 15 | Building the first three checks showed that every convenience a scanner offers is a place to hide from it: a marker that says "this file is a fixture", a comment that ends at a line break the scanner does not know, an ignore file, and a recall figure that anyone can type into a file. | Finding 10 said to report what was not tested, and that had been applied to catalog entries, not to files. What a scan leaves out is untested as well, so the report now names every file that the marker leaves out, a line ends at every kind of line break, and a pattern the reader cannot make sense of no longer stops a scan. Looking back at finding 13, the recall matrix was itself a claim nobody checked: its rates and its ratio are now derived from its four counts, and a scan refuses a matrix that does not follow from them. Looking further back at finding 3, the same seeding was turned on Sneaky Pete's own tests. Small changes were seeded into the engine to count how many the tests notice, and that showed 16 of the 41 patterns of one check without a single test case. Each list of patterns now has a test that demands a case for every pattern. |
| 16 | The first scan of code that this project did not write: a package manager with its bundled libraries, and one language installation with the packages installed beside it. All four findings in the package manager were false, and a setting under a quoted name, the way every JSON file writes it, had never been matched. | The twins could show neither, because the same hand wrote them and the patterns: a decoy is only as varied as its author. Looking back at finding 3, seeding measures a detector on the flaws someone thought of, and the 20 of 20 on the twins said nothing about the lines nobody thought of. Real code supplied those: a name that is an operand, a mode that is a mask, a constant that is compared, a token that only pages through a list. Each became a rule with a line that fires and a line that does not, and a false alarm on real code now always becomes a test line. Looking back at finding 10, the scan also showed what no pattern rule removes: a correct match that is no flaw, such as a library that implements the switch it is reported for. The specification now lists those classes beside the limit it had already stated. Looking further back at finding 7, this is the case for proof by content: a pattern can say where to look, and only a proof can say that something is wrong. |
| 17 | The owner's idea for a later module: replay a complete scan as an animated film. | The evidence chain (formula 10) was built to be checked, not watched. Looking back, it already is a script: every file read, every check and every finding, in order. So the replay needs no source of its own. It reads a report and nothing else, and where a film would need something the chain lacks, the chain is what changes. Looking back at finding 14, a film is one more layer of disclosure, so it opens with the verdict. Looking further back at findings 10 and 15, a film that shows only what was found is the empty number again, in moving pictures: it has to show what was not tested and what was left out with the same weight. The chain holds an order and one clock value, so the film can show what came after what, and never how long it took. |
| 18 | A reading of the roadmap as a newcomer meets it. The README named what each milestone must reach by bar number only, and the smallest piece that could be called done was a whole milestone of three to six bars. | Finding 14 moved the verdict to the top of a report and left the roadmap as it was: a reader had to open the specification to learn what done means. The README now says it in one line for every milestone. Looking back at findings 15 and 16, the foundation was built as one piece and was done by its bars, and two checks afterwards showed what the bars had not seen. A smaller piece is checked sooner, so the next milestone is cut into steps that are each built, tested and counted before the next one starts. The order is the order the code needs: nothing can be counted before the generated apps exist, no rule can read a graph that is not there, and sibling surprise comes last because its bar is counted on the twins that arrive with the rules. Looking further back at finding 3, a step's count is still a count on seeded ground truth, with the limit that finding 16 states. The later milestones are not cut yet, because what a milestone teaches changes the next one. |
| 19 | The owner's overview of who breaks in ([who breaks in](./docs/actors-overview.md)): organized groups that run like companies, brokers and automated scanners do most of the damage, and a lone hacker in a hoodie is the wrong picture. Read beside it, the playful name made the threat look smaller than it is. | The name stays, and the character changes: Pete is a former attacker who changed sides, and he presents the report. Looking back at finding 14, a voice is one more layer over the report, so the verdict, the coverage rows and the fix list stay plain, and the voice never makes a finding more or less serious than its status says. Looking back at finding 7, the voice holds no AI either: it comes from fixed templates, so the same report still gives the same bytes. Looking further back at finding 10, the overview also names what a pen-test misses: social manipulation, insiders with valid keys and compromised suppliers. The README now says what Pete is for, and the report already says when a manual test is needed. |

---

## 11. Build Constraints

- **Deterministic.** The same repository, catalog version and seed give a byte-identical report. No unseeded randomness and no wall-clock values in core output.
- **No real secrets in the repository.** Generated fixtures mark every secret they hold, and the compliance check refuses a value in a real key format without that marker.
- **Offline by default.** Lane 0 needs no network. Vulnerability data comes from a dated snapshot.
- **Standard tooling.** Node 22 LTS and strict TypeScript.
- **Law in data, not code.** Country rules live in jurisdiction packs. A change in the law is a new pack version, and the engine does not change.
- **Strictest rule by default.** Written permission from the owner, proof of control and own systems only, in every country. Sneaky Pete never relies on a legal safe harbor for researchers.
- **Fail closed.** Stale content, a missing scope, an unknown environment or a stop file means no run, with the reason stated.
- **Never.** No denial-of-service testing, no exploitation beyond proof, no credential attacks, no action after a proof is obtained, no evasion of security monitoring, no disguised traffic, no active test without a valid scope token, no self-scheduled run outside the scope a person signed, and no live test without a jurisdiction pack for the target's country.

---

## 12. Sources

Several of these are vendor reports or secondary coverage. They are used for direction, and the evidence grades in section 2 reflect their strength.

| ID | Source | Kind |
| :--- | :--- | :--- |
| S1 | Veracode, [2026 GenAI Code Security Report](https://www.veracode.com/blog/2026-genai-code-security-report-ai-risk) and [Spring 2026 update](https://veracode.com/blog/spring-2026-genai-code-security) | Vendor study |
| S2 | DryRun Security study, as covered by [Help Net Security](https://www.helpnetsecurity.com/2026/03/13/claude-code-openai-codex-google-gemini-ai-coding-agent-security/) | Vendor study, secondary coverage |
| S3 | Apiiro, [4x Velocity, 10x Vulnerabilities](https://apiiro.com/blog/4x-velocity-10x-vulnerabilities) | Vendor study |
| S4 | [Is Vibe Coding Safe? (SusVibes)](https://arxiv.org/abs/2512.03262) | Academic benchmark |
| S5 | [Last Secure Code Benchmark](https://arxiv.org/pdf/2610.14766) | Academic benchmark |
| S6 | Cloud Security Alliance, [research note on the AI-generated CVE surge](https://labs.cloudsecurityalliance.org/research/csa-research-note-ai-generated-code-vulnerability-surge-2026/) | Research note, not formally reviewed |
| S7 | [When Developer Aid Becomes Security Debt](https://arxiv.org/abs/2507.09329) | Academic study |
| S8 | [CVE-2025-48757](https://nvd.nist.gov/vuln/detail/CVE-2025-48757), row-level security in generated apps | Vulnerability record |
| S9 | Cloud Security Alliance, [research note on slopsquatting](https://labs.cloudsecurityalliance.org/research/csa-research-note-slopsquatting-ai-supply-chain-20260419-csa/) | Research note, not formally reviewed |
| S10 | [Broken Object Level Authorization in the Wild](https://arxiv.org/pdf/2605.25865) | Academic study |
| S11 | [Metamorphic testing for web system security](https://arxiv.org/pdf/2208.09505v1) | Academic paper |
| S12 | [μSE: mutation-based evaluation of security-focused static analysis tools](https://arxiv.org/pdf/2102.06823) | Academic paper |
| S13 | [STADS: Software Testing as Species Discovery](https://arxiv.org/pdf/1803.02130.pdf) | Academic paper |
| S14 | NIST, [CSWP 41: Likely Exploited Vulnerabilities](https://nvlpubs.nist.gov/nistpubs/CSWP/NIST.CSWP.41.pdf) | Standards body white paper |
| S15 | XBOW, [AI Agents for Offsec with Zero False Positives](https://i.blackhat.com/BH-USA-25/Presentations/US-25-Dolan-Gavitt-AI-Agents-for-Offsec-with-Zero-False-Positives-Thursday.pdf) | Conference talk by a vendor |
| S16 | [Model Context Protocol specification changelog, 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/changelog) | Specification |
| S17 | [The Vacuity of the Open Source Security Testing Methodology Manual](https://arxiv.org/abs/2010.06377) | Academic paper |
| S18 | [OWASP Top 10:2025](https://owasp.org/Top10/2025/0x00_2025-Introduction/) | Community standard |
| S19 | [OWASP Top 10 for Agentic Applications](https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/) | Community standard |
| S20 | The Register, [Singapore's licensing of security service providers](https://www.theregister.com/2022/04/12/singapore_infosec_licensing/) | News coverage |
| S21 | European Commission, [Cyber Resilience Act reporting](https://digital-strategy.ec.europa.eu/en/policies/cra-reporting) | Official page |

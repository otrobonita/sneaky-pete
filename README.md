# Sneaky Pete

<p align="center">
  <img src="./pete-character/sneaky-pete-logo-badge-color.webp" alt="The Sneaky Pete badge: a man in a dark hooded jacket looks up at the viewer. The text says: Sneaky Pete, your first security snoop, a little look before the real thing." width="320">
</p>

**A pen-test for the breaches AI coding agents leave in code that passes every check.**

Pete doesn't claim to replace other pen-tests. He goes after current attack techniques, works fast and is meant to run often. A modern, lightweight security test: it grants no certification, just a slightly more comfortable feeling.

> **Meet Sneaky Pete**, or just Pete for short. Pete is a former attacker who changed sides. He knows the trade from the inside: the scanners that sweep the internet around the clock, the brokers who sell a way in, and the crews that run breaches like a business. He was recruited by the people he used to break in on, and now he works for you.
>
> What happened to Pete's old targets is not rare. Businesses and service providers everywhere guard data, access and keys, and someone is trying to get past those guards every second: for card data, API keys, company secrets and customer records. Most of those attempts are not clever. They look for one unguarded door. [Who breaks in](./docs/actors-overview.md) describes the actors behind well-known breaches, and what a pen-test catches of each.
>
> Pete looks for that door first. He reads your code the way an attacker would, and his report tells you what he found and what to fix first. He works only inside a scope that a person has signed, and he never hides what he is doing. A traditional pen-test is expensive, slow and needs a specialist, so most teams never get one. Pete is the baseline every team can afford on every change: he looks for the 50 most common ways that agent-written code gets breached. Think of him as your guide to more secure environments, apps and databases.

> **Status (`v0.3.0`):** The engine reads a repository, runs **49 of the 50 checks** and writes a report that can be reproduced byte for byte. Fourteen of the 23 acceptance bars are `checked` (`SP-ACC-001` through `SP-ACC-007`, `SP-ACC-010`, `SP-ACC-012`, `SP-ACC-013`, `SP-ACC-014`, `SP-ACC-015`, `SP-ACC-016` and `SP-ACC-017`). Three (`SP-ACC-008`, `SP-ACC-009` and `SP-ACC-011`) are `not run` after the 2026-12-22 review: their tests could not fail. The other six are `not built`, and so are the local and live lanes and sneaky mode. Milestone 1 has its 200 graph apps, its graph, the `nextjs-supabase` adapter, defense depth, the guard checks for family A and family B, and sibling surprise. All fifty entries have twin pairs. Milestone 2 has all 49 lane 0 rules, confirmed mappings, evidence fusion on the held-out seeds and the reference-tool comparison, but its recall and fusion bars await independent twin seeds. Milestone 3 has the scope gate and signed reports; its lane 1 proofs, mutation score and stopping-rule bar await real tests. Milestone 4 is built through step 4.7: it has the minimum fix set, the estimated-miss interval, SARIF 2.1.0, complete coverage rows, exploitation probability, content currency and the four new stack adapters. A clean report from this version says nothing about the one entry it does not test (SP-35). The five milestones are planned in [VISION.md](./VISION.md), section 8, and the [roadmap](#roadmap) below says when each one is done. The version steps with the milestones: `v0.1.0` is the foundation, `v0.2.0` is Milestone 1, and `v0.3.0` is Milestone 2.

> **Scope:** Authorized testing of your own code and systems only. Sneaky Pete gives the same report for the same input every time. Nothing here is legal advice.

---

## Key Documentation

- [VISION.md](./VISION.md) — The problem, the catalog of 50 breach classes, the three lanes, the core subsystems, the formulas, the roadmap and the sources.
- [specs/sneaky-pete-spec.md](./specs/sneaky-pete-spec.md) — The canonical technical specification: data contracts, one rule per catalog entry, the security property graph, the scope gate, the proof oracles, self-scheduled runs, the command contract, and the acceptance bars `SP-ACC-001` through `SP-ACC-023`.
- [VERIFICATION.md](./VERIFICATION.md) — The verification register: every acceptance bar, the command that checks it, its honest current status, and what is not verified.
- [CONTINUE.md](./CONTINUE.md) — The handover note: what is done, what comes next, and what is waiting on a decision.
- [AGENTS.md](./AGENTS.md) — The working rules for coding agents and contributors: commands, project rules, safety, and how commits and pull requests are made.
- [LICENSE.md](./LICENSE.md) and [LEGAL.md](./LEGAL.md) — The MIT License, and a notice on what the license leaves to you: permission to test, the law where you are, and what a report is and is not.
- [SECURITY.md](./SECURITY.md) — How to report a flaw in Sneaky Pete itself, privately.
- [docs/baseline-references-benchmark.md](./docs/baseline-references-benchmark.md) — The origin document (Swedish): the idea of an accessible baseline pen-test, the legal questions to investigate, and the reference tools Sneaky Pete is compared against.
- [docs/actors-overview.md](./docs/actors-overview.md) — Who is behind well-known breaches: organized groups, brokers, state actors, opportunists, social manipulators and insiders, how each works, and how much of it a classic pen-test catches. Victim companies and products are described, not named; attacker group names are kept.
- [docs/the-triggers.md](./docs/the-triggers.md) — Research on tying pen tests to deploys and environment events instead of the calendar, and on making the start of a test a one-time cost. Company, product and publication names are replaced with neutral descriptions.
- [docs/naming-history.md](./docs/naming-history.md) — How the name came about, the candidate names, the results of checking five of them, and the decision for Sneaky Pete (the project's working name was Penny). The companies and products that a candidate name collides with are described, not named.
- [docs/ui-research.md](./docs/ui-research.md) — Research on calm interfaces over agents that do deep work: progressive disclosure across a run's lifecycle, the components that carry trust, a swappable stack on open protocols, and a complete design specification. Company and product names are replaced with neutral descriptions.
- [docs/open-by-heart.md](./docs/open-by-heart.md) — Research on making openness verifiable: licensing of the engine and the checks, signed and expiring content freshness, a public detection-lag figure, a published cost for every coverage setting, and how EU rules turn these into compliance evidence. Company, product and publication names are replaced with neutral descriptions, and open standards keep their names.

---

## What Sneaky Pete Will Do

Sneaky Pete assumes the team did everything right: the linter is clean, the tests are green and a reviewer approved. It then looks for what those checks cannot see, which is mostly a guard that is missing on one path.

1. **Scope gate.** Decides which lanes may run and refuses active testing without a permission token signed by a person.
2. **Codebase model.** Reads the repository into one graph of entries, guards, sinks and assets.
3. **The Sneaky Pete 50.** Runs one check per catalog entry.
4. **Proof.** Confirms a finding with a path through the graph, or with a planted canary value that comes back to a user who must not see it.
5. **Scoring.** Estimates what was probably missed and computes the smallest set of fixes that closes every attack path.
6. **Report.** Writes hash-chained evidence, machine-readable output and a plain-language report that starts with the verdict and states how fresh its checks were.

Of these six steps, Sneaky Pete today has part of step 2 (the graph, the `nextjs-supabase` adapter and defense depth), part of step 3 (forty-nine checks, in lane 0, and sibling surprise), part of step 6 (the evidence chain, the JSON report and the plain-language report) and, from step 1, the stop file. Everything else is planned. [What Runs Today](#what-runs-today) has the details.

### Sneaky mode

This is the "sneaky" in the name. Setting up a test is the main reason it never happens, so Sneaky Pete is meant to start its own runs. The owner writes a scope file once and signs one standing token. After that, a commit, a deploy, a new environment or a changed login flow starts the right tier of tests on its own, inside the window and budget the owner chose. Sneaky Pete decides when to test. It never decides where: an environment outside the signed scope gets an alert, not a test, and every request Sneaky Pete sends says that it comes from Sneaky Pete. One stop file halts everything.

### Three lanes

| Lane | Target | What is allowed |
| :--- | :--- | :--- |
| **0 — Read** | The repository | Reading only. No network, and nothing from the target is executed. |
| **1 — Local copy** | A disposable copy of the app with synthetic data | Everything, including checks that change or delete data. |
| **2 — Live** | A deployed system | Read requests, and changes only to objects Sneaky Pete created itself, with a signed token. |

### The Sneaky Pete 50 at a glance

| Family | Covers |
| :--- | :--- |
| **A. Unguarded routes** | Missing authentication, missing owner checks, guards that are defined but not wired |
| **B. Data layer and tenancy** | Row-level security off or permissive, privileged keys in client code, missing tenant filters |
| **C. Identity and sessions** | Unverified tokens, tokens that never expire, predictable reset tokens, weak password storage |
| **D. Secrets and configuration** | Secrets in source or in the browser, development defaults in production, permissive CORS |
| **E. Injection and unsafe output** | Cross-site scripting, log injection, raw-query injection, code-execution sinks, path traversal |
| **F. Trust boundary** | Request forgery, unsigned webhooks, trusted client values, compile-time-only validation |
| **G. Resources and failure handling** | No brute-force limit, no quotas, unbounded inputs, errors that fail open, race conditions |
| **H. Supply chain and delivery** | Hallucinated packages, exploited dependencies, unpinned installs, weak pipelines and containers |
| **I. Agent residue** | Checks switched off, gates that cannot fail, debug backdoors, placeholder security |
| **J. AI features inside the app** | Model output to dangerous sinks, prompt-driven tools, unauthenticated tool endpoints |

The full table, with an evidence grade for every entry, is in [VISION.md](./VISION.md), section 2. The list is provisional: nobody has published a validated ranking, and measuring one is part of the roadmap.

---

## What Runs Today

Sneaky Pete needs Node.js 22 or later. It has no runtime dependency. The compiler and the runtime's type definitions are its only development dependencies.

```text
npm install
npm run verify
```

`npm run verify` type-checks, builds, runs the tests and runs the compliance check. After it, the command line is at `dist/src/surfaces/bin.js`. The package names it `sneaky-pete`.

| Command | Does |
| :--- | :--- |
| `catalog list`, `catalog show <id>` | Prints the 50 catalog entries, or one of them |
| `scan [path]` | Reads a repository (lane 0) and reports what the built checks find |
| `bench generate` | Writes one twin pair to a folder: a small app with one seeded flaw, and the same app without it |
| `bench run` | Counts the recall matrix on the twin pairs |
| `compliance [path]` | Checks this repository against its own rules |

The forty-nine built checks are `SP-01` to `SP-50` except `SP-35` (every repository-reading rule in the catalog: routes, data, tokens, redirects, browser defaults, injection sinks, trust boundaries, rate and error handling, supply-chain checks, debug and agent-config checks, and model use).

### Try it

Write a twin pair to a folder outside the repository, then scan both halves:

```text
node dist/src/surfaces/bin.js bench generate --entry SP-41 --seed 3 --out ../sneaky-pete-demo
node dist/src/surfaces/bin.js scan ../sneaky-pete-demo/vulnerable --now 2026-12-19T10:00:00Z
node dist/src/surfaces/bin.js scan ../sneaky-pete-demo/fixed --now 2026-12-19T10:00:00Z
```

The first scan exits with 1 and its report starts like this:

```text
SNEAKY PETE REPORT

1. Verdict

0 proven findings and 1 probable finding. 49 of the 50 catalog entries were tested, and 1 were not.
Fix first: SP-41 at bin/deploy.sh:6. A command runs with certificate verification switched off. Remove the flag and fix the certificate chain or the trust store instead.
```

The second scan exits with 0 and says:

```text
No proven or probable finding. 49 of the 50 catalog entries were tested, and 1 were not.
This is not a clean bill of health: it says nothing about the entries that were not tested.
```

To scan your own repository, give its path. Nothing is run and no request is sent:

```text
node dist/src/surfaces/bin.js scan path/to/your/repository
node dist/src/surfaces/bin.js scan path/to/your/repository --json --now 2026-12-19T10:00:00Z
```

- **Exit codes.** 0 means no proven or probable finding, 1 means at least one, 2 is a usage error, 3 is a refusal and 4 is an internal error.
- **Reproducible output.** With `--now`, the same files, seed and time give the same JSON report, byte for byte. Without it, the scan reads the system clock once and records it.
- **What a finding means.** In this version every finding is `probable`: a pattern matched and nothing was proven. Read the line before you act on it. A first scan of real code reported correct matches that are no flaws, such as a library that implements the switch it is reported for, and made-up values in documentation. Section 8.5 of the specification lists these classes.
- **Stop file.** While a file `.sneaky-pete/STOP` exists in a repository, no scan of it starts.
- **Git history.** The reader also reads the history of the git directory, with no git program: a secret that was committed and later removed is still found by `SP-16`. It walks the commits reachable from HEAD through loose objects and packs, and the report names a history that is incomplete or cannot be read. A folder without commits has no history to read.
- **Files that are left out.** A path that a `.gitignore` file excludes is not read, unless the git index tracks it: a tracked file is always read, even when an ignore pattern matches it, and the report counts the tracked files that such a pattern matched. The reader parses the index itself (format versions 2, 3 and 4) and runs no git program. A broken or unknown index, a split index or a sparse checkout falls back to the ignore rules, and the report says why. A file that carries the fixture marker is left out as well, and the report names each one, because anyone can add that marker. A file that cannot be read stops the scan with a message that names it.

---

## Planned Commands

**These do not run yet**, apart from the first two lines. They are the command contract from the specification, shown so the intended use is clear.

```text
sneaky-pete catalog list
sneaky-pete scan --lane 0 .
sneaky-pete init .
sneaky-pete plan --lane 1 --token token.json .
sneaky-pete scan --lane 0 --lane 1 --token token.json .
sneaky-pete trigger deploy --environment staging-eu
sneaky-pete sneaky status
sneaky-pete verify-hypothesis --entry SP-02 --subject "GET /api/orders/[id]" .
sneaky-pete report render --format plain report.json
sneaky-pete report verify report.json
```

The same commands are planned over an HTTP gateway and an MCP adapter, so that people, pipelines and AI agents use one contract.

---

## Roadmap

A stage is done when its bars are counted and pass, and not before. Section 12 of the specification defines each bar in full, and [VERIFICATION.md](./VERIFICATION.md) keeps its status.

| Stage | Delivers | Done when | Status |
| :--- | :--- | :--- | :--- |
| **Foundation (`v0.1`)** | Contracts, the catalog file, the CLI with three simple checks, one verify command | For each of the three checks, the seeded flaw is found in all 20 vulnerable twins and nothing is reported on the fixed twins. The report is the same, byte for byte, across 100 runs. The compliance check passes. (`SP-ACC-001`–`002`) | `checked` |
| **Milestone 1** | Security property graph, the guard checks for families A and B | Every route, guard and data policy of 200 generated apps is recovered, and none is added. Defense depth equals the value from exhaustive path enumeration in each of them. Every seeded odd-one-out route is flagged. `SP-01` to `SP-10` each reach a recall of at least 0.90, with no finding on a fixed twin. (`SP-ACC-003`–`006`) | `checked` |
| **Milestone 2** | Every repository-reading check, twin fixtures for all 50, calibration | The 1,250 twin pairs regenerate byte for byte. Each of the 49 entries with a repository-reading check reaches a recall of at least 0.90, with no finding on a fixed twin and a published interval. The Brier score is at most 0.10 on the held-out pairs. The results of the reference tools on the same pairs are published beside Sneaky Pete's. (`SP-ACC-007`–`010`) | steps 2.1 to 2.12 built; `SP-ACC-008` and `SP-ACC-009` `not run` |
| **Milestone 3** | Local-copy lane, canary proofs, the scope gate with scope files and the kill switch, the evidence chain | No proof on any fixed twin, and a recall of at least 0.90 on the vulnerable ones. Each of 1,000 bad tokens is refused, and each of 100 valid ones is accepted. A change of one byte in any evidence event is detected. Requests stay inside the budget, and none is sent once a stop file appears. (`SP-ACC-011`–`014`) | steps 3.1 to 3.5 built; `SP-ACC-011` `not run`; `SP-ACC-014` `checked` |
| **Milestone 4** | Minimum fix set, honest reporting, content that fails closed when stale, more stacks | The minimum fix set has the size that exhaustive search finds, on 200 seeded graphs. The estimated-miss interval holds the true seeded count in at least 90% of 200 runs. Stale content is refused. Each of four new adapters passes `SP-ACC-003` and `SP-ACC-006` on its own generated apps. (`SP-ACC-015`–`017`) | steps 4.1 to 4.7 `checked` |
| **Milestone 5** | HTTP gateway, MCP adapter, the live lane, sneaky mode | The same command gives the same bytes on all three surfaces. No bot starts lane 1 or lane 2 without a token signed by a person, in 1,000 attempts. Lane 2 writes to no object it did not create, and does not start without a jurisdiction pack. Self-scheduled runs choose exactly the tier the table names, and send nothing outside the signed scope. (`SP-ACC-018`–`023`) | `not built` |

### The next steps

A milestone is too large to build and check in one piece, so the next one is cut into steps. A step is built, tested and counted before the next one starts. The order below is the order the code needs: nothing can be counted before the generated apps exist, no rule can read a graph that is not there, and sibling surprise comes last because its bar is counted on the twins that arrive with the rules. The first two rows are independent of the others. They close the two limits of the foundation.

| Step | Builds | Done when | Status |
| :--- | :--- | :--- | :--- |
| **F.1** | The folder reader parses the index of the git directory and runs no git program (section 4.5 of the specification) | A tracked file that an ignore pattern matches is read and counted in the report. A broken or unknown index falls back to the ignore rules, and the report says why. | `checked` |
| **F.2** | The folder reader reads the history of the git directory, and runs no git program (section 4.5 of the specification) | `SP-16` finds a seeded secret that an earlier commit held and a later one removed, and reports nothing where no commit held one. | `checked` |
| **1.1** | The generator for the 200 graph apps, each with a manifest of its routes, guards and data policies (section 8.2) | The 200 apps regenerate byte for byte, and each manifest names every route, guard and data policy that its app was generated with. | `checked` |
| **1.2** | The graph with its identifiers and sibling groups, and the `nextjs-supabase` adapter (sections 4.1 to 4.4) | The adapter recovers every route, guard and data policy in the 200 manifests, and adds none. (`SP-ACC-003`) | `checked` |
| **1.3** | Defense depth (section 7.1) | It equals the value from exhaustive path enumeration for every sink and guard kind in the 200 apps. (`SP-ACC-004`) | `checked` |
| **1.4** | Twin pairs and lane 0 rules for family A, `SP-01` to `SP-05` | Each of the five reaches a recall of at least 0.90 on the vulnerable twins of seeds 1 to 20, with no finding on a fixed twin. | `checked` |
| **1.5** | Twin pairs and lane 0 rules for family B, `SP-06` to `SP-10` | The same for these five, which completes `SP-ACC-006`. | `checked` |
| **1.6** | Sibling surprise, with its threshold set on seeds 1 to 20 (section 7.2) | Every seeded odd-one-out route is flagged, and no route in a fixed twin. (`SP-ACC-005`) | `checked` |
| **2.1** | Twin pairs for the 37 entries that have none yet: `SP-11` to `SP-15`, `SP-17` to `SP-40`, and `SP-43` to `SP-50` (sections 8.1 and 8.2) | The corpus of seeds 1 to 25 for all 50 entries regenerates byte for byte, and every pair's difference is confined to the files its manifest names. (`SP-ACC-007`) | `checked` |
| **2.2** | Lane 0 rules for family C, `SP-11` to `SP-15` | Each of the five reaches a recall of at least 0.90 on the vulnerable twins of seeds 1 to 20, with no finding on a fixed twin. | `checked` |
| **2.3** | Lane 0 rules for family D, `SP-17` to `SP-20` | The same for these four; `SP-16` is built from the foundation. | `checked` |
| **2.4** | Lane 0 rules for family E, `SP-21` to `SP-25` | Each of the five reaches a recall of at least 0.90 on the vulnerable twins of seeds 1 to 20, with no finding on a fixed twin. | `checked` |
| **2.5** | Lane 0 rules for family F, `SP-26` to `SP-30` | The same for these five. | `checked` |
| **2.6** | Lane 0 rules for family G, `SP-31` to `SP-34` | The same for these four; `SP-35` has no lane 0 rule. | `checked` |
| **2.7** | Lane 0 rules for family H, `SP-36` to `SP-40` | Each of the five reaches a recall of at least 0.90 on the vulnerable twins of seeds 1 to 20, with no finding on a fixed twin. | `checked` |
| **2.8** | Lane 0 rules for family I, `SP-43` to `SP-45` | The same for these three; `SP-41` and `SP-42` are built from the foundation. | `checked` |
| **2.9** | Lane 0 rules for family J, `SP-46` to `SP-50` | The same for these five. | `checked` |
| **2.10** | Confirm the CWE and OWASP Top 10 mappings of the catalog against the official pages (section 3.1) | No `mappingStatus` in the catalog is `draft` any more. | `checked` |
| **2.11** | Evidence fusion (section 7.7) | The Brier score is at most 0.10 on the held-out seeds 21 to 25. (`SP-ACC-009`) | `checked` |
| **2.12** | The reference tools that read a repository, run on the calibration corpus | The per-entry results of each reference tool are published beside Sneaky Pete's. (`SP-ACC-010`) | `checked` |
| **3.1** | The scope gate: scope file and token types, Ed25519 token signatures, the identities file, the jurisdiction pack `jurisdictions/se.json` and its schema, refusal codes, and `scope verify` (sections 2.4, 5.2 to 5.5 and 10.1) | Each of 1,000 seeded bad tokens is refused with its expected refusal code, each of 100 valid tokens is accepted, and the jurisdiction pack validates against its schema. (`SP-ACC-012`) | `checked` |
| **3.2** | Signed reports, `report verify`, and the verification of a report's own chain (section 9.1) | For 100 seeded reports, changing any single byte of any evidence event makes verification fail at that event. (`SP-ACC-013`) | `checked` |
| **3.3** | The request budget, the stopping rule, and the kill switch before every request (sections 5.4, 5.7 and 7.6) | With the stopping rule on, no check sends more than 200 probes per route, total requests stay inside the token budget, and recall is within 0.02 of recall with the rule off. A stop file stops the start and stops a running run at its next gate check. (`SP-ACC-014`) | `checked` |
| **3.4** | The local-copy lane: `sneaky-pete.config.json`, the local copy harness, canary ids and placement, and the canary read and write proof oracles and their lane 1 proof rules, `SP-35` included | For every entry with a lane 1 proof: zero proofs on fixed twins and recall of at least 0.90 on vulnerable twins. | `not run` |
| **3.5** | The security mutation score (section 7.4), and the close of Milestone 3 | The security mutation score is reproduced exactly on 50 seeded test suites with a known score; `SP-ACC-011` is `checked` and the documents describe the built work. | `not run` |
| **4.1** | The attack-path graph and the minimum fix set: max flow with breadth-first augmenting paths in identifier order, the saturated split edges, and the greedy weighted choice for a budget (section 7.9) | The minimum fix set has the same size as exhaustive search on 200 seeded attack-path graphs of at most 20 findings, and the greedy choice closes at least (1 − 1/e) of the best weight for every budget. (`SP-ACC-015`) | `checked` |
| **4.2** | The family estimates: the seeded recall with its Wilson interval and the estimated-miss interval (section 7.5) | The estimated-miss interval contains the true seeded count in at least 90% of 200 seeded runs. | `checked` |
| **4.3** | SARIF 2.1.0 and a coverage row for every catalog entry and requested lane (sections 9.3 and 9.4) | Rendered SARIF validates against the 2.1.0 schema, and every report has the full coverage rows. | `checked` |
| **4.4** | Exploitation probability: copy the LEV equation from NIST CSWP 41 into section 7.8, settle the snapshot format and implement P_exploit = max(EPSS, KEV, LEV) | P_exploit reproduces the reference values for 50 vulnerabilities from one dated offline snapshot. | `checked` |
| **4.5** | The content manifest and content currency: a signed manifest, stale content fails closed, a reasoned and unexpired override is recorded, and the report states content age (section 9.6) | Content past its maximum age is refused unless the override is present and unexpired; every report states content age. | `checked` |
| **4.6** | Four new stack adapters: Express, FastAPI, Django and one older stack, each with its own seeded apps and manifest | Each adapter passes SP-ACC-003 and SP-ACC-006 on its own seeded apps. (`SP-ACC-017`) | `checked` |
| **4.7** | Close Milestone 4: count every bar, correct the review findings that remain, and update the documents | SP-ACC-015 to SP-017 are checked and the documents describe the built work. | `checked` |

Milestone 4 is cut the same way now that its predecessor is withdrawn: the attack-path graph and the minimum fix set come first, then the honest estimates, SARIF, exploitation probability and content currency, and the four adapters last.

Beyond version 1: an agent swarm that proposes hypotheses for Sneaky Pete to prove, a legal and regulatory track, a study of how common each of the 50 really is, and a module that replays a complete scan as an animated film.

---

## Repository Layout

Today:

```text
Sneaky Pete/
  README.md  VISION.md  VERIFICATION.md  CONTINUE.md
  LICENSE.md  LEGAL.md           the MIT License, and a notice on permission and local law
  SECURITY.md                    how to report a flaw in Sneaky Pete itself
  docs/                          the origin document and five research reports
  docs/assets/logo.jpg           the first logo, no longer shown
  pete-character/                Pete as a character: three badges, the character sheets and a portrait
  specs/sneaky-pete-spec.md      the technical specification
  catalog/sneaky-pete-50.json    the 50 catalog entries
  bench/recall-matrix.json       counted recall for the built checks
  src/core/                      types, canonical JSON, hashing, the seeded generator, formulas
  src/gate/                      the clock and the stop file
  src/graph/                     the security property graph and the nextjs-supabase adapter
  src/repo/                      the folder reader, the git index and history readers and the in-memory reader
  src/content/                   loads the catalog and the recall matrix
  src/checks/                    the built checks
  src/bench/                     the twin generator, the graph-app generator and the recall count
  src/report/                    the evidence chain, the scan and the plain-language report
  src/surfaces/                  the command line
  src/compliance/                the compliance check
  tests/                         fifteen test files and their shared helpers
  package.json  package-lock.json  tsconfig.json
```

The layout of the parts that are planned is in [specs/sneaky-pete-spec.md](./specs/sneaky-pete-spec.md), section 1.1.

---

## License

Sneaky Pete is released under the MIT License. The text is in [LICENSE.md](./LICENSE.md). [LEGAL.md](./LEGAL.md) says what the license leaves to you: test only with the system owner's permission, and follow the law where you are.

Copyright (c) 2026 Jesper Karlsson

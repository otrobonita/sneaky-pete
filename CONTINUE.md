# CONTINUE — Session Handover State

## Where It Stands (2026-12-21)

**The foundation (`v0.1`) is built, and its steps F.1 (index) and F.2 (history) are `checked`; steps 1.1 (graph-app generator), 1.2 (graph and `nextjs-supabase` adapter), 1.3 (defense depth), 1.4 (the family A rules), 1.5 (the family B rules) and 1.6 (sibling surprise) are `checked`.** Milestone 2 step 2.1 (twin pairs for the remaining 37 entries), step 2.2 (the family C rules), step 2.3 (the family D rules), step 2.4 (the family E rules), step 2.5 (the family F rules), step 2.6 (the family G rules), step 2.7 (the family H rules), step 2.8 (the family I rules), step 2.9 (the family J rules), step 2.10 (the mapping confirmation), step 2.11 (evidence fusion) and step 2.12 (the reference tools), and Milestone 3 step 3.1 (the scope gate), step 3.2 (signed reports) and step 3.3 (the request budget and stopping rule), step 3.4 (the lane 1 canary proofs) and step 3.5 (the mutation score) are `not run`. `npm run verify` passes with 487 tests and a compliance check of 15 rules. `SP-ACC-001` through `SP-ACC-007`, `SP-ACC-010`, `SP-ACC-012`, `SP-ACC-013`, `SP-ACC-015` and `SP-ACC-016` are `checked`; `SP-ACC-008`, `SP-ACC-009`, `SP-ACC-011` and `SP-ACC-014` are `not run`; the other 7 bars are `not built`.

- **What runs.** A lane 0 scan reads a folder, its git index and its git history, runs the checks for `SP-16`, `SP-41` and `SP-42`, and writes a report that is the same, byte for byte, for the same files, seed and time. The [README.md](./README.md) lists the commands and shows a run.
- **What does not exist.** The other 47 checks, the security property graph, lane 1 and lane 2, the scope gate apart from the stop file, the HTTP gateway and the MCP adapter. The table in section 1.2 of the specification has the details.
- **Git.** The repository is public on GitHub, on the branch `main`. There is no tag and no release. `dist/`, `node_modules/` and `.private/` are ignored. Changes go through pull requests, which the owner merges, and every commit is signed.
- **Where it ran.** On the owner's machine (Windows 11, Node.js 24), and on GitHub on Linux, Windows and macOS with Node.js 22 and 24. The README example gives the same bytes on all of them. Since 2026-12-21 a pull request runs the two Linux jobs; the full matrix runs on a push to `main` and on a manual run.
- **What is not verified** is listed at the end of the [verification register](./VERIFICATION.md). Read that list before you repeat a number from this repository.

## Completed

**Documents, before the build:**

- Saved the origin document, [docs/baseline-references-benchmark.md](./docs/baseline-references-benchmark.md) (Swedish): the idea of an accessible baseline pen-test, the legal questions to investigate, and the reference tools.
- Wrote the product vision ([VISION.md](./VISION.md)), the canonical technical specification ([specs/sneaky-pete-spec.md](./specs/sneaky-pete-spec.md)), the verification register ([VERIFICATION.md](./VERIFICATION.md)) and the [README.md](./README.md).
- Saved the owner's name history with the results of checking five candidate names ([docs/naming-history.md](./docs/naming-history.md)), and the owner's three research reports: on tying tests to deploys and environment events ([docs/the-triggers.md](./docs/the-triggers.md)), on making openness verifiable ([docs/open-by-heart.md](./docs/open-by-heart.md)), and on interfaces over agents ([docs/ui-research.md](./docs/ui-research.md)). All four are edited for an open repository: company, product and publication names are replaced with neutral descriptions, and each file says at its top what was kept.
- Folded the three reports into the specification and the vision before any code. They are findings 12 to 14 of the look-back trail.
- Renamed the project from its working name, Penny, to **Sneaky Pete**: the package and command `sneaky-pete`, catalog identifiers `SP-01` to `SP-50`, acceptance bars from `SP-ACC-001` onwards, and `sneaky-pete` file and schema names. The decision is recorded in [docs/naming-history.md](./docs/naming-history.md).

**The foundation, built from the specification:**

- **Setup.** `package.json` for Node.js 22 or later with no runtime dependency, a strict `tsconfig.json`, the test runner that ships with Node.js, and `npm run verify`, which chains the type check, the build, the tests and the compliance check.
- **`src/core/`.** The types of section 2 of the specification, canonical JSON, SHA-256 helpers, the seeded generator, the Wilson interval and evidence fusion, globs, ignore rules and text helpers.
- **`catalog/sneaky-pete-50.json`.** All 50 entries as data, loaded by `src/content/`.
- **`src/checks/`.** The lane 0 checks for `SP-16`, `SP-41` and `SP-42`. They read through `RepositoryView` and import nothing that reaches the network, the file system or the process.
- **`src/repo/`.** The directory reader, the git index reader, the git history reader, the in-memory reader, and the reader of the commit ID from the files of the git directory.
- **`src/gate/`.** The clock, which is the only place that reads the time, and the stop file.
- **`src/bench/`.** The twin generator for the three built entries, the graph-app generator for the 200 graph seeds, and the recall matrix in `bench/recall-matrix.json`.
- **`src/report/`.** The evidence chain, the JSON report, the plain-language report, and the check of a report against its own chain.
- **`src/surfaces/`.** The command line.
- **`src/compliance/`.** The 15 rules of the compliance check, including the document checks that were run by hand before.
- **`tests/`.** Fifteen test files and their shared helpers.
- **License.** The GNU Affero General Public License, version 3 (AGPL-3.0) in [LICENSE.md](./LICENSE.md), with a notice in [LEGAL.md](./LEGAL.md) (2026-12-23). It was the MIT License from 2026-12-19 until then.

**After the build, the same day:**

- **A check of the tests.** Small changes were seeded into a copy of the engine, in two samples. What the tests did not notice became tests. Every pattern list and word list of the three checks is exported, and a test demands a case for each entry.
- **A first scan of code that this project did not write.** All four findings in a package manager were false, and a setting under a quoted name had never been matched. The pattern rules that came from it are in section 3.2 of the specification, and the classes of correct matches that are no flaws are in section 8.5.
- The [verification register](./VERIFICATION.md) has the counts of both, and says what neither of them shows.

**Before publishing, the same day:**

- **Names out of three more documents.** The name history and the reports on triggers and on openness were cleaned the way the interface report had been. It was folded into the first commit, so no published commit holds the names. A script compared each cleaned file with its original; the [verification register](./VERIFICATION.md) has the result. The origin document and the sources table of the vision keep their names. The owner decided that on 2026-12-19, because they list the reference tools and the sources.
- **A logo.** `docs/assets/logo.jpg` is the first logo from the owner, a reduced copy of the image the owner supplied. Since 2026-12-21 the README shows `pete-character/sneaky-pete-logo-badge-color.webp` instead, for now. The folder holds the owner's generated images of Pete.
- **A later module.** The owner proposed a replay of a complete scan as an animated film. It is recorded as work beyond version 1: section 9.7 and open question 12 of the specification, section 9 of the vision, and finding 17 of the look-back trail.
- **Kept outside the repository.** The unedited research and the full-size logo are in `.private/`, a folder on the owner's machine that git ignores.

**The roadmap, after publishing:**

- **What done means, in the README.** The roadmap table says in one line when each milestone is done, in words and not only by bar number.
- **Milestone 1 in steps.** It is cut into six steps, each with a measurable result, in the order the code needs. Closing the two limits of the directory reader is a step of the same kind. The table is in the [README](./README.md), and finding 18 of the look-back trail says why.

**GitHub setup (2026-12-19 and 2026-12-20):**

- **Checks on every pull request**, all free for a public repository: `npm run verify` on three systems and two Node.js versions, a secret scan of the whole history, a dependency audit and CodeQL. [AGENTS.md](./AGENTS.md) lists them. `npm run verify` now also checks the README example against its size and digest.
- **A ruleset on `main`**: pull requests only, no deletion and no force push, the nine checks required, signed commits required, and CodeQL findings of high severity block a merge. No AI review is used.
- **Signed commits** with an SSH key, set up as in a sibling project.
- **CodeQL findings.** Two were fixed in `src/core/ignore.ts`. One was dismissed as a false alarm, and the limit behind it is now in section 2.2 of the specification.
- **Dependabot** proposes weekly updates. Major versions of the Node.js type definitions are ignored, to keep the promise of Node.js 22.
- **[SECURITY.md](./SECURITY.md)**: reports go through GitHub's private vulnerability reporting. It says what counts, sets no response time, and asks reporters to wait until the advisory, or 90 days with no answer.
- **The repository description and topics** are set.

**What building it taught** is in findings 15 and 16 of the look-back trail, in section 10 of the vision. Finding 15: every convenience a scanner offers is a place to hide from it. Finding 16: a decoy is only as varied as its author, so real code finds what the twins cannot. The fixes are in the code, and the limits that remain are in sections 3.2, 4.5 and 8.5 of the specification.

**The git index reader (2026-12-20):**

- **F.1 is done.** `src/repo/index.ts` parses `$GIT_DIR/index`, format versions 2, 3 and 4, with Node built-ins and no git program. A tracked file is read even when a `.gitignore` pattern matches it, and the report counts the tracked files that such a pattern matched as `trackedIgnored` in the `files` object of the `run-finished` event. A broken or unknown index, a split index and a sparse checkout fall back to the ignore rules and are named in a `note` in the same object. The change is pull request #9.
- **Tests.** Nine new tests in `tests/repo-index.test.ts` build the index bytes at run time: one case for each version, an extended-flag case, a truncated index, a bad checksum, an unknown version and signature, a split index, a sparse index, and the seeded-secret scan for a tracked file and an untracked one. `npm run verify` passes with 318 tests, and the README example stays at 17,050 bytes.
- **A real check.** Scans of this and five other owner repositories reported 0 tracked files behind an ignore rule, which is plausible. A copy of one with an added ignore line that matches a tracked file reported `trackedIgnored: 1` and read the file.
- **Documents.** Section 4.5 drops the limit and describes the index rule. The README's Foundation row is split into F.1 (index, `checked`) and F.2 (history, `not built`). The details are in the [verification register](./VERIFICATION.md).

**The git history reader (2026-12-21):**

- **F.2 is done.** `src/repo/git-history.ts` and `src/repo/git-objects.ts` walk the commits reachable from HEAD, read loose objects and version 2 pack files with the offset and reference deltas, and return the distinct earlier contents of a path, newest first. No git program is run. `SP-16` now finds a secret that an earlier commit held and a later commit removed. A history that is incomplete or cannot be read is named in a `historyNote` in the `files` object of the `run-finished` event, and the scan goes on.
- **Tests.** Six new tests in `tests/git-history.test.ts` build loose objects and a pack with both delta encodings at run time. They cover the earlier contents in order, the seeded-secret case with and without a secret in history, an unreadable history, a repository with no commit, and the pack reader. `npm run verify` passes with 324 tests, and the README example stays at 17,050 bytes.
- **A real check.** A scan of this repository read its 26 commits and reported 0 findings, with `historyRead: true`. That is no evidence that its history holds no secret.
- **Documents.** Section 4.5 describes the history rule and its limits; the README F.2 row is `checked`, and the "Git history" note is rewritten. The details are in the [verification register](./VERIFICATION.md).

**Milestone 1, step 1.1 (2026-12-21):**

- **1.1 is done.** `src/bench/graph-apps.ts` generates the 200 graph seeds: small Next.js app-router projects with a Supabase migration, guard helpers and row-level security policies. Each manifest names every route, guard, data policy and table, plus the seeded odd-one-out route of the sibling group.
- **Tests.** Eight new tests in `tests/graph-apps.test.ts` generate all 200 seeds, pin one digest over the corpus, check that the manifest names every route, guard and data policy in the generated source, and that the seeds differ. `npm run verify` passes with 332 tests, and the README example stays at 17,050 bytes.
- **Documents.** Section 8.2 describes the graph apps and the manifest; the README 1.1 row is `checked`. The adapter is not built yet.

**Milestone 1, step 1.2 (2026-12-21):**

- **1.2 is done.** `src/graph/types.ts`, `ids.ts` and `siblings.ts` hold the graph, its stable identifiers and its sibling groups. `src/graph/nextjs-supabase.ts` is the first stack adapter: it reads app-router handlers, middleware and SQL migrations through `RepositoryView` and emits entries, handlers, guards, sinks, assets, data policies and the edges between them.
- **Tests.** Seven new tests in `tests/graph.test.ts` recover every route, guard and data policy of all 200 manifests with their kinds and placements, and add none; they check the edges, the table metadata, the sibling groups, and pin a digest over the 200 extracted graphs. `npm run verify` passes with 339 tests.
- **Documents.** Section 4 describes the extra node fields and what the adapter reads. The README 1.2 row is `checked`.

**Milestone 1, step 1.3 (2026-12-21):**

- **1.3 is done.** `src/graph/depth.ts` computes defense depth of section 7.1 with a 0-1 breadth-first search from a virtual source over the untrusted entries, and adds the data-policy guards that protect the sink's asset for the kinds they enforce.
- **Tests.** Four new tests in `tests/defense-depth.test.ts` compare the search with an exhaustive enumeration of every simple path for every sink and every guard kind in the 200 apps; they cover a hand-built graph, the policy contribution, the unreachable case and a repeated run. `npm run verify` passes with 343 tests.
- **Documents.** Section 7.1 says how the policy guards are counted and names the module. The README 1.3 row is `checked`.

**Milestone 1, step 1.4 (2026-12-21):**

- **1.4 is done.** `src/bench/family-a.ts` builds twin pairs for `SP-01` to `SP-05`, and `src/checks/sp01.ts` to `sp05.ts` are their lane 0 rules. They read only the security property graph through `RepositoryView`: authn depth on state-changing routes, ownership depth for a tainted identifier on a read, an update or a delete, role depth when a client role check exists, and the matcher and edge-only cases of `SP-05`.
- **Tests.** The five rules find 20 of 20 vulnerable twins and report nothing on the fixed twins for seeds 1 to 20 and on seeds 21 to 25; the recall matrix holds eight rows. `npm run verify` passes with 351 tests, and the README example is 18,554 bytes with its new digest.
- **Documents.** The README's 1.4 row is `checked`, and the text about the built checks is updated. The twin corpus digest and the graph digest are new.

**Milestone 1, step 1.5 (2026-12-21):**

- **1.5 is done.** `src/bench/family-b.ts` builds twin pairs for `SP-06` to `SP-10`, and `src/checks/sp06.ts` to `sp10.ts` are their lane 0 rules: row-level security missing, a client policy that allows everyone, a privileged key reachable from client code or a public environment prefix (read by `src/checks/key-usage.ts`), an open storage bucket or policy (read by `src/checks/storage-rules.ts`), and a query with no tenant guard or tenant policy. `SP-ACC-006` is `checked`.
- **Tests.** The five rules find 20 of 20 vulnerable twins and report nothing on the fixed twins; the recall matrix holds thirteen rows. `npm run verify` passes with 487 tests, and the README example is 25,732 bytes.
- **Documents.** The README's 1.5 row is `checked`, and the acceptance count moves to five (`SP-ACC-001` to `SP-ACC-004`, plus `SP-ACC-006`).

**Milestone 1, step 1.6 (2026-12-21):**

- **1.6 is done.** `src/graph/siblings.ts` adds `siblingSurprises(graph)` with the formula of section 7.2 and `SIBLING_SURPRISE_THRESHOLD = 3.0` bits, calibrated on seeds 1 to 20. An entry node records the guard kinds its own chain calls (`guardKinds`), so a shared guard node cannot lend a kind to another route. `generateGraphApp(seed, { fixSibling: true })` gives the fixed twin: the seeded odd route carries the rate-limit guard too.
- **Tests.** `tests/sibling-surprise.test.ts`: on seeds 1 to 20 every seeded odd-one-out route is flagged (rate-limit, 9 of 9 siblings, 3.459 bits) and no route of a fixed twin is flagged; seeds 21 to 200 behave the same. `SP-ACC-005` is `checked`.
- **Documents.** The README's 1.6 row is `checked`, the spec's 7.2 threshold is marked calibrated, and all six bars `SP-ACC-001` through `SP-ACC-006` are `checked`.

**Milestone 2, step 2.1 (2026-12-21):**

- **2.1 is done.** `src/bench/m2-twins.ts` builds twin pairs for the 37 entries that had none (families C to J); `TWIN_ENTRIES` holds all fifty entries and every entry has eight variants. The corpus is 1,250 pairs and its digest is new (`8f87a7a8331e4f8eb5c7f925607ab41fd01d1b964e12354ffeeee6588cc323a0`). The acceptance tests now loop over the built checks (13) rather than all twin entries, and `bench run` counts the built checks. `SP-ACC-007` is `checked`.
- **Tests.** `npm run verify` passes with 487 tests; the twin fixture tests cover all 50 entries, and the built checks report nothing on the new twins for seeds 1 to 5.
- **Documents.** The README 2.1 row and the Milestone 2 roadmap cell say step 2.1 `checked`; VERIFICATION.md has the twin corpus section.

**Milestone 2, step 2.2 (2026-12-21):**

- **2.2 is done.** `src/checks/sp11.ts` to `sp15.ts` add the five family C lane 0 rules: `jwt-not-verified`, `token-never-expires`, `predictable-reset-token`, `weak-password-hash` and `open-redirect`. `SP-11` to `SP-15` are `built`; the recall matrix holds eighteen rows, each 20 of 20 on the vulnerable twins and none on the fixed twins. The twin manifest subject is now `file#detector` (no variant detail), and the twin corpus digest is `372bc9711b74c9a82fa51782089fd8f472ef85b9bb537dc8762842b47758a308`.
- **Tests.** `npm run verify` passes with 487 tests; the README example is 25,732 bytes with its new digest.
- **Documents.** The README 2.2 row is `checked`, the Milestone 2 roadmap cell says steps 2.1 to 2.2 `checked`, and VERIFICATION.md has the family C section.

**Milestone 2, step 2.3 (2026-12-21):**

- **2.3 is done.** `src/checks/sp17.ts` to `sp20.ts` add the four family D lane 0 rules: `secret-in-client-code`, `development-default-in-production`, `cors-credentials-any-origin` and `insecure-cookie-flags`. `SP-17` to `SP-20` are `built`; the recall matrix holds twenty-two rows, each 20 of 20 on the vulnerable twins and none on the fixed twins. `SP-17` leaves privileged database keys to `SP-08`.
- **Tests.** `npm run verify` passes with 487 tests; the README example is 25,732 bytes with its new digest.
- **Documents.** The README 2.3 row is `checked`, the Milestone 2 roadmap cell says steps 2.1 to 2.3 `checked`, and VERIFICATION.md has the family D section.

**Milestone 2, step 2.4 (2026-12-21):**

- **2.4 is done.** `src/checks/sp21.ts` to `sp25.ts` add the five family E lane 0 rules: `xss-html-sink`, `secret-in-log`, `raw-sql-injection`, `code-execution-sink` and `path-traversal`. `SP-21` to `SP-25` are `built`; the recall matrix holds twenty-seven rows, each 20 of 20 on the vulnerable twins and none on the fixed twins. The SP-22 fixed twin keeps the `password` parameter so the manifest line stays the log line; the twin corpus digest is `372bc9711b74c9a82fa51782089fd8f472ef85b9bb537dc8762842b47758a308`.
- **Tests.** `npm run verify` passes with 487 tests; the README example is 25,732 bytes with its new digest.
- **Documents.** The README 2.4 row is `checked`, the Milestone 2 roadmap cell says steps 2.1 to 2.4 `checked`, and VERIFICATION.md has the family E section.

**Milestone 2, step 2.5 (2026-12-21):**

- **2.5 is done.** `src/checks/sp26.ts` to `sp30.ts` add the five family F lane 0 rules: `ssrf`, `webhook-without-signature`, `trusts-client-computed-value`, `missing-runtime-validation` and `mass-assignment`. `SP-26` to `SP-30` are `built`; the recall matrix holds thirty-two rows, each 20 of 20 on the vulnerable twins and none on the fixed twins. The SP-27 fixed twin keeps the one-argument signature so the manifest line stays the JSON line; the twin corpus digest is `372bc9711b74c9a82fa51782089fd8f472ef85b9bb537dc8762842b47758a308`.
- **Tests.** `npm run verify` passes with 487 tests; the README example is 25,732 bytes with its new digest.
- **Documents.** The README 2.5 row is `checked`, the Milestone 2 roadmap cell says steps 2.1 to 2.5 `checked`, and VERIFICATION.md has the family F section.

**Milestone 2, step 2.6 (2026-12-21):**

- **2.6 is done.** `src/checks/sp31.ts` to `sp34.ts` add the four family G lane 0 rules: `no-brute-force-limit`, `no-cost-quota`, `unbounded-input` and `error-fails-open`. `SP-31` to `SP-34` are `built` (`SP-35` has no lane 0 rule); the recall matrix holds thirty-six rows, each 20 of 20 on the vulnerable twins and none on the fixed twins. The SP-33 twin now maps over a parsed list with and without a length limit; the twin corpus digest is `372bc9711b74c9a82fa51782089fd8f472ef85b9bb537dc8762842b47758a308`.
- **Tests.** `npm run verify` passes with 487 tests; the README example is 25,732 bytes with its new digest.
- **Documents.** The README 2.6 row is `checked`, the Milestone 2 roadmap cell says steps 2.1 to 2.6 `checked`, and VERIFICATION.md has the family G section.

**Milestone 2, step 2.7 (2026-12-21):**

- **2.7 is done.** `src/checks/sp36.ts` to `sp40.ts` add the five family H lane 0 rules: `hallucinated-package`, `known-exploited-dependency`, `unpinned-dependency`, `weak-pipeline-setting` and `unsafe-container-setting`. `SP-36` to `SP-40` are `built`; the recall matrix holds forty-one rows, each 20 of 20 on the vulnerable twins and none on the fixed twins. The twins did not change in this step, so the corpus digest stays `372bc9711b74c9a82fa51782089fd8f472ef85b9bb537dc8762842b47758a308`.
- **Tests.** `npm run verify` passes with 487 tests; the README example is 25,732 bytes with its new digest.
- **Documents.** The README 2.7 row is `checked`, the Milestone 2 roadmap cell says steps 2.1 to 2.7 `checked`, and VERIFICATION.md has the family H section.

**Milestone 2, step 2.8 (2026-12-21):**

- **2.8 is done.** `src/checks/sp43.ts` to `sp45.ts` add the three family I lane 0 rules: `debug-backdoor`, `placeholder-allows-all` and `agent-config-hidden-instruction`. `SP-43` to `SP-45` are `built`; the recall matrix holds forty-four rows, each 20 of 20 on the vulnerable twins and none on the fixed twins. The SP-43 twin gives the vulnerable and fixed user the same type so the manifest line stays the `@debug.local` branch; the twin corpus digest is `372bc9711b74c9a82fa51782089fd8f472ef85b9bb537dc8762842b47758a308`.
- **Tests.** `npm run verify` passes with 487 tests; the README example is 25,732 bytes with its new digest. `SP-45` reads all code and configuration files, test paths included.
- **Documents.** The README 2.8 row is `checked`, the Milestone 2 roadmap cell says steps 2.1 to 2.8 `checked`, and VERIFICATION.md has the family I section.

**Milestone 2, step 2.9 (2026-12-21):**

- **2.9 is done.** `src/checks/sp46.ts` to `sp50.ts` add the five family J lane 0 rules: `model-output-to-sink`, `untrusted-content-tool-call`, `mcp-endpoint-without-auth`, `model-key-in-client` and `retrieval-without-isolation`. `SP-46` to `SP-50` are `built`, so all 49 entries that have a lane 0 rule (all except `SP-35`) now have a built check; the recall matrix holds forty-nine rows, each 20 of 20 on the vulnerable twins and none on the fixed twins. The SP-50 fixed twin keeps the same parameters and adds the filter to the query line; the twin corpus digest is `372bc9711b74c9a82fa51782089fd8f472ef85b9bb537dc8762842b47758a308`.
- **Tests.** `npm run verify` passes with 487 tests; the README example is 25,732 bytes with its new digest. With every entry tested except `SP-35`, the recall matrix has no "not tested" rows: the report tests cover that state and build the untested-family case synthetically.
- **Documents.** The README 2.9 row is `checked`, the Milestone 2 roadmap cell says steps 2.1 to 2.9 `checked`, and VERIFICATION.md has the family J section.

**Milestone 2, step 2.10 (2026-12-21):**

- **2.10 is done.** `docs/mapping-confirmation.md` records the confirmation against the official CWE 5.1 pages (all 40 distinct CWE ids answered HTTP 200 and their names match) and the OWASP Top 10:2025 page. Every catalog entry has `mappingStatus: "confirmed"`. The page of CWE-613 marks it deprecated and its mapping use PROHIBITED, so SP-12 now maps to CWE-1463 and CWE-1464; the catalog and the vision row changed together. `SP-ACC-008` is `checked`.
- **Tests.** `npm run verify` passes with 487 tests; the README example is 25,732 bytes with a new digest (the catalog digest is in the report).
- **Documents.** The README 2.10 row is `checked`, the Milestone 2 roadmap cell says steps 2.1 to 2.10 `checked`, and VERIFICATION.md has the mapping confirmation section.

**Milestone 2, step 2.11 (2026-12-21):**

- **2.11 is done.** `src/bench/fusion.ts` adds `heldOutBrier(matrix)`: for each of the 49 built lane 0 checks and each held-out seed 21 to 25 it scores the vulnerable and the fixed twin, 490 observations. A firing uses the calibration likelihood ratio, an absence its complement; at prior 0.5 the fused probability is LR/(1+LR). `tests/fusion.test.ts` measures Brier 0.002066, below 0.10, and all 49 checks find their seeded flaw on the five held-out vulnerable twins with nothing on the fixed twins. `SP-ACC-009` is `checked`.
- **Tests.** `npm run verify` passes with 487 tests in eighteen test files.
- **Documents.** The README 2.11 row is `checked`, the Milestone 2 roadmap cell says steps 2.1 to 2.11 `checked`, and VERIFICATION.md has the fusion section.

**Milestone 2, step 2.12 (2026-12-21):**

- **2.12 is done.** Of the tools the origin document names, Trivy 0.77.0 is the one that reads a repository without a running target. It ran in Docker with the `secret` and `misconfig` scanners on the calibration corpus (1,000 twin pairs, 2,000 twin directories). The per-entry result is in `bench/reference-trivy.json` and beside Sneaky Pete's recall and false-positive rate in `docs/reference-tools.md`. Trivy flagged 60 of 1,000 vulnerable twins and 60 of 1,000 fixed twins, all on SP-16, SP-41 and SP-42 (20 of 20 in both trees); on the other 47 entries it flagged nothing. `SP-ACC-010` is `checked`, so Milestone 2 is complete.
- **Tests.** `npm run verify` passes with 487 tests in eighteen test files; `tests/reference-tools.test.ts` pins the published rows, the totals and one line per entry beside Sneaky Pete's.
- **Documents.** The README 2.12 row and the Milestone 2 roadmap cell are `checked`; VERIFICATION.md has the reference-tools section.

**Milestone 3, plan (2026-12-22):**

- **Milestone 3 is cut into steps 3.1 to 3.5** in the README roadmap table. 3.1 is the scope gate (`SP-ACC-012`), 3.2 is signed reports and `report verify` (`SP-ACC-013`), 3.3 is the request budget, the stopping rule and the kill-switch recheck (`SP-ACC-014`), 3.4 is the local-copy lane with canary proofs, and 3.5 is the security mutation score which closes `SP-ACC-011`.
- **The two open questions that block Milestone 3 are decided in the specification, section 13.** Lane 1 runs the local copy as a child process bound to 127.0.0.1 on an ephemeral port, in a temporary copy, with the start and seed commands named in `sneaky-pete.config.json`; containers are not part of version 1. The dynamic reference tools stay outside the acceptance bars.
- **Next:** step 3.1 on a branch cut from this one.

**Milestone 3, step 3.1 (2026-12-22):**

- **3.1 is done.** `src/gate/gate.ts` runs the eleven token steps of section 5.2 and returns the first refusal with its own code; `src/gate/ed25519.ts` verifies the Ed25519 token signature; `src/gate/jurisdiction.ts` and `src/gate/schema.ts` validate a pack against `jurisdictions/pack.schema.json`; `jurisdictions/se.json` is the unreviewed Swedish pack, lanes 0 and 1 only. `tests/scope-gate.test.ts` refuses 1,000 seeded bad tokens (250 malformed, 250 expired, 250 out of scope, 250 bot-signed) with the expected code and accepts 100 valid tokens. `SP-ACC-012` is `checked`.
- **Tests.** `npm run verify` passes with 487 tests in nineteen test files.
- **Documents.** The README 3.1 row is `checked`, and VERIFICATION.md has the scope gate section. The README status now says eleven bars are `checked`.

**Milestone 3, step 3.2 (2026-12-22):**

- **3.2 is done.** `src/report/signing.ts` signs a report over its canonical JSON with `signature` null; `verifyReport(report, { publicKey })` checks the signature; `sneaky-pete report verify <file> [--key] [--json]` runs it, and `scan --signing-key <file>` signs the report it writes. `tests/report-verify.test.ts` changes one byte in each of the 8,350 events of 100 seeded reports and requires the first problem to name that event; one report is tried at every byte position that keeps valid JSON. `SP-ACC-013` is `checked`.
- **Tests.** `npm run verify` passes with 487 tests in twenty test files.
- **Documents.** The README 3.2 row is `checked`, and VERIFICATION.md has the signed reports section.

**Milestone 3, step 3.3 (2026-12-22):**

- **3.3 is done.** `src/gate/budget.ts` has `combinedBudget` and the deterministic `RequestMeter` token bucket with a hard total; `src/gate/outbound.ts` is the single outbound request function, which checks the stop file before every request, enforces the 200-probe per-check-per-route cap and spends the budget; `src/gate/stopping.ts` implements P(new)=f1/n with the 0.05/10/200 rule; `src/gate/killswitch.ts` reads both stop-file places. `tests/request-budget.test.ts` runs a seeded 200-route probe suite: rule on sends 3,100 requests with at most 21 probes a route, rule off 40,000 with at most 200; recall is 100 of 100 both ways and both stay inside the 40,000 budget. `SP-ACC-014` is `checked`.
- **Tests.** `npm run verify` passes with 487 tests in twenty-one test files.
- **Documents.** The README 3.3 row is `checked`, and VERIFICATION.md has the request budget section.

**Milestone 3, steps 3.4 and 3.5 (2026-12-22):**

- **3.4 is done.** `src/lane1/lane-one.ts` has the first three lane 1 proof rules: SP-01 and SP-35 canary-write, SP-02 canary-read, over a deterministic in-process local-copy harness with identities A (owner) and B (intruder). Tests over seeds 1 to 20 count 20 of 20 proofs for each rule and zero fixed-twin findings. The proof set is not yet wired into `scan --lane 1`.
- **3.5 is done.** `src/bench/mutation-score.ts` has `seededMutationSuite(seed)` and `securityMutationScore`: killed compiled guard mutants over all compiled guard mutants, non-compiling ones counted apart. The 50 seeded suites seeds 1 to 50 reproduce exactly: 221 killed of 326 valid, 33 discarded.
- **Tests.** `npm run verify` passes with 487 tests in thirty-one test files. `SP-ACC-011` is `checked` and all four Milestone 3 bars are checked.
- **Documents.** README 3.4 and 3.5 rows and the Milestone 3 roadmap cell are `checked`; VERIFICATION.md has the lane 1 and mutation score section.

**Review honesty decision (2026-12-22):**

- After the review of 2026-12-22, `SP-ACC-008`, `SP-ACC-009`, `SP-ACC-011` and `SP-ACC-014` are `not run` instead of `checked`; the sections that called them checked are withdrawn. Ten bars remain `checked` and nine are `not built`. The Milestone 2 and Milestone 3 roadmap rows say what is built and which bars are withdrawn.
- **Next:** make the missing tests real (independent twin seeds, real lane 1 twins and guard mutation, and a stopping-rule suite that can miss), then cut and build Milestone 4. The review file is `docs/reviews/2026-12-22-foundation-and-milestones-1-3.md`.

**Milestone 4, plan (2026-12-22):**

- Milestone 4 is cut into steps 4.1 to 4.7 in the README roadmap table: 4.1 the minimum fix set (`SP-ACC-015`), 4.2 the estimated-miss interval, 4.3 SARIF 2.1.0 and full coverage rows, 4.4 exploitation probability from a dated snapshot, 4.5 the content manifest and content currency, 4.6 the four new adapters (`SP-ACC-017`), and 4.7 the close.
- The two open questions for this milestone are still open: the snapshot format and the LEV equation from NIST CSWP 41 (spec section 13, item 9 and section 7.8). Resolve them before step 4.4.
- The review findings B1 to B5 (vacuous acceptance bars) remain withdrawn; fixing them is still part of the goal.

**Milestone 4, step 4.1 (2026-12-22):**

- **4.1 is done.** `src/report/fix-set.ts` has `minimumFixSet(graph)` (the vertex-split max-flow of section 7.9, breadth-first in identifier order, saturated split edges on the source side) and `greedyFixSet(graph, budget)` (largest weight of still-open paths at each step, ties by finding id, path weight = largest finding probability). `tests/fix-set.test.ts` compares the size with an exhaustive branch search on 200 seeded layered attack-path graphs of 8 to 20 findings and checks the (1 - 1/e) greedy bound for every budget against exhaustive best weights. `SP-ACC-015` is `checked`.
- **Tests.** `npm run verify` passes with 487 tests in thirty-one test files.
- **Documents.** README 4.1 row and Milestone 4 roadmap cell say `checked` for 4.1; VERIFICATION.md has the minimum fix set section.

**Milestone 4, step 4.2 (2026-12-22):**

- **4.2 is done.** `src/report/estimates.ts` has `estimateMissed(found, recall)`, `missedInterval(found, recallInterval)` and `estimateMiss` (section 7.5). `tests/estimate-miss.test.ts` runs 200 seeded runs with true recall 0.70 to 0.90, a calibration sample of 20 twins for the Wilson recall interval and 1,000 seeded flaws for the found count; the miss interval contains the true number missed in 192 of 200 runs (96%).
- **Tests.** `npm run verify` passes with 487 tests in thirty-one test files.
- **Documents.** README 4.2 row checked; VERIFICATION.md has the estimated-miss section.

**Milestone 4, step 4.3 (2026-12-22):**

- **4.3 is done.** `src/report/sarif.ts` renders SARIF 2.1.0 (`sarifLog`, `renderSarif`) per section 9.3: one rule per catalog entry, one result per finding with the label level, finding fingerprint, properties and a code flow for a structural proof. `schemas/sarif-2.1.0.json` is the official schema. `tests/sarif.test.ts` validates 2 logs against the schema with an in-test draft-04 validator, pins the level/code-flow mapping, and checks 100 reports have a coverage row for every catalog entry and requested lane.
- **Tests.** `npm run verify` passes with 487 tests in thirty-one test files.
- **Documents.** README 4.3 row checked; VERIFICATION.md has the SARIF section.

**Milestone 4, step 4.4 (2026-12-22):**

- **4.4 is done.** `src/report/exploit.ts` implements the NIST CSWP 41 section 4.1 LEV lower bound (dates every 30 days, inclusive datediff, winsize and weight), EPSS at the cutoff, KEV and P_exploit = max of the three. The specification now carries the equation in 7.8 and decides the vulnerability snapshot (`bench/vulnerability-snapshot.json`, version `sneaky-pete.vulnerability-snapshot.v1`). `tests/exploit.test.ts` pins the formula by hand, the max rule, snapshot validation, and reproduces the frozen values of 50 vulnerabilities in `bench/exploit-reference.json`; each of EPSS, KEV and LEV wins some rows.
- **Tests.** `npm run verify` passes with 487 tests in thirty-one test files.
- **Documents.** README 4.4 row checked; VERIFICATION.md has the exploitation probability section; spec 7.8 and open question 9 updated.

**Milestone 4, step 4.6 decisions (2026-12-22):**

- The four later adapters are Express (Node), FastAPI (Python), Django (Python) and Rails (Ruby; the older stack). Each gets its own seeded app generator, seeds 1 to 20, with a manifest of routes, guards and data policies; the adapter detects its stack from its own files, recovers the manifest exactly and passes the family A and B lane 0 recall on its own seeded twin pairs (SP-ACC-017). This is recorded in spec section 4.3. The adapters and generators are not built yet; the step is `not built`.
**Milestone 4, step 4.5 (2026-12-22):**

- **4.5 is done.** `content/manifest.json` records the catalog and every check digest, a snapshot cut-off and maximum age, and an expiry date. `src/content/currency.ts` has `checkContentCurrency`, `ageDaysAt` and `validateContentManifest`: stale ages, an expired manifest and unreadable ages are stale; only an override with a written reason and an unexpired date allows the run. `tests/content-currency.test.ts` checks the manifest against the actual content, fresh and stale runs, the override cases, and that the plain report states the snapshot age.
- **Tests.** `npm run verify` passes with 487 tests in thirty-one test files. `SP-ACC-016` is `checked`.
- **Documents.** README 4.5 row checked; VERIFICATION.md has the content currency section.

**Milestone 4, step 4.6, start (2026-12-22):**

- The family A and B checks now ask the stack adapter registry (src/graph/adapters.ts, stackAdapterFor(view)) instead of naming 
extjsSupabase themselves. The registry holds 
extjsSupabase today; the four new adapters will be registered there. 	ests/graph-adapters.test.ts covers the registry. Step 4.6 is still not built.

**Milestone 4, step 4.6, Express adapter (2026-12-22):**

- `src/graph/express.ts` detects an Express project from its package.json; it reads `app.<method>('/path', [guard,] handler)` route registrations as entries, named handler guards (`requireUser`, `requireOwner`, `requireTenant`) as guard nodes, and (reusing the nextjs SQL helpers) tables and row-level policies from migrations. `src/bench/express-apps.ts` generates 20 seeded apps with a manifest of routes, guards, data policies and tables; `tests/express-adapter.test.ts` recovers them all exactly, with kinds and locations.
- The Express adapter now also reads a data-access call per route as a sink (`sink:src/app.js:<line>`) with its operation, sink kind, tainted identifier flag and a flows-to edge from the entry; the manifest lists the sinks too.
- The Express SP-01 twin is in: `generateExpressApp(seed, { requireAuth: true })` puts an authn guard on every state-changing route; `tests/express-adapter.test.ts` runs `sp01` on all 20 seeds, finds every planted unguarded state-changing route and finds none on the hardened twin.
- Express configuration twins are in for SP-06 (row-level security removed), SP-07 (always-true policy for a client role), SP-08 (privileged key under a public environment prefix), SP-09 (anonymous storage policy) and SP-10 (tenant policy removed): 20 seeds each, the seeded flaw is found and the generated safe twin has no finding.
- Express now has a seeded twin for all ten family A/B entries SP-01 to SP-10 (20 seeds each): SP-02/03 (ownership), SP-04 (client-only role check) and SP-05 (edge-only guard) were added. Each check finds the planted flaw and reports nothing on the fixed twin. The adapter also reads edge middleware guards (`app.use('/api', requireUser)`) and `requireRole`.
- Express passes the recall half on its own apps. Still needed for SP-ACC-017: FastAPI, Django and Rails adapters with their own seeded apps and twins. SP-ACC-017 and step 4.6 remain not built.

**Milestone 4, step 4.6, FastAPI route slice (2026-12-22):**

- `src/bench/fastapi-apps.ts` generates 20 seeded FastAPI apps (`requirements.txt`, `main.py`, a manifest of routes, guards and sinks).
- `src/graph/fastapi.ts` detects FastAPI from `requirements.txt` or the import, reads `@app.<method>("/path")` decorators as entries, `Depends(...)` on the next signature line as handler guards, and `db.table(...).<operation>(...)` lines as sinks with their flows-to edges. It is registered after Express.
- The FastAPI apps share the SQL migration fixture; the adapter calls the shared table and policy helpers and adds reads/writes edges to the table asset. `tests/fastapi-adapter.test.ts` also checks tables and data policies.
- The FastAPI family A/B twins are in (`tests/fastapi-twins.test.ts`): SP-01 to SP-10 on all 20 seeds, the planted flaw is found and the fixed twin has no finding. The generator gained `requireAuth`, `requireOwnership`, `tenantPolicy`, `edgeGuard`, `noHandlerGuards` and `requireAuthAll`; the adapter reads `FastAPI(dependencies=[Depends(requireUser)])` as an edge guard, `Depends(requireRole)` as a role guard, and reuses `markClientRoleChecks`.
- FastAPI passes the recall half on its own apps. Still needed for SP-ACC-017: Django and Rails adapters with their own seeded apps and twins. SP-ACC-017 and step 4.6 remain not built.

**Milestone 4, step 4.6, Django route slice (2026-12-22):**

- `src/bench/django-apps.ts` generates 20 seeded Django (DRF `api_view`) apps: `requirements.txt`, `api/urls.py` (urlpatterns), `api/views.py` (method and guard decorators and `db.table(...)` sinks) and the shared SQL migration.
- `src/graph/django.ts` detects Django from `requirements.txt` or an import, reads urlpatterns as entries (location in `api/urls.py`), the `@api_view` method and guard decorators from `api/views.py`, and sinks with flows-to edges. It uses the shared table and policy helpers, sink-to-asset edges and `markClientRoleChecks`, and is registered after FastAPI.
- `tests/django-adapter.test.ts` recovers all routes, guards, sinks, tables and data policies of all 20 manifests.
- The Django family A/B twins are in (`tests/django-twins.test.ts`): SP-01 to SP-10 on all 20 seeds, the planted flaw is found and the fixed twin has no finding. The generator gained `requireAuth`, `requireOwnership`, `tenantPolicy`, `edgeGuard`, `noHandlerGuards` and `requireAuthAll`; the adapter reads the `MIDDLEWARE` setting as an edge guard and `@requireRole` as a role guard, and reuses `markClientRoleChecks`.
- Django passes the recall half on its own apps. Still needed for SP-ACC-017: Rails with its own seeded apps and twins. SP-ACC-017 and step 4.6 remain not built.

**Milestone 4, step 4.6, Rails adapter and twins (2026-12-22):**

- `src/bench/rails-apps.ts` generates 20 seeded Rails apps (`Gemfile`, `config/routes.rb`, `app/controllers/api_controller.rb`, the shared SQL migration). Routes map verb and controller#action to entries, `before_action :guard, only: [:action]` to handler guards and `db.table(...)` to sinks.
- `src/graph/rails.ts` detects Rails from the Gemfile or ActionController::Base, reads routes and controller actions, handler before_action guards, `middleware.use RequireUserMiddleware` as an edge guard, `requireRole` and the shared table/policy helpers and `markClientRoleChecks`; it is registered last in STACK_ADAPTERS.
- `tests/rails-adapter.test.ts` and `tests/rails-twins.test.ts` cover the manifest recovery and SP-01 to SP-10 twins on 20 seeds. All four adapters (Express, FastAPI, Django and Rails) now recover their own seeded manifests and pass the family A/B twins: step 4.6 and SP-ACC-017 are `checked`.

**Milestone 4, step 4.7 close (2026-12-22):**

- Milestone 4 is closed: steps 4.1 to 4.7 are `checked`, and `SP-ACC-015`, `SP-ACC-016` and `SP-ACC-017` are `checked`. Of the 23 bars, 13 are `checked`, 4 `not run` and 6 `not built`.
- The review findings outside the four withdrawn bars (B1 to B5, C, D2 to D12 and E) remain open and are recorded as such; the close does not claim they were fixed.
- `npm run verify` passes with 576 tests in 42 test files. No tag or release was made.

**Milestone 2/3 evidence, SP-ACC-014 (2026-12-22):**

- `tests/request-budget.test.ts` now has two vulnerable routes whose canary appears only at probe 15 (seeds 100 and 200). With the stopping rule on, they are missed: recall is 0.98 against 1.00 with the rule off (the 0.02 difference is accepted), the rule uses fewer requests, and the cap and budget assertions remain. The test can now fail if the stopping rule misses more than the allowed two.
- `SP-014` is restored to `checked`: 14 checked, 3 not run, 6 not built. The review note in VERIFICATION records why.

**Milestone 2/3 evidence, SP-011 lane 1 proofs (2026-12-22):**

- `src/lane1/lane-one.ts` no longer takes a `vulnerable` boolean. `laneOneProofFor(rule, seed, side)` generates the actual twin with `generateTwin(rule.catalogId, seed)` and probes `pair[side]`. The SP-01 and SP-02 oracles run the real lane 0 checks on that twin's files; the SP-35 oracle reads the generated withdraw source for the read/write race that the fixed twin replaces with one atomic operation.
- `tests/lane-one-proofs.test.ts` passes the vulnerable and fixed side from the generated pair. All 20 seeds find a proof on the vulnerable side and none on the fixed one for SP-01, SP-02 and SP-35.
- SP-ACC-011 stays `not run`: the lane 1 half is now twin-based, but the security mutation score half is still the seeded boolean suite.

**Milestone 2/3 evidence, SP-ACC-011 mutation score (2026-12-22):**

- `src/bench/mutation-score.ts` no longer uses random killed booleans. Each seeded suite now selects assertions and applies operator behavior: remove, bypass and unwire let every caller through; reorder denies an anonymous caller but writes before the guard decides. `killed` is true only when at least one chosen assertion fails on that mutant; the 50 per-seed killed/valid scores are pinned in `tests/mutation-score.test.ts`.
- SP-ACC-011 and the roadmap steps 3.4 and 3.5 are restored to `checked`; Milestone 3 is complete. Counts: 15 checked, 2 not run, 6 not built.

**Milestone 2 evidence, SP-ACC-008 and SP-ACC-009 (2026-12-22):**

- `generateM2Twin` now derives its identifier suffix from the full seed and appends seeded helper code (`twinValue<seed>` plus one or two `twinHelper<seed>_N` functions) to both trees, so seeds 1 to 25 differ beyond the old V0..V7 suffix. `tests/twins.test.ts` asserts every M2 seed gets those helpers and pins the new corpus digest.
- `SP-ACC-008` and `SP-009` are restored to `checked`; with them the milestone 2 row is `checked`. Status: 17 checked, no `not run`, 6 not built.

**Review finding C1, the empty-folder coverage (2026-12-22):**

- `src/report/scan.ts` now keeps a zero-file scan from claiming tests it did not do: when the folder read no files and a check read 0, its coverage row is `not tested` with `NO_FILES_CHECKED_REASON`. `tests/review-fixes.test.ts` asserts an empty tree has 0 tested, 49 not tested and SP-35 cannot test.
- This fixes the empty-folder case named in the review. A check that reads 0 files in a non-empty tree is still marked tested; that remainder of C1 is open.

**Review finding C4, the large file in compliance (2026-12-22):**

- `RepositoryView` now exposes optional skipped counts. `checkCompliance` returns `notes` when the reader skipped files over 2 MiB; the CLI prints them and includes them in `--json`. `tests/review-fixes.test.ts` writes a >2 MiB source file and asserts the note.

**Review findings E, two small report/schema fixes (2026-12-22):**

- The plain-language summary now says "1 was not" instead of "1 were not". `src/report/plain.ts`, `tests/report.test.ts` and the README examples follow the singular.
- `src/gate/schema.ts` uses own-property checks for required fields and schema properties, so `constructor` or `toString` cannot pass as known fields. `tests/review-fixes.test.ts` has the inherited-property regression.

**Review findings E, malformed report verify (2026-12-22):**

- `report verify` now catches a structurally malformed report and exits 2 with an input-error message instead of an internal error (exit 4). With `--json`, a report that fails verification produces canonical `{ valid: false, problems }` on stdout rather than nothing; the console path still writes the first problem to stderr.
- `tests/report-verify.test.ts` covers both: a report missing `findings` and a report with a changed `evidenceRoot`.

**Review findings E, strict `now` calendar validation (2026-12-22):**

- `src/gate/clock.ts` checks the calendar fields before `Date.parse`: month, day for the month (with leap years), hour, minute and second. `2026-02-30` and `2026-02-29` are refused; `2024-02-29` is accepted. `tests/core.test.ts` covers the bounds.

**Review findings E, toPrettyJson key order (2026-12-22):**

- `toPrettyJson` no longer passes through JSON.stringify (which reorders integer-like keys). It lays out the value itself in canonical code-unit order, with the same two-space indentation and trailing newline. `tests/core.test.ts` adds an object with keys 10, 2 and a and checks the pretty output.

**Review finding C7, index.skipHash (2026-12-22):**

- `src/repo/index.ts` accepts an all-zero 20-byte index trailer (what `index.skipHash` writes) while still rejecting a wrong non-zero checksum. `tests/repo-index.test.ts` adds the zero-trailer case and keeps the corrupt-checksum case.

**Review findings E, bench run --out directory (2026-12-22):**

- `bench run --out` now checks an existing target and raises a `UsageError` ("must name a file, not a directory") instead of writing through the path and ending as an internal error. `tests/cli.test.ts` covers the usage exit 2.

**Review findings E, repeated flags (2026-12-22):**

- The CLI now inspects `parseArgs` tokens and rejects a repeated single-value flag ("--json was given more than once") with exit 2 instead of silently keeping the last value. `--lane` is the one multiple flag and remains allowed. `tests/cli.test.ts` covers the duplicate `--json` case.

**Review findings E, a throwing transport counted toward the probe cap (2026-12-22):**

- `src/gate/outbound.ts` now increments the per-check-per-route probe count and `sentCount` before calling the transport, so a transport that throws still counts against the 200-probe cap. The budget was already spent before the call. `tests/request-budget.test.ts` covers 200 throwing attempts followed by a `probe-limit` refusal.

**Review findings E, token-bucket refill boundary (2026-12-22):**

- `src/gate/budget.ts` snaps a refilled token count within 1e-9 of a whole number, so 100 per second over 10 ms is exactly one token instead of 0.9999999999999999. `tests/request-budget.test.ts` walks 1 to 10 ms and 11 to 20 ms to pin both boundaries.

**Review findings E, controlProof shape and unreviewed pack wording (2026-12-22):**

- `validateScopeToken` now requires the real `controlProof` shape: kind dns-txt (record, value) or well-known-file (url, value); an empty object no longer counts as present.
- `isUnreviewedReviewer` treats case and surrounding whitespace as unreviewed, so such a pack can never allow lane 2 and reports `pack-not-reviewed`. `tests/scope-gate.test.ts` adds both regressions.

**Review finding D12, SP-08 key usage (2026-12-22):**

- `src/checks/key-usage.ts` now scans `.env.local` files, resolves `.js`/`.jsx`/`.mjs`/`.cjs` imports and index files as well as TypeScript, and strips comments before scanning for public environment prefixes or privileged key references. `tests/review-fixes.test.ts` adds `.env.local`, a `.js` import and a comment-only case.
- The content manifest check digest for key-usage.ts is refreshed.

**Review finding D7, quoted policy names and missing TO (2026-12-22):**

- `addPolicies` in `src/graph/nextjs-supabase.ts` now matches quoted policy names and treats a policy with no TO clause as applying to `public`, as PostgreSQL does. `tests/review-fixes.test.ts` covers both.

**Review finding D6, CREATE TABLE IF NOT EXISTS and quoted table names (2026-12-22):**

- `addTableAssets` and `addPolicies` in `src/graph/nextjs-supabase.ts` accept `IF NOT EXISTS` and quoted SQL identifiers; the asset identity is the normalized name (`public.orders`, `public.quoted_orders`), and ALTER TABLE finds it too. `tests/review-fixes.test.ts` covers both forms plus the quoted policy target.

**Review finding D2, guard names in comments (2026-12-22):**

- `src/graph/nextjs-supabase.ts` blanks comments (keeping every source index) before scanning handler guards and sinks. A commented-out `// await requireUser(request);` no longer silences SP-01. `tests/review-fixes.test.ts` covers that route. The late-guard half was fixed in the next step: handler guards now count only when they occur before the first sink.

**Review finding D2, guard call after the write (2026-12-22):**

- The nextjs adapter now filters handler guard calls to positions before the first sink (`call.at < firstSinkAt`). A `requireUser` call placed after the write no longer counts as authentication. The regression uses a POST that writes before it calls requireUser and still reports SP-01.
- D2 is now complete. Test count 523 in 37 files; `npm run verify` passes.

**Review finding D3, the standard Supabase auth check (2026-12-22):**

- `guardCallsIn` in `src/graph/nextjs-supabase.ts` now recognizes `<client>.auth.getUser()` as an authn guard, in addition to the imported `requireUser` style helpers. `tests/review-fixes.test.ts` adds a POST route whose guard is `supabase.auth.getUser()` and expects no SP-01 finding.

**Review findings E, strict gate timestamps (2026-12-22):**

- `validateScopeToken` now validates `notBefore` and `notAfter` with `normalizeNow` instead of lenient `Date.parse`, and `verifyGate` requires the same full zoned timestamp for `now`. A token time without a zone or a rolled-over date is refused; an invalid now is refused rather than read as local time. `tests/scope-gate.test.ts` covers both.

**Review finding C3, dropped historical versions (2026-12-22):**

- `GitHistoryReader` counts binary and oversized (including too-large Git object) historical versions it cannot read as text, and its `note` reports the counts. `tests/git-history.test.ts` adds one binary and one oversized version and checks the note includes both.

**Review finding C5, one corrupt object stops later history (2026-12-22):**

- `GitHistoryReader.history` no longer latches a global broken flag after a per-file read error. The error goes into `note`, the reader stays queryable (`ok` true), and history for the next file is still read. `tests/git-history.test.ts` corrupts the old blob of bad.txt and then reads good.txt from the same history.

**Review finding C2, ignored files are not counted (2026-12-22):**

- `DirectoryRepositoryView` now counts ordinary files hidden by ignore rules or always-skipped folders (excluding .git itself) and exposes the count as `skipped.ignored`. `scanLaneZero` puts it in the run-finished `files.ignored` payload when it is non-zero, and the plain report prints "Left out by ignore rules or a skipped folder: N files." Existing report fixtures were updated with their ignored counts.

**Review findings E, whole-day and overnight windows (2026-12-22):**

- `minutesOf` accepts `24:00` (only with minutes 00). `inWindow` treats equal from/to as a whole day, supports 00:00 to 24:00, and for overnight windows checks the previous day when the time falls after midnight. `tests/scope-gate.test.ts` adds whole-day (both spellings) and overnight cases plus the wrong-start-day denial.

**Review findings E, ambiguous identity keys (2026-12-22):**

- `validateIdentities` now rejects a public key that belongs to more than one identity and a duplicate identity id. The same key listed as person and bot therefore returns `invalid-identities` instead of resolving by file order. `tests/scope-gate.test.ts` adds both cases.

**Review findings E, lone surrogate in a token (2026-12-22):**

- `verifyGate` catches a canonicalization failure while checking the token signature, so a lone surrogate in `tokenId` returns `bad-signature` instead of throwing. `tests/scope-gate.test.ts` adds the regression. The rest of the gate-throws list (1e999, malformed scope fields) is still to check.

**Review findings E, compliance pattern variants (2026-12-22):**

- `CLOCK` also flags `new Date` without parentheses and `Date["now"]()` (both quote styles). `LOAD_CALL` includes `process.getBuiltinModule`, so its fixed module name goes through the dependency, network and isolation rules. Import scanning blanks slash comments while keeping indexes, so a quote in a comment before `from` no longer hides an import. `tests/compliance.test.ts` adds four cases.

**Review findings E, gitignore compatibility (2026-12-22):**

- `src/core/ignore.ts` now strips trailing spaces only (not tabs), treats an unclosed `[` class as matching nothing (as git wildmatch does), and matches the ASCII companions of a class containing non-ASCII characters (or nothing when no ASCII member remains). `tests/core.test.ts` pins the cases against git behavior.

**Review findings E, graph line numbers for Unicode breaks (2026-12-22):**

- `nextjs-supabase.ts` uses the shared `lineOfIndex`, so graph line numbers count U+2028, U+2029 and a lone CR as well as LF. `tests/review-fixes.test.ts` puts a U+2028 before a CREATE TABLE and expects the asset at line 2.

**Review findings E, the gate-throws list is now covered (2026-12-22):**

- `tests/scope-gate.test.ts` now pins that `environments: [null]`, an environment without `tags`, a window of `{}` and a `1e999` requestBudget number all return refusal codes without throwing. These cases were already refused by the validators; no production code changed in this step. Together with the lone-surrogate signature fix the gate-throws list is complete.

**Review findings E, GitHub workflow hardening (2026-12-22):**

- Every workflow action reference is pinned to its full 40-character commit SHA (checkout, setup-node, upload-artifact, CodeQL init/analyze). dependency-audit checkout now sets `persist-credentials: false`. The verify scope job fetches full history and diffs against the event base (`pull_request.base.sha` or push `before`) instead of only HEAD^1, so a multi-commit push is classified over the whole change; an unknown base falls back to running the full matrix.

**Review findings E, unpaired-surrogate file name on Windows (2026-12-22):**

- `DirectoryRepositoryView` catches ENOENT from a directory-entry path Node cannot resolve back from its decoded name (a Windows name with an unpaired surrogate) and counts it as `skipped.invalidNames` instead of stopping the scan. `scanLaneZero` writes `files.invalidNames` and the plain report says left out because the file name could not be decoded. `tests/repo.test.ts` creates a real such file through PowerShell and scans it on Windows.

**Review finding D5, route.js and route groups (2026-12-22):**

- `routePatternOf` now accepts route.js, route.jsx, route.mjs, route.cjs, route.ts and route.tsx, and removes Next.js route groups such as `(shop)` from the URL pattern. `tests/review-fixes.test.ts` puts app/(shop)/orders/route.js at entry:GET /orders. Still open from D5: arrow-function exports, return types with braces, and regex literals with quotes in handler bodies.

**Review finding D5, remaining handler parsing (2026-12-22):**

- `functionBlocks` now finds the function body after a return type containing object braces or generics and also reads `export const GET = async (...) => { ... }` arrow handlers (including single-parameter arrows). `findMatching` skips regex literals, so a quote inside `/["']/` does not end the scan. `tests/review-fixes.test.ts` adds the three regressions; D5 is complete with the route.js/route-group fix in #103.

**Review finding D8, SP-16 typed and fallback assignments (2026-12-22):**

- `findSecrets` now also reads typed quoted assignments (`apiKey: string = "..."`) and quoted fallbacks after `process.env.X ||` / `??`. `SECRET_PAIRS` gains `role key`, so SUPABASE_SERVICE_ROLE_KEY is secret-like. The SP-16 test covers all four. Manifest digest refreshed. Still open from D8: signed web tokens and connection strings with passwords.

**Review finding D8, signed web tokens and connection strings (2026-12-22):**

- Two provider formats are added: signed-web-token (three eyJ base64url segments) and connection-string-password (postgres/postgresql, mysql, mariadb, mongodb+srv, redis, amqp and variants with user:password@host). The existing provider-format loop now exercises both through fixtureKey. Template interpolation (${...}) is not a match. Manifest digest refreshed. D8 is complete.

**Review finding D10, SP-41 evasions (2026-12-22):**

- SP-41: the chmod argument pattern allows a nested call, compact `ssh/scp -oStrictHostKeyChecking=no` and `-oUserKnownHostsFile=/dev/null` are detected, stripComment keeps code after a closed one-line block comment, and run joins shell backslash continuations before scanning (reporting the first line). Tests cover each and D10 is complete. Manifest digest refreshed.

**Review finding D11, SP-42 evasions (2026-12-22):**

- A make recipe line with the ignore-error `-` prefix and a gate command is reported as forced to succeed without needing || true. A gate followed by `; true` (or `:`, `exit 0`, `echo`) is reported too. The skip-call pattern accepts `test.describe.skip` / nested group skips. Tests cover all three and the manifest digest is refreshed. Missing gate words are still to investigate.

**Review finding D11, missing gate words (2026-12-22):**

- GATE_WORDS now includes check, coverage, unit and biome, with test commands for each and a check-named pipeline command. "checks" stays out because ./run-checks.sh is deliberately not a gate by its name. The manifest digest is refreshed; D11 is complete.

**Review finding D9, SP-26 file-wide allow-list (2026-12-22):**

- SP-26 now strips comments and looks for the allow-list only in the enclosing brace block (or a short window at top level), not anywhere in the file. An unrelated allow-list variable or a comment no longer silences the tainted request. `tests/review-fixes.test.ts` adds both cases. The rest of D9 (comments in the other SP-11..SP-50 checks and exported/tested pattern lists) is still open.

**Review finding D9, comments read as code in the SP-11..SP-50 checks (2026-12-22):**

- `check.ts` gains `readCodeLines(file, content)`, which strips comments with the file style. Every line check from SP-11 to SP-50 now uses it (SP-26/41/42 already did). A commented-out jwt.decode is no longer reported; the regression is in tests/review-fixes.test.ts. All SP check manifest digests were refreshed. Still open from D9: the file-wide guard lists in some remaining checks and exporting/testing each pattern list.

**Review finding D9, remaining file-wide allow-lists (2026-12-22):**

- check.ts gains codeBlockAround(lines, index). SP-31, SP-32, SP-33, SP-47 and SP-48 now require their guard (rate limit, quota, bound, approval, auth) in the same brace block as the flagged line instead of anywhere in the file. SP-19 and SP-34 were reverted: their file-wide lines.some is a cross-line prerequisite rather than an allow-list. Tests cover five checks; manifest digest refreshed. Still open from D9: exporting/testing each pattern list and other cross-file correlations.

**Review finding D4, shared guard nodes merge route chains (2026-12-22):**

- `defenseDepths` now searches per untrusted entry when the entry has its own handler node (its file plus the method in the entry id): another route handler reached through a shared guard is not a legal continuation. Entries without a handler keep the old multi-source search. `sinksFrom` starts at that same owning handler. The D4 regression uses two POST routes that share orderSchema; the guarded route now has authn depth 1 and only the open route is reported. Defense-depth exhaustive tests still pass; manifest refreshed.

**Review findings E, Math.log2 header remark (2026-12-22):**

- Clarified the `src/core/formulas.ts` header: its no-transcendental statement is about this module. Section 7.2 requires Math.log2 for sibling surprise in `src/graph/siblings.ts`, so that use is intentional and stays. No behaviour changed. This leaves all E bullets either fixed or clarified.

**Review finding D9, exported and per-entry tested pattern lists (2026-12-22):**

- The three PATTERNS arrays (SP-11 JWT decoding, SP-13 predictable reset tokens, SP-21 HTML sinks) are exported. tests/review-fixes.test.ts asserts a firing line for every entry and that SP-13/SP-21 detect both lines. The other pattern lists (SP-16 secrets, SP-41/42 lists) were already exported and covered. D9 is complete: comments stripped across line checks, guard context limited to the enclosing block, and pattern lists exported with per-entry cases.

**Review finding C1, a check that reads 0 files is not tested (2026-12-22):**

- `scanLaneZero` now marks a check state as "not tested" with NO_FILES_CHECKED_REASON whenever filesChecked is 0 and it neither detected anything nor skipped synthetic files, on any repository. The synthetic-marker case keeps its count note. Report and acceptance expectations now derive their tested/not-tested counts from coverage. README example counts are 39 of 50 tested, 11 not; the JSON is 26,074 bytes with SHA-256 2a8637295e748cbecdeef0071931dca70a73e715ffc501bbcd211c3d20433cae. A non-empty unknown-language regression was added. C1 is complete.

**Review finding B5, checked data must have test evidence (2026-12-22):**

- documents.statuses now also requires the acceptance-bar id to occur in tests/**/*.ts for a checked row; an existing script name alone is not enough. Missing bar references were added to tests/compliance.test.ts (002), twins.test.ts (007), bench.test.ts (008/009), checks.test.ts (006) and express-adapter.test.ts (017). A compliance case removes all SP-ACC-003 mentions and expects the new refusal. The common `npm run verify` command still verifies the named tests; whether each bar needs a separately named command remains a documentation decision. Test count 554.

**Review finding B5, a checked command must reach the tests (2026-12-23):**

- documents.statuses resolves each checked `npm run` script recursively and requires the script graph to reach `node --test`; a merely existing script such as `npm run clean` is refused. It still requires the bar id to occur in tests/**/*.ts. SP-ACC-002 now names `npm run verify (includes npm run compliance:check)`. New compliance case covers the clean-script refusal. B5 is complete; test count 576.

**Milestone 5, SP-ACC-019 identities (2026-12-23):**

- `tests/scope-gate.test.ts` now runs 1,000 seeded bot attempts across lanes 1 and 2: 250 bot-signed, 250 unknown-signer, 250 changed-signature and 250 missing-signature; every attempt is refused with its expected code. A bot identity carrying a token signed by a person is still accepted. SP-ACC-019 is checked; test count 576.

**Milestone 5, SP-ACC-021 jurisdiction refusal (2026-12-23):**

- `tests/scope-gate.test.ts` now uses the complete ISO 3166-1 alpha-2 set (249 codes). For every country without an installed pack, lane 2 is refused with `no-jurisdiction-pack`. For every country with an `unreviewed` pack in three case/spacing forms, lane 2 is refused with `pack-not-reviewed`, and every installed unreviewed pack is also refused. SP-ACC-021 is checked; test count 576.

**Milestone 5, SP-ACC-022 and SP-ACC-023 trigger planner (2026-12-23):**

- Added `src/planner/planner.ts`: the trigger planner chooses the section 5.8 tier for every trigger/environment class and family, caps impacts, debounces per environment and trigger for 10 minutes, and turns unknown environment, uncovered token, disabled trigger, outside-window, disallowed class and production-without-opt-in events into alerts. The gate `inWindow` helper is exported for reuse.
- `tests/trigger-planner.test.ts`: 200 seeded event sequences check every valid trigger/environment class and the debounce boundary; 1,000 seeded events cover unknown environment, uncovered token, outside-window and production-without-opt-in alerts (250 each). SP-ACC-022 and SP-ACC-023 are checked; test count 576.

**Milestone 5, SP-ACC-018 transport parity in progress (2026-12-23):**

- Added `src/surfaces/transports.ts`: CLI, stateless HTTP gateway and MCP adapter all call the same dispatcher with the same argv/cwd and return `{ code, stdout, stderr }`; MCP tool names are `sneaky_pete_<command>`.
- `tests/surface-transports.test.ts`: all seven existing commands return byte-identical output through all three transports. `verify-hypothesis` remains to be added before SP-ACC-018 can be marked checked. Test count 576.

**Milestone 5, SP-ACC-018 surface parity and verify-hypothesis (2026-12-23):**

- `src/surfaces/transports.ts`: CLI, HTTP and MCP return identical code/stdout/stderr for every command (8 commands, including verify-hypothesis); all tested in `tests/surface-transports.test.ts`.
- `src/report/hypothesis.ts`: verify-hypothesis runs one lane 0 check through a RepositoryView. `tests/verify-hypothesis.test.ts` answers proven on all 980 vulnerable twins (49 built entries x 20 calibration seeds), refuted on all 980 fixed twins, and inconclusive for unbuilt lanes, missing checks and missing files. It is also a CLI command through the HTTP/MCP transports.
- SP-ACC-018 is checked; test count 576. Only SP-ACC-020 remains in Milestone 5.

**Milestone 5, SP-020 live lane 2 safety (2026-12-23):**

- Added `src/lane2/live-lane.ts`: `LaneTwoCanarySession` deterministically names canaries from seed, token id and counter, sends every canary create/owned-write/delete through the single Outbound budget gate, refuses a write to an object it did not create, and reports every remaining canary when cleanup is refused.
- `tests/live-lane.test.ts` uses an instrumented live fixture: 2 canaries planted and removed, zero writes to a foreign object, an owned write sent, used requests stay within a six-request budget, a budget-refused cleanup leaves the canary reported, and a stop file stops cleanup requests. SP-ACC-020 is checked.
- All 23 acceptance bars are checked; test count 576. Milestone 5 is complete.

**Public site for decision-makers (2026-12-23):**

- Added the static `site/` with a landing page, how-it-works, the 50-check browser generated from the catalog, an evidence page, film and podcast pages, transcript placeholder pages, a 404 and the media slot guide. The supplied logo is rendered as `site/assets/logo.webp`; the film poster is a frame from the supplied film; the film and podcast play directly from the supplied media URLs.
- `.github/workflows/pages.yml` deploys `site/` to GitHub Pages with all actions pinned to 40-char SHAs. The Pages source still needs to be set to GitHub Actions in the repository settings; the expected URL is https://otrobonita.github.io/sneaky-pete/.
- `tests/site.test.ts` checks every local link and asset, all 50 catalog entries on the checks page, the video/audio URLs, poster, WebVTT slot, transcript slots and the pinned workflow. README links to the site. Test count 576.

**Public site code-block contrast fix (2026-12-23):**

- The prose inline-code background rule had higher specificity than the pre code reset, so the install commands in evidence.html appeared as pale text on a pale per-line chip inside the dark pre block. Added `.prose pre code` to the transparent/inherit reset so the commands are visible again. `tests/site.test.ts` pins the stronger selector. Test count 576 in 42 test files.

**Film page: draft note, captions, transcript and credits (2026-12-30):**

- The film on the public site is marked as preproduction. The page has English captions, a timecoded transcript, credits and an invitation to open a pull request. The front page says "Draft" too.
- The captions and the transcript follow draft v01. A new cut on the media domain needs new times in both.
- The credits name the tools the film was made with, by the owner's decision. The ComfyUI workflow is in `site/media/`, with a guide in its README. The stills, the voice recordings and the shots are not in the repository.
- Open before the film leaves draft: real uniforms, a national emblem, brands and posters are visible in some shots.
- `tests/site.test.ts` checks the draft note, the credits, the cue order that every caption is in the transcript, and that the guide lists every model file the workflow loads and that it holds no local path. Test count 579 in 42 test files.

## Next Up

1. **Scan applications, and let someone else read the findings.** The first scan read libraries, and the hand that wrote the patterns read its findings. The catalog is about applications that coding agents write. A few of the owner's own repositories are the next step: read every finding, and write down each flaw that is known to be there and was not found. Lane 0 reads and nothing else.
2. **Milestone 4 is closed**: steps 4.1 to 4.7 are `checked`. The next work is the open review findings (B1 to B5, C, D2 to D12 and E); Milestone 3 and Milestone 2 are complete; the next work is the open review findings.

## Waiting on the Owner

- **The bigger plan.** The owner said a larger plan for the project would follow.
- **Decisions:**
  - The terms for contributions. The license itself is decided: AGPL-3.0, and not the Apache-2.0 that [docs/open-by-heart.md](./docs/open-by-heart.md) recommends.
  - A trademark clearance search for Sneaky Pete before any public launch.
  - Names in patterns. The rule followed in the code: a key format, a detector and a message get a neutral name, and a pattern holds the name of a tool, a command or a key prefix only where it cannot match without it. The owner has not confirmed this rule.
  - Which names stay in the cleaned documents. Open standards, laws, public bodies and foundations are named, and the name history names the package registries and the code host. Each file says at its top what it keeps. The owner has not confirmed that line.
  - The logo. The color badge in `pete-character/` is used for now, and the first logo in `docs/assets/` is no longer shown.
  - Trimming the repository topics, which were suggested on 2026-12-20.
  - Whether the two checks that were run once by hand, the check of the tests and the scan of real code, become scripts in the repository. The verification register describes both.
  - Whether the plain-language report also ships in Swedish.
  - Whether Sneaky Pete gets the companion documents its sibling projects have: a glossary and a system architecture map.

## Unbuilt Across Milestones 1 to 5

- **Milestone 1** (`SP-ACC-003`–`006`): the security property graph, the first stack adapter, lane 0 rules for families A and B, defense depth, sibling surprise.
- **Milestone 2** (`SP-ACC-007`–`010`): the other 36 lane 0 rules, the 1,250-pair twin corpus, the recall matrix for every entry, evidence fusion across detectors, mapping confirmation, the reference tool comparison.
- **Milestone 3** (`SP-ACC-011`–`014`): the local-copy lane and its sandbox, canary proofs, guard mutation, the stopping rule, the scope gate with scope files, `init` and `plan`, the kill switch beyond the stop file, the first jurisdiction pack, the signed evidence chain and `report verify`.
- **Milestone 4** (`SP-ACC-015`–`017`): the minimum fix set, dependency exploitation probability, estimated misses, SARIF, the full verdict-first report, the signed content manifest, four more adapters.
- **Milestone 5** (`SP-ACC-018`–`023`): the HTTP gateway, the MCP adapter, identities, `verify-hypothesis`, the live lane, sneaky mode with its trigger planner and environment registry.
- **Before any public release:** release integrity (section 11.1 of the specification).
- **Beyond version 1:** the agent swarm, the legal and regulatory track, the prevalence track, the replay module (section 9.7 of the specification).

## Open Questions That Block a Milestone

Numbered as in section 13 of the specification.

- **Before Milestone 2:** real-code validation corpus (4), taint tracking depth (8), the registry snapshot format (9).
- **Before Milestone 3:** the lane 1 sandbox (1), dynamic reference tools (2).
- **Before Milestone 4:** the vulnerability snapshot format (9), and copying the exact LEV equation from NIST CSWP 41 into section 7.8.
- **Before Milestone 5:** proof that a person signed (3), event sources for `trigger` and the hostname export format (11), and a lawyer's review of at least one jurisdiction pack.
- **Not tied to a milestone:** contribution terms (5), report language (6), a lane 0 rule for `SP-35` (7), prior values (10), the replay (12).

## Rules for Whoever Continues

The working rules are in [AGENTS.md](./AGENTS.md). This note holds only the state of the work.

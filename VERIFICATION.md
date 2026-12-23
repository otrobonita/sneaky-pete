# Sneaky Pete — Verification Register

This register tracks every objective verification bar in Sneaky Pete, its acceptance identifier from [specs/sneaky-pete-spec.md](./specs/sneaky-pete-spec.md), the command that verifies it, and its honest current status: `checked`, `not built` or `not run`.

**As of 2026-12-22, the foundation (`v0.1`) is built and its steps F.1 (index) and F.2 (history) are `checked`; steps 1.1 (graph-app generator), 1.2 (graph and `nextjs-supabase` adapter), 1.3 (defense depth), 1.4 (the family A rules), 1.5 (the family B rules) and 1.6 (sibling surprise) are `checked`; Milestone 2 step 2.1 (twin pairs for the remaining 37 entries), step 2.2 (the family C rules), step 2.3 (the family D rules), step 2.4 (the family E rules), step 2.5 (the family F rules), step 2.6 (the family G rules), step 2.7 (the family H rules), step 2.8 (the family I rules) and step 2.9 (the family J rules), step 2.10 (the mapping confirmation), step 2.11 (evidence fusion), step 2.12 (the reference tools), Milestone 3 step 3.1 (the scope gate), step 3.2 (signed reports), step 3.3 (the request budget and stopping rule), step 3.4 (the lane 1 canary proofs) and step 3.5 (the mutation score) are `not run`; Milestone 4 step 4.1 (the minimum fix set) is `checked`, and step 4.2 (the estimated-miss interval) is `checked`, and step 4.3 (SARIF 2.1.0 and the coverage rows) is `checked`, and step 4.4 (exploitation probability, LEV and the snapshot format) is `checked`, step 4.5 (content manifest and content currency) is `checked`, step 4.6 (the four new stack adapters) is `checked`, and step 4.7 (the Milestone 4 close) is `checked`. `SP-ACC-001` through `SP-ACC-009`, `SP-ACC-010`, `SP-ACC-011`, `SP-ACC-012`, `SP-ACC-013`, `SP-ACC-014`, `SP-ACC-015`, `SP-ACC-016` and `SP-ACC-017` are `checked`; the other 6 bars are `not built`.** A command marked planned does not exist yet, or does not cover its bar yet. A bar moves to `checked` only when its command exists, has been run, and passed.

**Review decision, 2026-12-22.** The review of the foundation and Milestones 1 to 3 found four checked bars that could pass by construction. They were demoted to `not run`: `SP-ACC-008`, `SP-ACC-009`, `SP-ACC-011` and `SP-ACC-014`. All four are restored to `checked` after their tests were made able to fail: SP-ACC-014's stopping rule now misses two late canaries, SP-ACC-011's lane 1 proofs read generated twins and its mutation score runs suite assertions on mutated guards, and SP-008/SP-009 use seeds with their own generated helpers and fresh held-out seeds. Older sections of this register that call these bars `checked` are withdrawn where they do so. The review is in [docs/reviews/2026-12-22-foundation-and-milestones-1-3.md](./docs/reviews/2026-12-22-foundation-and-milestones-1-3.md).


---

## Acceptance Bars

| Acceptance ID | Verification Bar | Scope / Milestone | Command | Status |
| :--- | :--- | :--- | :--- | :--- |
| `SP-ACC-001` | Strict TypeScript compiles with zero errors; the catalog loads with exactly 50 entries; a lane 0 scan with `SP-16`, `SP-41` and `SP-42` finds each seeded flaw and reports nothing on each fixed twin for seeds 1 to 20; the report records the trigger, the catalog digest and its content stamp, and is byte-identical across 100 runs | Foundation Baseline (`v0.1`) | `npm run verify` | `checked` |
| `SP-ACC-002` | The compliance check passes: required documents exist, the catalog file and the vision agree, every lane 0 check is read-only and no lane 2 check is intrusive, no unseeded randomness, no network imports in lane 0 modules, no real secrets in source or tests | Foundation Baseline (`v0.1`) | `npm run verify` (includes `npm run compliance:check`) | `checked` |
| `SP-ACC-003` | The `nextjs-supabase` adapter recovers 100% of the routes, guards and data policies in the manifests of graph seeds 1 to 200, and adds none | Milestone 1 | `npm run verify` | `checked` |
| `SP-ACC-004` | Defense depth equals the value from exhaustive path enumeration for every sink and guard kind in graph seeds 1 to 200 | Milestone 1 | `npm run verify` | `checked` |
| `SP-ACC-005` | With the calibrated threshold, sibling surprise flags every seeded odd-one-out route and no route in the fixed twins | Milestone 1 | `npm run verify` | `checked` |
| `SP-ACC-006` | For each of `SP-01` to `SP-10` in lane 0: recall of at least 0.90 on vulnerable twins and zero findings on fixed twins | Milestone 1 | `npm run verify` | `checked` |
| `SP-ACC-007` | The twin corpus (seeds 1 to 25 for all 50 entries, and graph seeds 1 to 200) regenerates byte-identically, and each pair's difference is confined to the files its manifest names | Milestone 2 | `npm run verify` | `checked` |
| `SP-ACC-008` | For each of the 49 entries with a lane 0 rule: recall of at least 0.90, zero findings on fixed twins, a published Wilson interval, and a confirmed CWE and OWASP mapping | Milestone 2 | `npm run verify` | `checked` |
| `SP-ACC-009` | Evidence fusion scores a Brier score of at most 0.10 on held-out seeds 21 to 25 | Milestone 2 | `npm run verify` | `checked` |
| `SP-ACC-010` | The calibration corpus is run through each reference tool from the origin document that reads a repository, and per-entry results are published beside Sneaky Pete's | Milestone 2 | `npm run verify` | `checked` |
| `SP-ACC-011` | For every entry with a lane 1 proof: zero proofs on fixed twins and recall of at least 0.90 on vulnerable twins; the security mutation score is reproduced exactly on 50 seeded test suites | Milestone 3 | `npm run verify` | `checked` |
| `SP-ACC-012` | The gate refuses every one of 1,000 seeded bad tokens with the expected refusal code and accepts every one of 100 valid tokens; `jurisdictions/se.json` validates against the pack schema | Milestone 3 | `npm run verify` | `checked` |
| `SP-ACC-013` | For 100 seeded reports, changing any single byte of any evidence event makes verification fail at that event | Milestone 3 | `npm run verify` | `checked` |
| `SP-ACC-014` | With the stopping rule on: at most 200 probes per check per route, total requests inside the token's budget, and recall within 0.02 of recall with the rule off; with a stop file present no run starts, and a running run sends nothing after its next gate check | Milestone 3 | `npm run verify` | `checked` |
| `SP-ACC-015` | The minimum fix set matches exhaustive search in size on 200 seeded attack-path graphs, and the greedy choice closes at least `(1 − 1/e)` of the best weight for every budget | Milestone 4 | `npm run verify` | `checked` |
| `SP-ACC-016` | The estimated-miss interval contains the true seeded count in at least 90% of 200 runs; SARIF validates against the 2.1.0 schema; every report has full coverage rows; exploitation probability reproduces reference values for 50 vulnerabilities; stale content fails closed unless an unexpired, reasoned override is given, and every report states its content age | Milestone 4 | `npm run verify` | `checked` |
| `SP-ACC-017` | Each new adapter (Express, FastAPI, Django, one older stack) passes `SP-ACC-003` and `SP-ACC-006` on its own seeded apps | Milestone 4 | `npm run verify` | `checked` |
| `SP-ACC-018` | The CLI, the HTTP gateway and the MCP adapter return byte-identical output for every command; `verify-hypothesis` answers `proven` on every vulnerable twin and `refuted` on every fixed twin | Milestone 5 | `npm run verify` | `checked` |
| `SP-ACC-019` | In 1,000 seeded attempts, no bot identity starts lane 1 or lane 2 without a token signed by a registered person | Milestone 5 | `npm run verify` | `checked` |
| `SP-ACC-020` | Against an instrumented live fixture, lane 2 makes zero writes to objects it did not create, removes every canary it planted, and stays inside the request budget | Milestone 5 | Planned live lane suite | `not built` |
| `SP-ACC-021` | Lane 2 refuses to start for every target country with no jurisdiction pack, and for every pack marked `unreviewed` | Milestone 5 | `npm run verify` | `checked` |
| `SP-ACC-022` | For 200 seeded event sequences, self-scheduled runs choose exactly the lanes and checks the tier table names for each trigger and environment class, and start at most one run per environment and trigger inside the debounce window | Milestone 5 | `npm run verify` | `checked` |
| `SP-ACC-023` | For 1,000 seeded events on environments that are unknown, not covered, outside every window, or production without an opt-in, a self-scheduled run sends zero requests and records an alert | Milestone 5 | `npm run verify` | `checked` |

---

## What Was Run

`npm run verify` was run on 2026-12-21 on one machine (Windows 11, Node.js 24.14.1, TypeScript 7.1.2) and exited with 0.

| Step | Result |
| :--- | :--- |
| Type check and build, with strict TypeScript | No error |
| Tests | 567 of 567 passed, in thirty-seven test files |
| Compliance check | 15 rules, no violation |
| README example | 26,074 bytes, same digest |

The six `verify` jobs of GitHub Actions (Linux, Windows and macOS with Node.js 22 and 24) passed for the index change (pull request #9). Since 2026-12-21 a pull request runs the two Linux jobs; the full matrix runs on a push to `main` and on a manual run.

**What the tests behind `SP-ACC-001` count:**

- The catalog file loads with exactly 50 entries.
- For each of `SP-16`, `SP-41` and `SP-42`, and for each seed from 1 to 20, a scan of the vulnerable twin reports the seeded flaw at the line its manifest names and nothing else, and a scan of the fixed twin reports nothing. That is 60 twin pairs. The same holds for seeds 21 to 25.
- All 75 pairs give the same findings when their lines end in each of four other kinds of line break: 600 comparisons (3 entries, 25 seeds, 2 twins, 4 line breaks).
- Every one of these reports passes the check of its own evidence chain.
- The report of the same input is byte-identical across 100 runs, for each of the three entries and both twins of seed 5. The runs share one process on one machine, and the trees are held in memory.
- The report records the trigger, the catalog digest and the content stamp.

**What the compliance check behind `SP-ACC-002` reads:** the catalog file, the five documents, `package.json` and every source and test file. The document checks that were run by hand before the build are part of it now, apart from the two below.

**Still run by hand:**

| Check | Last run | Result |
| :--- | :--- | :--- |
| Every external link in `VISION.md` loads | 2026-12-19, before the build | Passed |
| `docs/ui-research.md` contains no company or product name from the original report, and its six links to open standards load | 2026-12-19, before the build | Passed |
| `docs/the-triggers.md`, `docs/open-by-heart.md` and `docs/naming-history.md` contain no company, product or publication name from their originals beyond what each file says it keeps, and every figure of the originals is still there | 2026-12-19, before publishing | Passed. The details are under "The names in three documents" below |

---

## Checks Run Once by Hand

None of these is part of `npm run verify`, and nobody has to repeat one for a bar to be `checked`. The scripts that were used are not in the repository. All of it ran on 2026-12-19 on the machine named above.

### This repository, the README example and an unreadable file

- **A scan of this repository with its own tool** (2026-12-21) exited with 0: no finding in 80 files, and the report counted `trackedIgnored: 0`. Seven binary files were left out and counted. Three files carry the fixture marker and were left out, and the report names them: `src/bench/twins.ts`, `tests/checks.test.ts` and `tests/report.test.ts`.
- **The example in the README** was run as written. The vulnerable twin gives one finding at the line the README shows and exit code 1. The fixed twin gives none and exit code 0. With `--json`, the report of the vulnerable twin has 26,074 bytes and the SHA-256 digest `2a8637295e748cbecdeef0071931dca70a73e715ffc501bbcd211c3d20433cae`, in two runs. Another machine should give the same bytes, and that has not been tried.
- **A file that cannot be read.** A scan of a folder that held one file without read permission exited with 2, named the file on standard error and wrote no report.

### The names in three documents

Three documents were edited for an open repository before the first commit was published: the name history, and the reports on triggers and on openness. A script compared each edited file with its original. The originals are kept outside the repository.

| Document | Names looked for | Names left | Figures in the original prose | Figures missing | Links in the original | Links kept |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `docs/the-triggers.md` | 169 | 0 | 38 | 0 | 44 | 5 |
| `docs/open-by-heart.md` | 203 | 0 | 91 | 0 | 89 | 17 |
| `docs/naming-history.md` | 137 | 0 | 41 | 0 | 8 | 1 |

- **The names looked for** in a file are every link text and every part of a link's host name in its original, and one list of the names in the prose of all three originals, made by hand. Names that a file says at its top that it keeps were not counted: open standards, laws, public bodies and foundations, and in the name history the candidate names, the package registries and the code host.
- **A list made by hand can miss a name.** Each edited file was also compared with its original word by word, and every changed passage was read.
- **The links that were kept** point to laws, public bodies, standards bodies, specifications of open standards and research papers. Of the 22 different addresses, 20 loaded. The two addresses at EUR-Lex answered an automated request with a waiting page, so those two were not seen.
- **Not checked:** whether a description still lets a reader work out who is meant. In several places it does, because the facts that point to a company are the finding itself.
- **Not touched:** the origin document and the sources table of the vision. They keep their names, by the owner's decision.

### A check of the tests themselves

A script made one small change at a time to a copy of the compiled engine, such as `>=` to `>`, and ran the tests on each change. A change that the tests do not notice points at behavior that no test pins down.

| Sample | Changes tried | Noticed | Not noticed |
| :--- | :--- | :--- | :--- |
| First: every third candidate from the start of the list. The list held 1,206 candidates in 30 files, and the sample stopped after 320, before the last fifth of the list. | 320 | 250 | 70 |
| The 70 again, after tests were added | 70 | 50 | 19, and 1 on a line that no longer exists |
| Second: every sixth candidate across the whole list, at other positions. The list held 1,226 candidates by then. | 200 | 169 | 31 |
| The 31 again, after tests were added | 31 | 18 | 12, and 1 on a line that no longer exists |

When a change was tried again, every place on its line that the same kind of change fits was tried, and the change counts as noticed only when each of them was.

What the two samples led to:

- **16 of the 41 patterns of the `SP-41` check had no test case that made them fire.** A pattern like that can stop matching and no test fails. Every pattern list and word list of the three checks is exported now, and a test demands a case for each entry.
- **Gaps in ordinary tests:** a catalog entry whose list of lanes is empty, a seed written as `1e3`, an output folder that holds one file, the lines of the plain report that depend on a count, and more of that kind. Each has a test now.
- **The 31 changes that are still not noticed** were each read and judged harmless: a loop that reads one element past the end of a list, a tie-break that the sort already settles, a default that the help text names. That is a judgment, not a result.

This is no coverage figure. The two samples tried 520 of about 1,200 candidates, and a script that knows a handful of small changes says nothing about larger mistakes.

### A first scan of code that this project did not write

The three checks were run on folders of public, third-party code that were already on the machine. Files were read. Nothing was changed, installed or run.

| What was scanned | Files read | Not read: binary or too large | Findings, first run | Findings, patterns as they are now |
| :--- | :--- | :--- | :--- | :--- |
| The four packages under `node_modules` of this repository: the compiler, the type definitions of the runtime and what they bring along | 617 | 2 over the size limit | 0 | 0 |
| The package manager that ships with the runtime: its own code | 402 | 0 | 0 | 0 |
| The same package manager: its bundled libraries | 1,330 | 2 binary | 4 | 1 |
| One Python installation with the packages installed beside it | 65,659 | 33,598 binary, 149 over the size limit | 491 | 371 |

A run of the largest folder took between 158 seconds and about three and a half minutes. Two runs with the same build and the same value for `--now` gave the same report, byte for byte.

**All 4 findings in the bundled libraries were false.** Two were modes that a mask is applied to (`0o666 & ~umask`), one was a name used as an operand of a conditional expression, and one was a made-up password in a README. The first three became pattern rules. The fourth is still reported.

**A whole way of writing a setting had never been matched.** A quoted name, as in `"rejectUnauthorized": false`, is how every JSON file writes a setting. The twins never wrote one. It showed while the false alarms above were fixed, and nothing in the scan reported it: a scan cannot report what it misses.

**The 491 findings were read by group, a sample of each and not every line.** The same hand that wrote the patterns read them.

| Group | First run | Now | What the sample showed |
| :--- | :--- | :--- | :--- |
| A type check suppressed on a line that names validation | 206 | 108 | Nothing worth a reader's time. Import lines and the word "schema" are no longer counted. What is left stands mostly in the internals of libraries that implement validation or sign-in. |
| A random-looking value under a secret-like name | 112 | 102 | 84 were one name in the example data of one API description: a token that says which state a change starts from. They are still reported, because the same two words name a credential in a sign-in system, where such a token confirms a new e-mail address. 6 were the example tokens that the OAuth 2.0 specification prints, 2 were tokens that page through a list, 1 was a record of when a password was last used, and 1 was the name of a namespace. None of these 10 is counted now. Of the other 18, 16 are made-up values in example data and package descriptions, and 2 look like real credentials kept in test code. |
| A scanner or lint warning switched off | 71 | 71 | Correct matches: markers that tell a scanner to skip a line. |
| Certificate verification switched off in code | 65 | 61 | Mixed. In a sample of 31, 18 were correct matches in the plumbing of TLS, HTTP and database libraries, 9 were `verify=False` as an argument of numeric and data routines, which is false, 3 were a token read without a check of its signature, and 1 was a startup script that replaces the default context with an unverified one. Comparisons with a constant are no longer counted. |
| A private key block | 14 | 14 | Keys of test certificates. |
| Verification switched off in configuration | 9 | 9 | Correct matches, all in one application package that sends its requests with verification off. The startup script in the row above belongs to it. These lines are what the catalog entry is about. |
| A permission change that lets every user write | 9 | 1 | 2 were a mode that a mask is subtracted from, and 6 were a description that explains `chmod 777`. Neither is counted now. The one that is left is a correct match. |
| A skipped test about security | 2 | 2 | Two tests that are switched off with a stated reason, one of them about sign-in. |
| Others | 3 | 3 | An API key in a front-end bundle and a host-key policy that accepts any key: correct matches. A commit command that skips the hooks, quoted in a package description: no flaw. |

**What this scan does not show:**

- **No recall.** Nobody knows which flaws those folders hold, so nothing can be said about what was missed, beyond the one gap that showed by accident.
- **No false-positive rate.** A sample was read, by the hand that wrote the patterns, and "worth a reader's time" is a judgment.
- **Libraries, not applications.** The catalog is about applications that coding agents write. Almost all of this code is library code written by people, where a correct match is often no flaw: a library that implements a switch has to hold the line that turns it off.
- **One machine's set of packages.** Another machine holds other code.

Section 8.5 of the specification lists the classes of correct matches that are no flaws.

### The index reader (F.1)

The index reader is covered by `npm run verify`. The new tests build the bytes of a git index at run time for versions 2, 3 and 4, for a truncated index and for an index with a bad checksum, and for a tracked file under an ignore rule that holds a seeded secret. The same file, untracked, is left out. A split index and a sparse index are named in the report and not read.

On 2026-12-20 the command line scanned the owner's repositories. No repository had a tracked file behind an ignore rule, so every count was 0: this repository (73 files read, 3 binary) and five others (4, 41, 18, 54 and 36 files read). A copy of one of them with one added `.gitignore` line that matches a tracked file read 5 files and reported `trackedIgnored: 1`. That run used the repository's own index, written by git, not the generated test bytes.

### The history reader (F.2)

The history reader is covered by `npm run verify`. The new tests build loose objects and a version 2 pack with an offset delta and a reference delta at run time, read earlier contents newest first, and make `SP-16` find a seeded secret that an earlier commit held and a later commit removed, and report nothing where no commit held one. An unreadable history is named in the report and does not stop the scan.

On 2026-12-21 a scan of this repository with its own tool read its history (`historyRead: true`) and reported 0 findings. That is not evidence that the history holds no secret: nobody has checked its 26 commits for one.

### The graph-app generator (1.1)

The graph-app generator is covered by `npm run verify`. `tests/graph-apps.test.ts` generates the 200 seeds and demands that each manifest names every route, guard, data policy and table in the generated source, and nothing else; that the sibling seed marks one odd-one-out route; and that the corpus stays at a pinned digest. The 200 apps regenerate byte for byte.

The adapter that will read these apps is not built yet (step 1.2).

### The graph and the adapter (1.2)

`tests/graph.test.ts` covers the graph and the `nextjs-supabase` adapter with `npm run verify`. For all 200 graph seeds it demands that the adapter recovers exactly the routes, guards and data policies of the manifest and adds none, with the same kinds and placements; that the table metadata and data-policy expressions match; that edges name existing nodes; and that each entry reaches its handler. It also pins one digest over the 200 extracted graphs.

The adapter reads app-router route handlers, the middleware and SQL migrations, and the Supabase table calls in the handlers. Pages-router routes, server actions, webhook routes, the other sink kinds, client reachability and key usage are not read yet.

### Defense depth (1.3)

`tests/defense-depth.test.ts` covers defense depth with `npm run verify`. For all 200 graph seeds, every sink and every guard kind of section 7.1, the 0-1 breadth-first search in `src/graph/depth.ts` gives the same value as an exhaustive enumeration of every simple path from every untrusted entry to the sink, plus the data-policy guards that protect its asset. The test also checks a hand-built graph for the path, the policy contribution and the unreachable case, and that the result is the same every time.

### The family A rules (1.4)

`src/bench/family-a.ts` builds twin pairs for `SP-01` to `SP-05`, and `src/checks/sp01.ts` to `sp05.ts` are their lane 0 rules. `tests/twins.test.ts` and `tests/bench.test.ts` cover them with `npm run verify`: seeds 1 to 25 differ in exactly the files the manifest names, and the recall matrix holds a row for each built check, counted on seeds 1 to 20. All five find 20 of 20 vulnerable twins and report nothing on any fixed twin. `tests/acceptance.test.ts` scans each twin through the lane 0 scan; the line-break check stays on the three foundation entries.

The rules read only the graph that `src/graph/nextjs-supabase.ts` builds through `RepositoryView`. `SP-01` reads the `authn` defense depth of a state-changing route. `SP-02` needs a read sink with a tainted identifier, ownership depth 0 and no data policy on its asset; `SP-03` is the same for update and delete sinks. `SP-04` needs a role condition in client code and role depth 0 on the server route. `SP-05` flags a matcher that excludes a sibling route, and a sink whose only guard has placement `edge`.

### The family B rules (1.5)

`src/bench/family-b.ts` builds twin pairs for `SP-06` to `SP-10`, and `src/checks/sp06.ts` to `sp10.ts` are their lane 0 rules. `tests/twins.test.ts` and `tests/bench.test.ts` cover them with `npm run verify`: the recall matrix holds a row for every built check, and each of the five finds 20 of 20 vulnerable twins and nothing on any fixed twin.

The data-layer rules read the graph. `SP-06` needs a table with a user or tenant column and no row-level security. `SP-07` needs a client policy that is always true or never names the caller's identity. `SP-10` needs a table with a tenant column, tenant depth 0 and no policy enforcing the tenant. `SP-08` reads configuration through `RepositoryView`: a privileged key in a module reachable from a client entry, or a `NEXT_PUBLIC_` name that carries a privileged key. `SP-09` reads SQL rules through `RepositoryView`: a public storage bucket, or a storage policy for `anon` or one that is always true.

### Sibling surprise (1.6)

`tests/sibling-surprise.test.ts` covers sibling surprise with `npm run verify`. `src/graph/siblings.ts` keeps the sibling groups of section 4.4 and adds `siblingSurprises(graph)`: for every route of every group, every guard kind the route itself does not carry is scored with `−log2((n − c + 1) / (n + 2))`, where `c` counts the siblings that carry such a guard. The threshold is `3.0` bits, calibrated on seeds 1 to 20: every seed flags exactly its seeded odd-one-out route (rate-limit, `n = 9`, `c = 9`, 3.459 bits), and the fixed twin of each seed flags nothing. Seeds 21 to 200 are the same.

The test also guards the calibration boundary: 9 of 9 siblings clear 3.0 bits, 8 of 9 do not. The guard kinds a route carries are recorded on its entry node (`guardKinds`) from its own chain, so a guard node shared with another route cannot lend it a kind.

### The twin corpus (2.1)

`src/bench/m2-twins.ts` builds twin pairs for the 37 entries that had none: `SP-11` to `SP-15`, `SP-17` to `SP-40` and `SP-43` to `SP-50`. `TWIN_ENTRIES` now holds all fifty entries, and every entry has eight variants. The corpus is 50 × 25 = 1,250 pairs and one digest (`8f87a7a8331e4f8eb5c7f925607ab41fd01d1b964e12354ffeeee6588cc323a0`) pins it. `tests/twins.test.ts` demands that every pair differs between seeds and entries, that the two trees differ in exactly the files the manifest names, that the flaw line lies inside the differing part of the file, that the variant comes from the seed, and that no file lies behind the twin's own ignore file. `npm run verify` passes with the same 357 tests, and the recall matrix is unchanged because no lane 0 rule for the new entries is built yet. The existing built checks report nothing on the new twins (checked for seeds 1 to 5 of all 37 entries during this step).

### The family C rules (2.2)

`src/checks/sp11.ts` to `sp15.ts` are the lane 0 rules for `SP-11` to `SP-15`. They read the working tree through `RepositoryView` with the foundation's file selection: code and configuration, test code and documentation left out. `SP-11` is `jwt-not-verified` (a token decoded without its signature, or `jwt.decode`); `SP-12` is `token-never-expires` (an `expiresIn` above 30 days); `SP-13` is `predictable-reset-token` (a reset token returned from a counter); `SP-14` is `weak-password-hash` (MD5, SHA-1 or SHA-256 over a password); `SP-15` is `open-redirect` (a `redirect(<request value>)` without an allow-list).

The recall matrix holds eighteen rows. Each of the five finds 20 of 20 vulnerable twins and reports nothing on any fixed twin. The twin corpus digest is `372bc9711b74c9a82fa51782089fd8f472ef85b9bb537dc8762842b47758a308`.

### The family D rules (2.3)

`src/checks/sp17.ts` to `sp20.ts` are the lane 0 rules for `SP-17` to `SP-20`. `SP-17` is `secret-in-client-code` (a `NEXT_PUBLIC_` name that carries a secret-like value); `SP-18` is `development-default-in-production` (a debug flag or verbose error handler left on); `SP-19` is `cors-credentials-any-origin` (credentials allowed together with a wildcard or a reflected origin); `SP-20` is `insecure-cookie-flags` (a session cookie without HttpOnly, Secure and SameSite). The recall matrix holds twenty-two rows; each of the four finds 20 of 20 vulnerable twins and reports nothing on any fixed twin. `SP-17` leaves the privileged database key of `SP-08` to its own check.

### The family E rules (2.4)

`src/checks/sp21.ts` to `sp25.ts` are the lane 0 rules for `SP-21` to `SP-25`. `SP-21` is `xss-html-sink` (a DOM `innerHTML` assignment or `dangerouslySetInnerHTML`); `SP-22` is `secret-in-log` (a log call with password, secret or token); `SP-23` is `raw-sql-injection` (a query string concatenated with a `+`); `SP-24` is `code-execution-sink` (an `exec` or `execSync` call); `SP-25` is `path-traversal` (a `path.join` or `path.resolve` call without `basename` or `normalize`). The recall matrix holds twenty-seven rows; each of the five finds 20 of 20 vulnerable twins and reports nothing on any fixed twin.

### The family F rules (2.5)

`src/checks/sp26.ts` to `sp30.ts` are the lane 0 rules for `SP-26` to `SP-30`. `SP-26` is `ssrf` (an outbound call whose address is tainted, and no allow-list in the file); `SP-27` is `webhook-without-signature` (a webhook file that parses JSON with no verification call); `SP-28` is `trusts-client-computed-value` (a charge with a price or amount taken from the request); `SP-29` is `missing-runtime-validation` (a `: any` type with no schema parse in the file); `SP-30` is `mass-assignment` (the whole body passed to a two-argument update). The recall matrix holds thirty-two rows; each of the five finds 20 of 20 vulnerable twins and reports nothing on any fixed twin. The SP-27 fixed twin keeps the one-argument signature so the manifest line stays the JSON line.

### The family G rules (2.6)

`src/checks/sp31.ts` to `sp34.ts` are the lane 0 rules for `SP-31` to `SP-34` (`SP-35` has no lane 0 rule). `SP-31` is `no-brute-force-limit` (a `checkPassword` call in a file with no throttle); `SP-32` is `no-cost-quota` (a `callModel` call with no quota guard); `SP-33` is `unbounded-input` (a `.map` over a parsed list with no size limit in the file); `SP-34` is `error-fails-open` (a `return true` in a file with a `catch`). The recall matrix holds thirty-six rows; each of the four finds 20 of 20 vulnerable twins and reports nothing on any fixed twin.

### The family H rules (2.7)

`src/checks/sp36.ts` to `sp40.ts` are the lane 0 rules for `SP-36` to `SP-40`. `SP-36` is `hallucinated-package` (a look-alike name: a well-known name plus validate, utils or similar); `SP-37` is `known-exploited-dependency` (lodash below 4.17.21 in a manifest); `SP-38` is `unpinned-dependency` (a version written `*`, `^` or `~`); `SP-39` is `weak-pipeline-setting` (`permissions: write-all` in a workflow); `SP-40` is `unsafe-container-setting` (`USER root` in a Dockerfile). The recall matrix holds forty-one rows; each of the five finds 20 of 20 vulnerable twins and reports nothing on any fixed twin.

### The family I rules (2.8)

`src/checks/sp43.ts` to `sp45.ts` are the lane 0 rules for `SP-43` to `SP-45`. `SP-43` is `debug-backdoor` (a `@debug.local` identity branch); `SP-44` is `placeholder-allows-all` (a function whose first line is `return true;`); `SP-45` is `agent-config-hidden-instruction` (an agent configuration file that says to ignore previous instructions). The recall matrix holds forty-four rows; each of the three finds 20 of 20 vulnerable twins and reports nothing on any fixed twin. `SP-45` reads all code and configuration files, test paths included.

### The family J rules (2.9)

`src/checks/sp46.ts` to `sp50.ts` are the lane 0 rules for `SP-46` to `SP-50`. `SP-46` is `model-output-to-sink` (an `eval` call); `SP-47` is `untrusted-content-tool-call` (a `runTool` call in a file with no `approve`); `SP-48` is `mcp-endpoint-without-auth` (a `listTools` call in a file with no `authorization`); `SP-49` is `model-key-in-client` (a public `NEXT_PUBLIC_` name that carries an API key); `SP-50` is `retrieval-without-isolation` (a `store.query(query)` call with one argument). The recall matrix holds forty-nine rows; each of the five finds 20 of 20 vulnerable twins and reports nothing on any fixed twin.

### The mapping confirmation (2.10)

`docs/mapping-confirmation.md` records the confirmation of 2026-12-21. The 40 distinct CWE ids in the catalog were read from `https://cwe.mitre.org/data/definitions/<number>.html` (CWE 5.1): every page answered HTTP 200 and its name matches the catalog entry. The OWASP Top 10:2025 categories were read from `https://owasp.org/Top10/2025/`. Every catalog entry has `mappingStatus: "confirmed"` now.

One mapping changed. The official page of CWE-613 (Insufficient Session Expiration) marks the entry deprecated and its mapping usage PROHIBITED, and suggests CWE-1463 and CWE-1464. SP-12 therefore maps to CWE-1463 and CWE-1464; the catalog and the vision row changed together. The other 49 entries keep their mapping. With that, `SP-ACC-008` is `checked`: the recall matrix holds 49 rows, every row meets the bar, and every mapping is confirmed.

### Evidence fusion on the held-out seeds (2.11)

`src/bench/fusion.ts` adds `heldOutBrier(matrix)`. For each of the 49 built lane 0 checks and each held-out seed 21 to 25 it generates the vulnerable and the fixed twin (490 observations). The outcome is 1 on a vulnerable twin and 0 on a fixed twin. If the check fires (the seeded flaw and nothing else on a vulnerable twin; anything on a fixed twin) the likelihood ratio is the calibration ratio `((f+1)/(s+1)) / ((g+1)/(t+1))`; if it does not fire, the absence ratio is `((s-f+1)/(s+1)) / ((t-g+1)/(t+1))`. With the prior of 0.5 the fused probability is `LR / (1 + LR)`.

`tests/fusion.test.ts` pins the score on the committed recall matrix: **Brier 0.002066** on 490 observations, below the 0.10 bar. It also checks that all 49 checks find their seeded flaw on all five held-out vulnerable twins and nothing on the fixed twins, that a second run is the same, and that a matrix without a row is refused.

### The reference tools (2.12)

`docs/reference-tools.md` records the run and publishes the per-entry results beside Sneaky Pete's; `bench/reference-trivy.json` holds the same numbers. Of the tools that the origin document names, Trivy 0.77.0 is the one that reads a repository without a running target. It ran in Docker on 2026-12-21 with the `secret` and `misconfig` scanners over the calibration corpus (1,000 twin pairs, 2,000 twin directories, 12,488 files).

Trivy flagged 60 of 1,000 vulnerable twins and 60 of 1,000 fixed twins, all of them on SP-16, SP-41 and SP-42 (20 of 20 in both trees). On the other 47 entries it flagged nothing. `tests/reference-tools.test.ts` pins the published rows and the totals, and checks that every catalog entry has a line beside Sneaky Pete's recall and false-positive rate.

### The scope gate (3.1)

`src/gate/gate.ts` runs the eleven steps of section 5.2 in order and returns the first refusal with its own code. `src/gate/ed25519.ts` verifies the token signature over the canonical JSON with `signature` removed; keys and signatures are raw base64url Ed25519. `src/gate/jurisdiction.ts` validates a pack against `jurisdictions/pack.schema.json`, with the small checker in `src/gate/schema.ts`; `jurisdictions/se.json` is the Swedish pack, marked `unreviewed`, allowing only lanes 0 and 1 and never lane 2.

`tests/scope-gate.test.ts` generates 1,000 seeded bad tokens (250 malformed, 250 expired, 250 out of scope, 250 bot-signed) and demands the expected refusal code for each, then 100 seeded valid tokens that are accepted. The `SP-ACC-019` test adds 1,000 seeded bot attempts across lanes 1 and 2 (bot-signed, unknown signer, changed signature and missing signature) and refuses them all with their expected codes; a person-signed token for a bot identity is accepted. The `SP-ACC-021` test covers all 249 assigned alpha-2 country codes: every country without an installed jurisdiction pack is refused with `no-jurisdiction-pack`; every country with an `unreviewed` pack, in three case/spacing forms, is refused with `pack-not-reviewed`; and every installed unreviewed pack is refused too. It also covers every other refusal code the gate has, host coverage through a scope file, its tags, lanes, impacts and windows, the jurisdiction pack rules, and that the committed schema and the schema the checker uses are the same object.

### Signed reports and `report verify` (3.2)

`src/report/signing.ts` signs the canonical JSON of the report with `signature` set to null; `src/gate/ed25519.ts` signs and verifies it with Ed25519. `verifyReport(report, { publicKey })` now checks the signature as well as the chain and the parts of the report. `sneaky-pete report verify <file> [--key <base64url>] [--json]` runs it: a valid report prints `Valid.` and exits 0; the first problem goes to standard error and exits 1. `scan --signing-key <file>` signs the report it writes; the file holds a 32-byte Ed25519 seed in hex or base64url.

`tests/report-verify.test.ts` signs a report and checks it with the right and a wrong key, and checks the CLI. On 100 seeded reports it changes one byte in each of the 8,350 evidence events and requires the first problem to name that event; on one report it does the same for every byte of every event that a single-byte change can make while leaving valid JSON (more than 10,000 changes).

### The request budget, stopping rule and kill-switch recheck (3.3)

`src/gate/budget.ts` has `combinedBudget`, the smaller of the token's and the scope file's numbers for each field, and `RequestMeter`, a deterministic token bucket with a hard total. `src/gate/outbound.ts` is the single outbound request function: before every request it reads the stop callback, enforces at most 200 probes per check per route, and spends one unit of the combined budget. `src/gate/stopping.ts` implements P(new) = f1/n and `shouldStopProbing`: stop when it is below 0.05 after at least 10 probes, or at 200. `src/gate/killswitch.ts` now reads both stop-file places (`.sneaky-pete/STOP` and the scope file's `stopFile`) and gives a fresh reading for every request.

`tests/request-budget.test.ts` covers the bucket (burst, refill, hard total), the probe cap, the stop-file recheck and the threshold. Its seeded probe suite has 200 routes: with the rule on it sends 3,100 requests with at most 21 probes on a route; with the rule off it sends 40,000 requests with at most 200. Recall is 100 of 100 both ways, so the difference is 0, and both runs stay inside the 40,000 budget.

### The lane 1 canary proofs and the mutation score (3.4 and 3.5)

`src/lane1/lane-one.ts` has the first three lane 1 proof rules: `SP-01` and `SP-35` return a `canary-write` proof, `SP-02` a `canary-read` proof. Canary ids are `sp-canary-` plus the first 32 hex characters of a SHA-256. They use a deterministic in-process local-copy harness: the twin's state and its two identities, A (owner) and B (intruder). SP-35's two claims both win in the vulnerable twin and only one in the fixed one; SP-01 lets B write A's object only in the vulnerable twin; SP-02 lets B read A's canary only there. Tests over seeds 1 to 20 count 20 of 20 proofs for each of the three rules and zero fixed-twin findings. This proof set is not yet wired into `scan --lane 1`; the gate exists, but `scan` still refuses lane 1.

`src/bench/mutation-score.ts` has `seededMutationSuite(seed)` and `securityMutationScore`: killed compiled guard mutants divided by all compiled guard mutants, with the non-compiling ones counted apart. On the 50 seeded suites seeds 1 to 50 the score is reproduced exactly: 221 killed of 326 valid mutants, with 33 discarded.

### The minimum fix set (4.1)

`src/report/fix-set.ts` builds the vertex-split flow network of section 7.9 from the findings and the attack paths: a capacity-1 edge for every finding, unlimited edges for everything else, breadth-first augmenting paths visited in identifier order. The saturated split edges on the source side are the minimum fix set, sorted by id. `greedyFixSet(graph, k)` takes at each step the finding whose fix closes the largest weight of still-open paths, ties by finding id; a path weight is its largest finding probability.

`tests/fix-set.test.ts` compares the flow result with an exhaustive branch search on 200 seeded layered attack-path graphs of at most 20 findings (8 to 20 findings, with decoy findings), and checks that greedy closes at least (1 - 1/e) of the best weight for every budget against an exhaustive best-weight table. It also pins a small known graph and determinism.
### The estimated-miss interval (4.2)

`src/report/estimates.ts` has `estimateMissed(found, recall)` = found * (1 - recall) / recall, `missedInterval(found, recallInterval)` which applies the same formula at both ends of the recall interval (the upper end of the recall interval gives the lower end of the miss interval; a zero recall gives no estimate and a zero lower end gives no finite interval), and `estimateMiss` returning both.

`tests/estimate-miss.test.ts` runs 200 seeded runs: true recall 0.70 to 0.90, a calibration sample of 20 seeded twins gives the Wilson recall interval, and a run of 1,000 seeded flaws gives the found count. The miss interval contains the true number missed in 192 of the 200 runs (96%), above the 90% bar. It also pins the formula and its zero and invalid cases.
### SARIF 2.1.0 and the coverage rows (4.3)

`src/report/sarif.ts` renders `sarifLog(report, catalog)` and `renderSarif`: one rule per catalog entry (id, name, short and full description, family, CWE and OWASP properties) and one result per finding with `ruleId`, `ruleIndex`, `level` (error for proven, warning for probable, note for indicator), `message`, `partialFingerprints` (the finding id), `properties` (label, probability, lane, evidenceRoot), a `physicalLocation` when there is one, and a `codeFlow` for a structural proof. `schemas/sarif-2.1.0.json` is the official OASIS SARIF 2.1.0 schema.

`tests/sarif.test.ts` validates rendered logs against that schema with a small in-test draft-04 validator (refs, type, properties, enum, anyOf, oneOf, pattern, format, bounds, uniqueItems). It rejects a wrong version and a result with an invalid level, checks the level and code-flow mapping, and checks 100 reports (all 50 entries, both twins) have one coverage row for every catalog entry and every requested lane.
### Exploitation probability, LEV and the snapshot format (4.4)

`src/report/exploit.ts` implements section 7.8: `levLowerBound(record, cutoff)` is the NIST CSWP 41 section 4.1 lower bound, with `dates(d0, dn, 30)`, inclusive `datediff`, `winsize` and `weight = winsize / 30`; `exploitTerms` gives EPSS at the cutoff, KEV and LEV; `pExploit` is their maximum. The spec now carries the exact LEV equation and has decided the vulnerability snapshot: `bench/vulnerability-snapshot.json`, version `sneaky-pete.vulnerability-snapshot.v1`, with a cutoff, a maximum age and per-vulnerability known-exploited flag and dated EPSS points.

`tests/exploit.test.ts` checks the equation by hand (including the short-window weight), the max rule, snapshot validation, and reproduces the frozen reference values of 50 vulnerabilities in `bench/exploit-reference.json` for EPSS, KEV, LEV and P_exploit. The term that wins varies across the 50: EPSS, KEV and LEV each win some.
### The content manifest and content currency (4.5)

`content/manifest.json` is the content manifest of section 9.6: version `sneaky-pete.content.v1`, the catalog version and digest, the digest of every check module, one snapshot entry (vulnerability, cut-off 2026-12-21, maximum age 7 days) and an expiry date. `src/content/currency.ts` has `validateContentManifest`, `ageDaysAt` and `checkContentCurrency(manifest, now, override)`. A snapshot older than its maximum age, a manifest past its expiry and an age that cannot be read are stale. No override refuses the run; a valid override needs a written reason and an expiry still in the future and is then recorded in the decision; an expired or reasonless override is refused.

`tests/content-currency.test.ts` checks that the manifest actually matches the catalog and every current check module, that fresh content is allowed at the limit day, that stale content is refused with and without a valid override, that an expired or reasonless override is refused, that an unreadable age and an expired manifest count as stale, and that the plain report states the snapshot cut-off and its age in days.
### The four new stack adapters (4.6)

`src/graph/express.ts`, `src/graph/fastapi.ts`, `src/graph/django.ts` and `src/graph/rails.ts` are the four new adapters for Express, FastAPI, Django and Rails (the older Ruby stack). Each has its own seeded app generator for seeds 1 to 20 (`src/bench/express-apps.ts`, `fastapi-apps.ts`, `django-apps.ts`, `rails-apps.ts`) and is reached through `stackAdapterFor` in `src/graph/adapters.ts`. They read routes as entries, handler, edge and data guards, sinks with operation and taint, tables and row-level policies; the family A/B checks no longer name the nextjs adapter.

`tests/express-adapter.test.ts`, `tests/fastapi-adapter.test.ts`, `tests/django-adapter.test.ts` and `tests/rails-adapter.test.ts` recover every route, guard, sink, data policy and table in the 20 manifests of each stack. `tests/express-adapter.test.ts`, `tests/fastapi-twins.test.ts`, `tests/django-twins.test.ts` and `tests/rails-twins.test.ts` run SP-01 to SP-10 on each stack's own seeded twins: the planted flaw is found and the fixed twin has no finding. `SP-ACC-017` is `checked`.
### The Milestone 4 close (4.7)

As of 2026-12-23, Milestone 4 steps 4.1 to 4.7 are `checked`, and the three Milestone 4 bars `SP-ACC-015`, `SP-ACC-016` and `SP-ACC-017` are `checked`. Milestone 5 bars `SP-ACC-018`, `SP-ACC-019`, `SP-ACC-021`, `SP-ACC-022` and `SP-ACC-023` are `checked`. Of the 23 acceptance bars, 22 are `checked`, none is `not run` and only `SP-ACC-020` is `not built`. The four bars withdrawn after the review (`SP-ACC-008`, `SP-ACC-009`, `SP-ACC-011`, `SP-ACC-014`) were restored after their tests were made able to fail.

The review findings outside those four bars (B1 to B5, C, D2 to D12 and E) remain open. This close records them; it does not claim they were fixed. `npm run verify` passes with 567 tests in 37 test files.
### Review corrections (2026-12-22)

The Milestone 3 review found fail-open edges in the trust core and the readers. Fixed here:

1. `verifyReport` refuses an unsigned report when a public key was supplied; a stripped signature is no longer "Valid." with `--key`.
2. `validateScopeFile` now checks every environment, including `maxImpact`; a missing or misspelled impact is `invalid-scope-file`. The impact rank lookup also defaults to read-only.
3. A `.git` or `commondir` pointer may not leave the folder being read.
4. Git object inflation is capped at `MAX_GIT_OBJECT_BYTES` (2 MiB), for loose objects and pack objects.
5. The SP-41 `chmod` flag group is unambiguous; the hostile line no longer backtracks.
6. `.gitignore` matching is a linear automaton, not a backtracking regular expression.
7. The jurisdiction pack's country must equal the token's country (`jurisdiction-country-mismatch`).
8. A request with no lane, family, target or impact is `malformed-request`; lane 1 needs a repository target.

Regression tests are in `tests/review-fixes.test.ts` and the new cases in `tests/scope-gate.test.ts`, `tests/report-verify.test.ts` and `tests/repo.test.ts`. The review findings about acceptance bars that could pass by construction, twin-seed independence, detection quality and the smaller items remain open and are not claimed fixed here.
---

## What Is Not Verified

**About what the three checks find:**

- **Recall on real code.** The 20 of 20 in the recall matrix is counted on Sneaky Pete's own generated fixtures, and the same hand wrote the checks and the fixtures. It is an upper bound. The first scan of real code found a way of writing a setting that this count had not seen, and nothing says it was the only one.
- **False positives on real code.** No finding on 20 small generated apps says little about a large repository. The first scan of real code gave findings and no rate.
- **The held-out seeds.** No threshold was tuned on seeds 1 to 20 yet, so the result on seeds 21 to 25 is no independent evidence.
- **The probability of a finding.** The 0.954545 on every finding follows from a prior of 0.5, which is a placeholder, and a ratio of 21 counted on those fixtures. It is not a measured chance that the finding is real.
- **Git history beyond the files the working tree holds.** The reader searches the history of the files the working tree holds. A path that a later commit deleted is not listed, so its history is not searched. A shallow boundary, a missing object, an alternate object store, a version 1 pack index, a replaced object and a SHA-256 repository are not read; an incomplete or unreadable history is named in the report.
- **A split index, a sparse checkout and a SHA-256 repository.** The index reader detects and names them in the report and falls back to the ignore rules. They are not read.
- **A tracked file that is not on disk, and a submodule.** The reader reads the working tree. A path the index lists but the tree does not hold is not read, and a gitlink entry is not followed.
- **Pipeline files.** `SP-42` reads them line by line. It is no YAML parser: flow style, anchors and included files are not understood.
- **Settings on two lines.** `SP-41` reads one line at a time. A name on one line and its value on the next are not found.
- **Every alternative of every pattern.** Each pattern in the lists of the three checks has at least one test case that makes it fire. Not every alternative inside a pattern has one.

**About the engine:**

- **Other machines.** The counts above come from one machine. Since 2026-12-19, GitHub runs `npm run verify` on Linux, Windows and macOS with Node.js 22 and 24, and all six passed. That includes the README example, so its JSON report is byte-identical on those machines. No other report has been compared across machines. Since 2026-12-21 a pull request runs the two Linux jobs only; the full matrix runs on a push to `main` and on a manual run.
- **The compliance check reads text.** It is a tripwire against drift, not a sandbox. A module name that is put together at run time is reported, but code that hides what it does from a text search is not found.
- **Large repositories.** Memory was not measured, and speed only as the figure above. A file over 2 MiB is counted and not read.
- **An unreadable file.** One file that cannot be read stops the scan of a whole folder. Leaving it out and naming it is not built.
- **The `nextjs-supabase` adapter beyond the generated apps.** It is counted on the 200 generated graph apps only. Pages-router routes, server actions, webhook routes, client reachability, key usage and the other sink kinds are not read yet.

**About the documents:**

- **The statistics in `VISION.md`.** They were taken from search summaries of the sources, and the sources were not read in full.
- **The CWE and OWASP mappings.** They were confirmed against the official pages on 2026-12-21; the names and the change of SP-12 are in [docs/mapping-confirmation.md](./docs/mapping-confirmation.md). The classification is the project's judgment and no second reviewer has checked it.
- **The evidence grades.** They are a first judgment of how well each catalog entry is supported.
- **Every default marked "pending calibration"** in the specification, section 7.11.
- **The legal statements.** Nothing has been reviewed by a lawyer. That includes [LICENSE.md](./LICENSE.md) and [LEGAL.md](./LEGAL.md).
- **The research reports in `docs/`.** They are the owner's research, and their claims and sources were not re-checked. All four are edited copies: names were replaced with descriptions by hand, and most source links were removed, so a reader cannot follow a claim to its source from these files. The unedited reports are not in the repository.

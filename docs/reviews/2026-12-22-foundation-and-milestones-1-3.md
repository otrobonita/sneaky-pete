# Code review: the foundation and Milestones 1 to 3

| | |
| :--- | :--- |
| **Date** | 2026-12-22 |
| **Reviewed by** | Fable 5.2 and Grok Build 4.7 |
| **Scope** | All of `src/`, `tests/`, `scripts/` and the workflows on `main` at commit `0337547` (the merge of pull request 41) |
| **Kind** | Read-only. The review changed no file in the repository |
| **Follow-up** | Pull request 43 (`fix/review-1-6`) addresses findings A1 to A8 and D1. It was merged on 2026-12-22 as commit `92fc609`. The review did not cover the fixes |

Line numbers refer to commit `0337547`. They move as the code changes.

## Method

Four reviewers read one area each: the trust core, the repository readers, the checks and the graph, and the surfaces and claims. Each had to reproduce a finding with a script against the built code before reporting it. The most serious findings were then checked a second time, by reading the code or by running the command line.

Each finding below carries one of three marks.

| Mark | Meaning |
| :--- | :--- |
| **Confirmed twice** | Reproduced by the first reviewer, then read or rerun in the second pass |
| **Reproduced once** | Reproduced by the first reviewer only |
| **Plausible** | Found by reading. Not reproduced |

## Verdict

The foundation is sound where it matters most. The cryptography, the canonical JSON, the parsers and the determinism all held up.

The review found three other kinds of problems:

1. Fail-open edges around the trust core.
2. Ways a hostile repository can hang or mislead a scan.
3. Acceptance bars that are marked `checked` but cannot fail.

## A. Fix before Milestone 4 builds on it

| # | Finding | Where | Mark |
| :--- | :--- | :--- | :--- |
| A1 | `report verify --key` accepts a changed report whose signature was removed and whose chain was recomputed. A public key never makes a signature mandatory. No test covered "key given, signature absent" | `src/report/ledger.ts:104` | Confirmed twice |
| A2 | A missing, misspelled or wrong-case `maxImpact` in a scope file allows every impact. The rank lookup gives `undefined`, and the comparison is then always false. `validateScopeFile` never looked inside `environments` | `src/gate/gate.ts:405` | Confirmed twice |
| A3 | A `.git` file with a `gitdir:` line sends the reader outside the scanned folder. A clean folder reported a sibling's secret. On Windows a network path was contacted. `commondir` has the same flaw | `src/repo/git.ts:20-31` | Confirmed twice |
| A4 | Decompression has no size cap. A 1 MB Git object inflated to 1 GiB in memory | `src/repo/git-objects.ts:96`, `:197` | Confirmed twice |
| A5 | A 115-byte `chmod` line hangs a scan for 40 seconds. The flag group in the pattern backtracks exponentially. SP-41 and SP-42 have no line-length cap | `src/checks/sp41.ts:98` | Confirmed twice |
| A6 | One `.gitignore` line with six stars hangs a scan for 66 seconds. Each star becomes a backtracking group | `src/core/ignore.ts:23-39` | Confirmed twice |
| A7 | The gate never compares the jurisdiction pack's country with the token's country. A reviewed pack for another country allowed lane 2 | `src/gate/gate.ts:426-459` | Reproduced once |
| A8 | An empty request, or lane 1 with no repository target, passes all gate steps | `src/gate/gate.ts:359-412` | Reproduced once |

## B. Acceptance bars that cannot fail

These bars are marked `checked`, but their tests pass by construction.

| # | Bar | Finding | Where | Mark |
| :--- | :--- | :--- | :--- | :--- |
| B1 | SP-ACC-011, lane 1 proofs | A proof is returned when the `vulnerable` argument is true. No twin is generated or run | `src/lane1/lane-one.ts` | Confirmed twice |
| B2 | SP-ACC-011, mutation score | The score of 221 of 326 counts random booleans. No guard is mutated and no test is run | `src/bench/mutation-score.ts:32-46` | Confirmed twice |
| B3 | SP-ACC-008 and 009, recall and fusion | For 37 of the 50 entries, all 25 seeds are one fixed snippet with a different name suffix. "20 of 20" is one sample counted 20 times. The held-out seeds equal the calibration seeds. The rules match the snippet's own tokens | `m2-twins.ts:455-475` | Reproduced once |
| B4 | SP-ACC-014, stopping rule | Every vulnerable route answers within 5 probes and the rule cannot stop before 10. The recall comparison within 0.02 cannot fail | `tests/request-budget.test.ts` | Reproduced once |
| B5 | All bars | The `documents.statuses` rule is satisfied by any existing script name. All 14 checked bars name the same command | compliance check | Reproduced once |

Each bar needs either a test that can fail, or a status in `VERIFICATION.md` that says what was shown.

## C. A clean report says more than the scan did

| # | Finding | Where | Mark |
| :--- | :--- | :--- | :--- |
| C1 | An entry counts as `tested` whenever its check ran, even on 0 files. A scan of an empty folder printed "49 of the 50 catalog entries were tested" and exited 0 | `src/report/scan.ts:193-200` | Confirmed twice |
| C2 | Files hidden by `.gitignore`, `node_modules/` or `.sneaky-pete/` are neither named nor counted. One line in the scanned repository's own `.gitignore` turned a finding into exit 0 | `src/repo/directory-view.ts:120`, `:128` | Reproduced once |
| C3 | A version in Git history that is binary or over 2 MiB is dropped without a count | `src/repo/git-history.ts:207` | Reproduced once |
| C4 | The compliance check skips a source file over 2 MiB without saying so | compliance check | Reproduced once |
| C5 | One corrupt object turns off history for all later files. The exit code stays 0 | `src/repo` | Reproduced once |
| C6 | The marker `sneaky-pete:synthetic-fixture` in any scanned file silences its findings. The file is named, but the exit code is 0 | `src/checks` | Reproduced once |
| C7 | An index written with `index.skipHash` is rejected, so tracked-but-ignored files go unread | `src/repo/index.ts:157-160` | Reproduced once |

## D. Detection quality on ordinary code

The rules fit the generated apps much better than ordinary code.

| # | Finding | Where | Mark |
| :--- | :--- | :--- | :--- |
| D2 | A guard name anywhere in the handler body counts, including in a comment or after the write. `// TODO: await requireUser(request);` silences SP-01 | `src/graph/nextjs-supabase.ts:346`, `:496` | Reproduced once |
| D3 | Guards are recognized only by the generator's five names. The standard `supabase.auth.getUser()` check is reported as missing authentication | `src/graph/nextjs-supabase.ts` | Reproduced once |
| D4 | Shared guard nodes merge the chains of different routes, so a guarded route is reported | `src/graph/graph-support.ts:47`, `depth.ts` | Reproduced once |
| D5 | Handlers are dropped silently: a return type with braces, arrow-function exports, a body with a quote inside a regular expression literal, `route.js` files. Route groups stay in the path | `src/graph/nextjs-supabase.ts:41-84`, `:89`, `:98`, `:157` | Reproduced once |
| D6 | `create table if not exists` is parsed as a table named `if`. Quoted identifiers are misparsed. The pattern shows this plainly, but the second pass did not reproduce the false SP-06 the first reviewer reported | `src/graph/nextjs-supabase.ts:243`, `:260` | Reproduced once, symptom unconfirmed |
| D7 | Quoted policy names and policies with no `TO` clause are not seen | `src/graph/nextjs-supabase.ts:222`, `:278`, `src/checks/sp07.ts:18` | Reproduced once |
| D8 | SP-16 misses typed assignments (`const apiKey: string = "..."`), hard-coded fallbacks after `process.env.X \|\|`, `SUPABASE_SERVICE_ROLE_KEY`, signed web tokens, and connection strings with passwords | `src/checks/sp16.ts:119-127`, `:166` | Reproduced once |
| D9 | In `sp11.ts` to `sp50.ts`, one safe-looking token anywhere in a file silences the rule, and comments are read as code. The pattern lists are neither exported nor tested per entry, which `AGENTS.md` requires | `src/checks/sp11.ts` to `sp50.ts` | Reproduced once |
| D10 | SP-41 evasions: a nested call in `chmod`, `ssh -oStrictHostKeyChecking=no`, code after a one-line block comment, continuation lines | `src/checks/sp41.ts` | Reproduced once |
| D11 | SP-42 evasions and false alarms: the make `-` prefix is stripped, `test.describe.skip`, `; true`, missing gate words | `src/checks/sp42.ts` | Reproduced once |
| D12 | SP-08 reads only files ending in `.env`, not `.env.local`. It resolves only `.ts` and `.tsx` imports, and it fires on a comment | `src/checks/key-usage.ts` | Reproduced once |

## E. Smaller items

**Gate and tokens**

- The gate throws where it should return a refusal code: a lone surrogate in `tokenId`, `1e999`, `environments: [null]`, missing `tags`, a window of `{}`.
- `Date.parse` is lenient for `now`, `notBefore` and `notAfter`. A time without a zone gives a machine-dependent decision.
- A transport that throws is never counted, so the 200-probe cap is bypassed (`src/gate/outbound.ts:68-71`).
- The schema checker reads inherited properties, so `constructor` or `toString` pass as known or required fields (`src/gate/schema.ts:90-92`).
- Only the exact text `unreviewed` blocks lane 2. A `controlProof` of `{}` counts as present.
- No whole-day or overnight window can be written. This fails closed. The same key listed as person and bot resolves by file order.
- The token bucket drifts at the refill boundary because of floating-point arithmetic (`src/gate/budget.ts:53`).

**Reports and command line**

- D1: `VERIFICATION.md` line 80 gave a stale digest for the README example. Confirmed twice.
- `report verify` exits 4 with an internal error on a malformed report. `--json` prints nothing on failure. Extra keys on events of unsigned reports pass.
- `--now 2026-02-30T10:00:00Z` is accepted and rolled over to March 2. Repeated flags are last-wins.
- `bench run --out` with an existing directory exits 4.
- The summary line says "1 were not".
- `toPrettyJson` reorders integer-like keys (`src/core/canonical.ts:67-69`). Latent.

**Repository readers**

- A file name with a lone surrogate stops the whole scan on Windows.
- Three undocumented differences from Git's ignore rules: a trailing tab, an unclosed bracket, non-ASCII in a class.
- Line numbers in the graph code count only `\n`.
- `Math.log2` is used in sibling surprise, although the file header says no transcendental function. Plausible.

**Compliance check and workflows**

- The compliance patterns miss plain variants: `new Date;`, `Date['now']()`, `process.getBuiltinModule(...)`, and an import with a quote in a comment before `from`.
- The text-only test in the workflow compares only the last commit. Plausible.
- Actions are pinned by tag, not by commit hash. One workflow lacks `persist-credentials: false`. Plausible.

## What held up

- **Signatures:** the Ed25519 check runs over the same bytes that are then used. The signer identity and canonical JSON are sound.
- **Host matching:** case differences, trailing dots and look-alike hosts are refused.
- **Gate order:** the refusal order is stable, and the stop check runs on every attempt.
- **No network:** nothing under `src/` imports a network module.
- **Parsers:** the pack, delta and index parsers survived every malformed input tried. Ref names are checked.
- **Links:** symbolic links and junctions are not followed.
- **Determinism:** sorting is by code units everywhere. Seeding goes through SHA-256 and a seeded generator. There is no unseeded randomness under `src/`.
- **Checks:** no regular expression state leaks between files. SP-16 timing is linear. Graph walks terminate. The formulas guard against division by zero.
- **Secrets:** they are redacted in both report formats.
- **Tests:** all 433 tests in 23 files pass. The README example is 25,732 bytes. The scope-gate test really builds 1,000 tokens.

## Pete on its own code

The review ran Pete's own test suite (`npm run verify`) and the command line on small cases. It also ran one lane 0 scan of Pete's own repository at commit `0337547`.

- The scan read 165 files and tested 49 of the 50 entries. It exited 1 with 0 proven and 76 probable findings.
- The first finding is SP-11 at `src/bench/m2-twins.ts:35`. That file is the generator, and the line is a flawed snippet it holds on purpose as text. The 76 findings were not triaged one by one.
- Generated twins carry no file marker by design, so the generator's own source is reported. This is the "comments and strings are read as code" class of finding D9, seen on Pete itself.

Lanes 1 and 2 were not run. Lane 1 is not wired into the scan command, and lane 2 sends requests.

## Not covered

- Cases that exist only on Linux or macOS. The review ran on Windows.
- Repositories that use SHA-256 object names.
- The fixes in pull request 43. This document records the findings, not a review of the fixes.

## Status of the findings

| Group | Status on 2026-12-22 |
| :--- | :--- |
| A1 to A8, D1 | Addressed in pull request 43, per its description: 439 tests in 24 files. Merged, and not reviewed here |
| B1 to B5 | Open. `SP-ACC-008`, `SP-ACC-009`, `SP-ACC-011` and `SP-ACC-014` were withdrawn to `not run` after this review; the underlying requirements remain open |
| C, D2 to D12, E | Open. The Milestone 4 close records them and does not claim they were fixed |

**Follow-up disposition (2026-12-23).** After this review the findings were worked through in the stacked `review/*` pull requests. B1, B2 and B4 have restored tests and their four acceptance bars are `checked`. B3 gained seeded helpers and fresh seed variation in #71. B5's document check now requires the bar id to occur in `tests/**/*.ts` (#117) and the named npm script graph to reach `node --test` (#119); the checked rows share `npm run verify`, which runs the named tests. C1 to C5 and C7 are fixed; C6 is the by-design marker of specification section 8.1 (the marker skips a file only after the report names it and warns the reader). D2 to D12 are fixed, including the defence-depth route isolation and the SP check hardening. All E items are fixed or clarified. `npm run verify` passes with 555 tests in 37 files and the README example is 26,074 bytes.

Pull request 43 changes one behavior on purpose: a linked worktree's `.git` pointer leads outside its folder, so its history is no longer read.

# CONTINUE — Session Handover State

## Where It Stands (2026-12-19)

**The foundation (`v0.1`) is built.** `npm run verify` passes with 313 tests and a compliance check of 15 rules. `SP-ACC-001` and `SP-ACC-002` are `checked`, and the other 21 bars are `not built`.

- **What runs.** A lane 0 scan reads a folder, runs the checks for `SP-16`, `SP-41` and `SP-42`, and writes a report that is the same, byte for byte, for the same files, seed and time. The [README.md](./README.md) lists the commands and shows a run.
- **What does not exist.** The other 47 checks, the security property graph, lane 1 and lane 2, the scope gate apart from the stop file, the HTTP gateway and the MCP adapter. The table in section 1.2 of the specification has the details.
- **Git.** The repository is public on GitHub, on the branch `main`. There is no tag and no release. `dist/`, `node_modules/` and `.private/` are ignored.
- **Where it ran.** On one machine, with Windows 11 and Node.js 24.14.1. Node.js 22, Linux and macOS have not been tried.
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
- **`src/repo/`.** The directory reader, the in-memory reader, and the reader of the commit ID from the files of the git directory.
- **`src/gate/`.** The clock, which is the only place that reads the time, and the stop file.
- **`src/bench/`.** The twin generator for the three built entries, and the recall matrix in `bench/recall-matrix.json`.
- **`src/report/`.** The evidence chain, the JSON report, the plain-language report, and the check of a report against its own chain.
- **`src/surfaces/`.** The command line.
- **`src/compliance/`.** The 15 rules of the compliance check, including the document checks that were run by hand before.
- **`tests/`.** Ten test files and their shared helpers.
- **License.** The MIT License in [LICENSE.md](./LICENSE.md), with a notice in [LEGAL.md](./LEGAL.md) (2026-12-19).

**After the build, the same day:**

- **A check of the tests.** Small changes were seeded into a copy of the engine, in two samples. What the tests did not notice became tests. Every pattern list and word list of the three checks is exported, and a test demands a case for each entry.
- **A first scan of code that this project did not write.** All four findings in a package manager were false, and a setting under a quoted name had never been matched. The pattern rules that came from it are in section 3.2 of the specification, and the classes of correct matches that are no flaws are in section 8.5.
- The [verification register](./VERIFICATION.md) has the counts of both, and says what neither of them shows.

**Before publishing, the same day:**

- **Names out of three more documents.** The name history and the reports on triggers and on openness were cleaned the way the interface report had been. It was folded into the first commit, so no published commit holds the names. A script compared each cleaned file with its original; the [verification register](./VERIFICATION.md) has the result. The origin document and the sources table of the vision keep their names. The owner decided that on 2026-12-19, because they list the reference tools and the sources.
- **A logo.** `docs/assets/logo.jpg` is a temporary logo from the owner, a reduced copy of the image the owner supplied.
- **A later module.** The owner proposed a replay of a complete scan as an animated film. It is recorded as work beyond version 1: section 9.7 and open question 12 of the specification, section 9 of the vision, and finding 17 of the look-back trail.
- **Kept outside the repository.** The unedited research and the full-size logo are in `.private/`, a folder on the owner's machine that git ignores.

**The roadmap, after publishing:**

- **What done means, in the README.** The roadmap table says in one line when each milestone is done, in words and not only by bar number.
- **Milestone 1 in steps.** It is cut into six steps, each with a measurable result, in the order the code needs. Closing the two limits of the directory reader is a step of the same kind. The table is in the [README](./README.md), and finding 18 of the look-back trail says why.

**What building it taught** is in findings 15 and 16 of the look-back trail, in section 10 of the vision. Finding 15: every convenience a scanner offers is a place to hide from it. Finding 16: a decoy is only as varied as its author, so real code finds what the twins cannot. The fixes are in the code, and the limits that remain are in sections 3.2, 4.5 and 8.5 of the specification.

## Next Up

1. **Run it somewhere else.** `npm install` and `npm run verify` with Node.js 22 on Linux or macOS. Then compare the JSON report of the README example with the one from this machine: the verification register has its size and digest. The same bytes are expected, and that has not been shown.
2. **Scan applications, and let someone else read the findings.** The first scan read libraries, and the hand that wrote the patterns read its findings. The catalog is about applications that coding agents write. A few of the owner's own repositories are the next step: read every finding, and write down each flaw that is known to be there and was not found. Lane 0 reads and nothing else.
3. **Close the two limits of the directory reader** (section 4.5 of the specification). Read the index of the git directory, so that a tracked file is read whatever an ignore file says. Read history, so that `SP-16` finds a secret that was committed and later removed. Both without running a git program. It is the first row of the step table in the [README](./README.md), and it does not depend on Milestone 1.
4. **Build Milestone 1, one step at a time** (`SP-ACC-003` to `SP-ACC-006`). The [README](./README.md) has the six steps and says when each is done. The generator for graph seeds 1 to 200 comes first, because `SP-ACC-003` and `SP-ACC-004` are counted on it. Then the graph and the `nextjs-supabase` adapter, defense depth, the lane 0 rules for family A and for family B, and sibling surprise last, because its bar is counted on the twins that arrive with those rules.

## Waiting on the Owner

- **The bigger plan.** The owner said a larger plan for the project would follow.
- **Decisions:**
  - The terms for contributions, and whether the engine moves to Apache-2.0, which [docs/open-by-heart.md](./docs/open-by-heart.md) recommends. The license itself is decided: MIT.
  - A trademark clearance search for Sneaky Pete before any public launch.
  - Names in patterns. The rule followed in the code: a key format, a detector and a message get a neutral name, and a pattern holds the name of a tool, a command or a key prefix only where it cannot match without it. The owner has not confirmed this rule.
  - Which names stay in the cleaned documents. Open standards, laws, public bodies and foundations are named, and the name history names the package registries and the code host. Each file says at its top what it keeps. The owner has not confirmed that line.
  - The logo. The one in `docs/assets/` is temporary, and [LEGAL.md](./LEGAL.md) leaves it outside the license until its terms are decided.
  - How a flaw in Sneaky Pete itself is reported, now that the repository is public. A `SECURITY.md` and a route for reports are due before any release (section 11.1 of the specification).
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

- **Keep the statuses honest.** A bar is `checked` only when its command exists, has been run, and passed.
- **A step is finished before the next one starts.** Its row in the README changes to `checked` only when its count exists, has been run, and passed. A bar changes in the verification register when the whole bar is reached.
- **A commit or a pull request names no agent, no harness, no coding agent and no model.** Not in a message, a title, a description or a contributor line. The owner set this rule on 2026-12-19.
- **The specification leads.** Where the vision and the specification disagree, fix the specification first and then the vision.
- **Use the look-back rule.** A new finding sends you back to the earlier decisions; record what it changed in section 10 of the vision.
- **No AI/ML models in version 1,** no unseeded randomness, and no time read outside `src/gate/clock.ts`.
- **A pattern needs a test case.** Every pattern list and word list in `src/checks/` is exported, and a test demands a case for each of its entries. A new pattern comes with a line that makes it fire and a similar line that does not.
- **A false alarm on real code becomes a test line.** When a finding on real code is false and a rule can say why, the rule goes into section 3.2 of the specification and the line into the tests, beside a similar line that must still fire. When no rule can say why, the class goes into section 8.5 of the specification. A list of names from one vendor is no rule. Neither is a rule that would also hide a name under which a credential is kept elsewhere: then the false alarm stays.
- **What a scan leaves out shows in its report.** A marker, an ignore rule or a size limit that hides a file is a place to hide a flaw. Name it or count it in the report. Where that is not done yet, the limit stands in the specification and in the verification register.
- **Text from a scanned repository must never break a scan quietly.** A pattern, a file name or a file's content from the repository under test must not make a scan fail, and must not make it skip something without saying so. A file that cannot be read stops the scan with a message that names the file (section 4.5 of the specification).
- **Synthetic fixtures only.** Hosts are `localhost` or end in `.invalid`. Secrets are generated from the seed and carry the value marker, and no source or test file holds a written-out value in a real key format. A source or test file that holds flawed lines on purpose carries the file marker in its first five lines. The generated twins never carry it.
- **The compliance check reads `src/` and `tests/` as text.** It reports a line that looks like the import of a package and an address whose host is not a fixture host, also inside a string. A test that needs such text puts it together at run time. Special characters are written as escapes.
- **No company or product names in new documents.** Describe them neutrally instead, as in [docs/ui-research.md](./docs/ui-research.md). Open standards, laws, public bodies and foundations may be named. The same holds for what a scan of real code found: say what kind of code it was, not which package. The origin document and the sources table of the vision keep their names, by the owner's decision.
- **Nothing from `.private/` goes into a commit.** It holds the unedited research, with the names, and the full-size logo.
- **Unverified claims stay marked.** The list is at the end of the verification register.

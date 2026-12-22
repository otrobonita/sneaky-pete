# Reference tool on the calibration corpus

`SP-ACC-010`: the calibration corpus is run through each reference tool from the origin document that reads a repository, and the per-entry results are published beside Sneaky Pete’s.

## The tool and the run

- **Tool.** Trivy 0.77.0 (`aquasec/trivy:latest`), run in Docker on 2026-12-21. Of the tools that the origin document names, Trivy is the one that reads a repository without a running target (code, dependency and secret scanners). The network scanners and web scanners need a running target (section 13, open question 2); the autonomous agents need a model and a running app.
- **Scanners.** `secret` and `misconfig` (the repository-reading parts). The corpus has no lockfile, so there is no dependency graph to scan.
- **Command.** `trivy fs --format json --scanners secret,misconfig --output /corpus/trivy-secret-misconfig.json /corpus` with the corpus mounted at `/corpus`.
- **Corpus.** Calibration seeds 1 to 20 for all 50 entries: 1,000 twin pairs, 2,000 twin directories, 12,488 files. The directories were written from `generateTwin`; they are not committed.
- **What counts as a hit.** A twin is flagged when Trivy reports at least one secret or misconfiguration in any file under that twin’s directory.

The raw JSON is kept at `bench/reference-trivy.json`: one row per entry, with `flaggedOnVulnerable`, `flaggedOnFixed` and the rule ids that fired.

## Per-entry results beside Sneaky Pete’s

| Entry | Sneaky Pete recall | Sneaky Pete false-positive rate | Trivy flagged on vulnerable | Trivy flagged on fixed |
| :--- | ---: | ---: | ---: | ---: |
| SP-01 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-02 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-03 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-04 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-05 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-06 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-07 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-08 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-09 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-10 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-11 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-12 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-13 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-14 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-15 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-16 | 1.000000 | 0.000000 | 20/20 | 20/20 |
| SP-17 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-18 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-19 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-20 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-21 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-22 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-23 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-24 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-25 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-26 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-27 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-28 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-29 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-30 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-31 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-32 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-33 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-34 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-35 | not tested | not tested | 0/20 | 0/20 |
| SP-36 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-37 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-38 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-39 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-40 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-41 | 1.000000 | 0.000000 | 20/20 | 20/20 |
| SP-42 | 1.000000 | 0.000000 | 20/20 | 20/20 |
| SP-43 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-44 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-45 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-46 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-47 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-48 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-49 | 1.000000 | 0.000000 | 0/20 | 0/20 |
| SP-50 | 1.000000 | 0.000000 | 0/20 | 0/20 |

## What the numbers say

- Trivy flagged 60 of 1,000 vulnerable twins and 60 of 1,000 fixed twins. It found something on 3 of the 50 entries: SP-16, SP-41, SP-42.
- On those three entries it flagged 20 of 20 vulnerable twins and 20 of 20 fixed twins: it also fires on the fixed twin, so it does not tell the seeded flaw from the fixed tree there. On the other 47 entries it flagged nothing.
- The rules it reported are `DS-0026` (no HEALTHCHECK in a Dockerfile) and, on SP-16, `stripe-secret-token`, `aws-access-key-id`, `github-pat` and `private-key` on the synthetic fixture values. It did not report any of the other seeded flaw classes.
- Sneaky Pete reports a recall of 1.000000 with a false-positive rate of 0 on all 49 entries that have a lane 0 rule; SP-35 has no lane 0 rule. The two are published side by side, never merged into one rate.

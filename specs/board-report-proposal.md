# Proposal: Pete's Board Report

> **Status: an idea, not decided and not built.** It is not part of the specification until the owner accepts it and its rules move into [sneaky-pete-spec.md](./sneaky-pete-spec.md). The visual idea comes from a year-in-review page that a developer platform showed its users in 2026. Only the idea is kept here, not its design or content.

## The Problem

A board, an audit committee or an owner who does not read code still has to decide about security: what to fix first, what to fund, and when to buy a manual pen-test. The plain-language report (section 9.4 of the specification) is written for the team that fixes. A board needs the same facts over a longer period, on a few pages, in a form that can be read in five minutes and checked afterward.

## The Idea: a Booklet, Presented by Pete

The board report is a short booklet of a few spreads, like a passport. Each spread carries one message. Pete presents it, in the voice that section 9.4 describes: a former attacker who changed sides and now works for the owner. The look is tactile and calm: large numbers, stamps, a name tag, and a printed line at the bottom that a machine can read.

### Spread 1: Who and what

- The system that was tested, the period, and the scope that a person signed.
- Three to four large numbers, each with a word under it: runs, proven findings still open, findings fixed in the period, and the median days from finding to fix.
- A name tag: "Hello, my name is Pete", with one sentence on what he looked for.

### Spread 2: The period, stamped

- One stamp per month or per release. The stamp says what happened, not how good it was:
  - **Inked:** runs happened and no proven finding was left open.
  - **Red:** a proven finding was open at the end of the month.
  - **Dashed and empty:** nothing was tested. An empty stamp has the same size and weight as an inked one, because what was not tested is a fact too (findings 10 and 15 of the look-back trail).
- One sentence under the stamps, such as "April had the most runs. Two months were not tested."

### Spread 3: Fix these first

- The minimum fix set (section 7.9 of the specification), at most five items, each in one line a board can read.
- For each item, the kind of attacker it would help, taken from [the actor overview](../docs/actors-overview.md): an automated opportunist, an access broker, the way in for a ransomware crew. This turns a catalog identifier into a risk a board recognizes.

### Spread 4: What Pete does not see

- The families that were `cannot test`, the 47 entries that are not built yet in early versions, and the probable misses with their intervals (section 7.5, and section 9.4, items 2 and 5).
- What no automated test covers: a helpdesk talked into resetting access, insiders with valid keys, and a compromised supplier.
- When to buy a manual pen-test (section 9.4, item 6), in one sentence the board can act on.

### Spread 5: How to check this booklet

- The evidence roots of the reports the booklet is built from, the content stamp, and the command that verifies them.
- **A machine-readable line** at the bottom, in the style of a passport's two coded lines. It holds the period, the counts on the booklet and a short digest of the reports, with a check digit. Anyone can recompute it from the reports. A number that was changed by hand no longer matches.

## Rules

These are the rules the proposal would add to the specification. They follow from decisions already made.

1. **Only facts from reports.** Every number, stamp and fix comes from the JSON reports of the period. Nothing is typed in by hand, and the voice adds no fact (section 9.4).
2. **Never one score.** No grade, traffic light or index for the whole system (finding 10). The booklet shows counts, what was not tested, and intervals.
3. **What was not tested has the same weight** as what was found, on every spread.
4. **The same reports give the same booklet, byte for byte.** Fixed templates, no generated text, no time read outside the clock (finding 7).
5. **One file, offline.** A single HTML file with its fonts and images inside, that prints to a few pages for a board pack. No network request, no tracker, no external font, and no analytics.
6. **Readable for everyone.** It works without color, with reduced motion and with a screen reader. Every stamp has a text label.
7. **No personal data.** The booklet names the system and the scope, not the people who wrote the code.
8. **Regulatory links keep their status.** A link to a law or a standard shows `draft` until the legal track confirms it (section 9.5).

## Open Questions

- **Where the period comes from.** A booklet reads many reports. Sneaky mode already keeps a summary since the owner last looked (`sneaky-pete sneaky status`, section 9.4). The booklet needs a store of past reports with their evidence roots, and the order to read them in.
- **When it can be built.** The fix set and the probable misses arrive in Milestone 4, so a complete booklet fits after it. A first version with spreads 1, 2 and 5 could come earlier.
- **The command.** A name such as `sneaky-pete report board --from <date> --to <date>`, and whether it belongs to the report command or to sneaky mode.
- **The language.** The same question as for the plain-language report (open question 6).
- **The look.** A real design needs the permanent logo and a design system. The interface research ([docs/ui-research.md](../docs/ui-research.md)) is the starting point.

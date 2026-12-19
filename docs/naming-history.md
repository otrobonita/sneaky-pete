# Naming the Penetration Tester

*A little history of a name*

> **Edited for an open repository.** In the name checks, the names of companies and of their products are replaced with neutral descriptions, and links to company pages are removed. The candidate names themselves are kept, also where another product has the same name, because they are what was checked. The package registries and the code host are named, because whether a name is free can only be said per registry. The opening text and the list of candidates are the owner's own words and are unchanged. The unedited text is not part of this repository.

Every serious security operation deserves a serious name. Or perhaps not.

The idea started with Penny Lane, which sounded rather charming, approachable and just mischievous enough. Unfortunately, it was probably taken. Then came Pennies, suggesting something cheap, lightweight and easy to run — not necessarily a bad positioning for a routine penetration test.

Pennyworth entered the conversation, but brought a little too much 007 to the table. Which naturally led us to Miss Moneypenny: Bond’s ever-observant, quietly clever secretary at MI6.

The ambition is to find a name that doesn’t sound like another intimidating cybersecurity product. Something friendly, slightly cheeky, curious and with a knowing glint in its eye. A little character who happens to be rather good at finding ways in.

## Name candidates

1. Pennyworth
2. Moneypenny
3. Penny
4. Sneaky Pete
5. Peekaboo
6. Nosey Parker
7. Knock Knock
8. Little Rascal
9. Poke
10. Wink
11. Snoop
12. Side Door
13. Tinker
14. Mischief
15. Bobby Dazzler
16. Nudge
17. Crumb
18. Rascal
19. Peep
20. Pipsqueak
21. Whistle
22. Curio

**Working principle:** Serious security work. An unnecessarily serious name is optional.

---

## Name checks (2026-12-19)

Five candidates were checked for domains, package and account names, and conflicts: Penny, Sneaky Pete, Peekaboo, Nosey Parker and Knock Knock.

### Availability

`free` means no registration was found at the time of the check. For .io and .sh this is based on DNS only, not the registry. A free domain can still be reserved or premium-priced. Nothing was registered or reserved.

| Check | Penny | Sneaky Pete | Peekaboo | Nosey Parker | Knock Knock |
| :--- | :--- | :--- | :--- | :--- | :--- |
| .com | taken | taken | taken | taken | taken |
| .dev / .app | taken / taken | **free / free** | taken / taken | **free / free** | taken / taken |
| .ai | taken | taken | taken | **free** | taken |
| .io / .sh (DNS only) | taken / taken | free / free | taken / taken | free / free | taken / free |
| .se | taken | **free** | taken | **free** | taken |
| `<name>scan`.com / .dev | taken / **free** | free / free | free / free | free / free | free / free |
| npm | `penny`, `penny-cli` taken; **`pennyscan`, `penny-test` free** | **free** | taken; `peekaboo-cli` free | **free** | taken (active, 2026) |
| PyPI | taken; **`pennyscan` free** | **free** | taken | **free** | taken |
| GitHub account | taken (organization, 2 repos); **`pennyscan` free** | taken (user, 1 repo) | taken (user, 0 repos) | taken (user, 0 repos) | taken (user, 2 repos) |
| Homebrew | free | free | **taken** | **taken** | **taken** (cask) |

### Conflicts

| Name | Conflict found | Verdict |
| :--- | :--- | :--- |
| **Penny** | A UK trade mark application for an AI product with a similar name ([UK00004320356](https://www.ipo.gov.uk/tm/t-tmj/tm-journals/2026-004/UK00004320356.html), filed January 2026) covers class 9 including *downloadable computer security software*. A large European supermarket chain holds an EU word mark "Penny" (filed 2001, cited in a Benelux opposition decision); its classes were not confirmed. The same chain also holds other EU marks that cover class 9 software. The `penny` package on npm is an old currency helper (2022), a low risk. | Best fit, but the **highest trademark risk** of the five. Fine as a project name; needs a professional search before a public brand. A consistent fallback set is free: **`pennyscan`** on npm, PyPI, GitHub and .dev. The command can still be `penny`. |
| **Sneaky Pete** | A US mark for gun holsters, held by a holster maker of the same name, in a different class. An old anti-keylogging Java tool of the same name in a public archive of security tools. It is also the title of a TV series on a large streaming service (not checked against a source). | The most **available** name. Its meaning is the problem: "sneaky" suggests unauthorized access, the opposite of Penny's rule. |
| **Peekaboo** | A well-known desktop screenshot and automation command-line tool of the same name, with an MCP server for AI agents. Same audience and the same protocol as Penny's planned MCP adapter. | **Avoid.** Confusion inside the exact tooling space Penny targets. |
| **Nosey Parker** | An open-source secrets scanner of the same name, from a security firm (Apache 2.0, since 2022). Secret scanning is Penny's own check `PNY-16`. | **Rule out**, although the domains are free. |
| **Knock Knock** | An open-source desktop malware and persistence scanner of the same name, from a security research group. An active npm package of the same name. | **Rule out.** A known security tool with the same name. |

### Recommendation

- **Keep "Penny" as the working name.** Hold the `pennyscan` set (npm, PyPI, GitHub organization, pennyscan.dev) as the publishable identity, with `penny` as the command.
- **Before any public launch,** get a trademark clearance search in classes 9 and 42 for the EU, UK, US and Sweden. Of the five names checked, the UK application above is the one to watch.
- **If Penny fails clearance,** Sneaky Pete is the most available, but check three more first that keep the friendly tone without suggesting intrusion: Tinker, Curio and Wink.

### Limits of these checks

- The trademark checks are web searches, not a clearance search, and they are not legal advice.
- Domain availability was checked against the registries for .com, .dev, .app, .ai and .se, and by DNS only for .io and .sh.
- Package and account availability was checked against the npm registry, PyPI, GitHub and Homebrew.

## Decision (2026-12-19)

The owner chose **Sneaky Pete**, before any code was written, so no code carries the old working name.

- **Package and command:** `sneaky-pete`. It was free on npm and PyPI on 2026-12-19. The GitHub account names `sneaky-pete` and `sneakypete` are both taken, so the repository is kept under another owner name, as `sneaky-pete`.
- **Identifiers:** catalog entries are `SP-01` to `SP-50`, acceptance bars are `SP-ACC-001` onwards, and file and schema names start with `sneaky-pete`.
- **The meaning:** "sneaky" can suggest unauthorized access. The product answers that in its rules, not its name: it tests only inside a scope a person signed, every request identifies itself, and sneaky mode decides when to test, never where.
- **Still open:** the trademark clearance search before any public launch. The conflicts found for Sneaky Pete are a holster maker's US mark in another class, an old anti-keylogging tool of the same name, and a TV series title (see the conflicts table).

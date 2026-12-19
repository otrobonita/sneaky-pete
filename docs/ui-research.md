# Build calm surfaces over deep agents

> **Edited for an open repository.** Company, product and publication names are replaced with neutral descriptions, and the durable execution engines are named by letter. Source links are removed because nearly all of them name a company, product or publication; links to the specifications of open standards are kept. Names of open standards, protocols, file formats, licences and programming languages are kept, as are the names of individual researchers. The original report, with all its sources, is not part of this repository.

A great "simplistic, not simple" agentic interface comes from one discipline applied three times. **The agent absorbs the complexity. Progressive disclosure layers what stays visible. A small, token-driven design system keeps the surface quiet and consistent.** Each layer maps to concrete 2026 choices. For disclosure, Jakob Nielsen's July 2026 update for agents gives the model: verdict first, a run contract before launch, tiered notifications while the agent works, and a resumption summary when the user comes back. For the stack, the open standards have settled into layers. MCP connects tools, A2A connects agents, AG-UI streams agent events to the frontend, and A2UI or MCP Apps let an agent compose UI from components you have already approved. A durable execution engine sits under all of it so runs can pause for days waiting on a human. For the design language, two leading enterprise brands, a large enterprise technology company and a large Nordic telecom company, use the same recipe: a near-monochrome gray base, one action blue, an 8px rhythm, and motion split into "productive" and "expressive" modes. This report recommends a TypeScript-first stack that you can self-host in the EU: a leading TypeScript AI SDK or an open-source chat UI library, AG-UI where the backend is a Python agent graph, a durable engine (engine A or B on Postgres if you self-host, or one of the managed engines if you accept a managed runtime), and a self-hosted, open-source observability platform on OpenTelemetry GenAI conventions. Appendix A is a complete design specification in the open DESIGN.md format. It uses only openly licensed fonts and an original palette whose contrast has been checked, and it includes agent-specific components. Appendix B lists every value that is unverified or where sources conflict.

## Simplicity is complexity moved into the system, not removed from it

The intellectual foundation is Tesler's Law, also called the Law of Conservation of Complexity. **Every application has irreducible complexity. It can only be handled in development or in interaction, never deleted.** Tesler put the economics bluntly: if a million users each waste a minute a day on complexity an engineer could have removed in a week, you are penalizing the user to make the engineer's job easier. Don Norman makes the same point from the other side. Simple use at the surface "invariably" adds complexity to the mechanism underneath, and doing difficult things in the simplest way requires many options. Tognazzini adds a warning: once an application is simplified, users start attempting more complex tasks.

That gives "simplistic, not simple" a precise meaning. **A calm surface with few first-level elements and honest labels sits on top of a system that is fully inspectable: plans, sources, logs, settings.** Agents are the ultimate Tesler move. They take over whole workflows. But they move the complexity into *trust and oversight*, and that is why disclosure layers, audit logs and undo are structural requirements, not decoration. A leading software company's agent UX principles describe agents as "(mostly) invisible", moving between foreground and background while their actions stay visible and controllable through dashboards or logs. A large IT consultancy frames good agentic experience as reducing cognitive uncertainty rather than clicks.

The published canon on human-AI interaction is now remarkably consistent. It includes a leading software company's 18 guidelines for human-AI interaction, validated with 49 practitioners against 20 AI products, and a leading search company's six-chapter guidebook on people and AI. It also includes the AI guidance in a leading enterprise technology company's design system, a leading consumer-device company's generative AI interface guidelines, updated June 2026, and a leading issue tracker's agent interaction guidelines. Read side by side, they converge on **five non-negotiables**:

1. Disclose AI.
2. Calibrate trust. One guidebook says plainly that "the user shouldn't trust the system completely".
3. Keep the human in control. The consumer-device guidelines advise getting permission before irreversible tasks and avoiding automated destructive actions.
4. Keep status visible. The issue tracker's guidelines require agents to expose their thinking, waiting, executing and finished states.
5. Fail gracefully.

The issue tracker's guidelines add a sixth that matters for a consultancy selling into regulated firms: **"an agent cannot be held accountable"**, so humans remain responsible. Appendix A encodes all of these as Do's and Don'ts.

## Progressive disclosure works on two axes: two levels of depth, five phases of time

Nielsen's classic definition holds that progressive disclosure defers advanced or rarely used features to a secondary screen. That improves learnability, efficiency and error rate, and because anything on the first screen signals importance, the first screen must be curated. His **9 July 2026 update, "From Training Wheels to Week-Long AI Agents"**, sharpens the idea for agents in three ways.

First, it separates two ideas. *Progressive* disclosure means **levels for findability**: a workbench with daily tools on top and specialty tools in a labelled drawer. *Staged* disclosure means **a fixed sequence**, like a wizard. In his words, "phases are chronology; levels are findability". The distinction becomes crucial because a long-running agent passes through launch, progress, interruption, partial result, handoff and resumption.

Second, it rejects adaptive menus. Interfaces that rearrange themselves break spatial memory. Progressive disclosure keeps every control in a fixed place and varies only how much is expanded.

Third, it supplies tests and failure modes. The **Workbench test** asks whether a first-time user can complete the top task using only what is visible on first load. The **Briefing test** asks whether a returning user can absorb status, spend and pending decisions in about 30 seconds. Nielsen also lists six ways to accumulate "disclosure debt": the wrong split, too many levels, mystery-meat labels like "More…", hidden warnings, accumulated extra clicks, and deception dressed as disclosure, such as drip pricing. His rules are to split by frequency of use, keep **two levels**, keep decision-critical information (price, risks, privacy) on level one, and prune every release. His estimate that about 80% of tasks should finish without opening anything is explicitly a rule of thumb, not a measured figure.

Put together, this gives a single model with **depth on one axis and lifecycle on the other**. Staged disclosure governs the run's chronology. Progressive disclosure governs how deep the user can go within each phase.

| Lifecycle phase (staged) | Level 1: always visible | Level 2: one labelled click away | Separate audit destination |
|---|---|---|---|
| Launch | Run contract: goal, time window, cost cap, what the agent won't do | Plan steps, tools it may use, autonomy setting | n/a |
| Running | Status line ("Action + item + limits"), pending decision count | Plan with progress, labelled partial results, "stop and keep" | Full activity log, tool calls |
| Interrupted | Approval gate with the consequence stated | Rationale, sources, diff of what will change | Trace |
| Result | Verdict in one short paragraph, labelled as preliminary if it is | Reasoning, citations, alternatives | Session log, cost breakdown |
| Return | Resumption summary: what was asked, decided, spent, needed | Per-stakeholder detail | Full history |

The table synthesizes Nielsen's agent guidance on verdicts, run contracts, tiered notifications, "conceptual breadcrumbs" and resumption summaries. It also draws on production precedents.

In a leading code-hosting platform's coding agent, **the pull request is level one**, and a "view session" control opens the agent's internal monologue and tool calls. The enterprise design system's AI label opens a summarized explanation in a popover before the user digs deeper. A public catalogue of AI design patterns has a "stream of thought" pattern that exposes reasoning and tool use for auditing.

One design decision follows directly. Nielsen caps nesting at two levels, so **the raw trace should be its own destination, the activity log, rather than a third nested accordion**. One caveat: no empirical study was found that measures how collapsed versus expanded reasoning traces affect trust or accuracy. This layering rests on design consensus, not experimental evidence.

Status copy is where disclosure is won or lost at the moment of waiting. A spinner fails for agent-scale latency. A 2026 series on AI transparency in a web design magazine recommends a three-part structure, **Action word + Specific item + Limits**. The consumer-device company's guidelines give an example: "Summarizing key themes from your notes" instead of "Processing…".

## Five agent components carry most of the trust load

Across the guidelines and shipping products, a stable set of components has emerged. Victor Yocco's six patterns are Intent Preview, Autonomy Dial, Explainable Rationale, Confidence Signal, Action Audit & Undo, and Escalation Pathway. They come with governance thresholds worth wiring into telemetry:

| Signal | Threshold | Action |
|---|---|---|
| Intent-preview acceptance | above 85% | healthy |
| Override frequency | above 10% | review the model |
| Reversion rate | above 5% | disable automation for that task type |
| Escalation | 5–15% of tasks | healthy |

These are **the author's recommendations, not industry benchmarks**. They are still useful because they turn the Autonomy Dial into a feedback loop instead of a static setting. The public pattern catalogue lists 13 "governor" patterns, including Action plan, Controls (pause mid-stream), Cost estimates, Draft mode and Verification.

Shipping products converge on one shape: **delegate → acknowledge → plan → run with typed status → reviewable artifact → logs one click away → undo**.

- **A leading issue tracker** requires an agent to acknowledge within 10 seconds. It types every activity (thought, action, elicitation, response, error) and marks sessions stale after 30 minutes without activity. Issues are *delegated* to agents but remain *assigned* to humans.
- **Two leading coding assistants**, one on the command line and one in an editor, have plan modes that ask clarifying questions and produce a structured plan before writing code.
- **A third coding agent** keeps checkpoints for the 100 most recent edits, with a rewind command.
- **A leading AI lab's browsing agent** added confirmations, a supervised "watch mode" and a takeover mode for sensitive inputs. One variant of its help page now says the product is "no longer available", so treat it as a historical pattern, not a current product.

The enterprise design system's AI label is the cleanest enterprise precedent for disclosing provenance. It is a stable component, renamed from an earlier name and last updated November 2026. It is a tab-stop button that opens an explainability popover. When the user edits AI content, the component reverts to its default styling and offers "revert to AI". The same system also insists that **AI styling must never be decorative**.

Appendix A specifies five agent components with their own tokens:

- **AI label** (provenance and the entry to explainability)
- **Run contract** (the launch-phase agreement)
- **Plan preview** (Intent Preview, with the choices "Proceed", "Edit" and "I'll do it")
- **Approval gate** (irreversible actions, with the consequence stated in the button)
- **Activity log** (the audit destination, with per-entry undo and a stated window before changes become permanent)

A sixth composite, the **resumption summary**, implements Nielsen's Briefing test.

Generative UI should stay inside these boundaries. An open-source agent-UI framework's taxonomy runs from *controlled* (the agent picks pre-built components) through *declarative* (A2UI-style JSON) to *open-ended* (MCP Apps iframes). For a calm enterprise surface, controlled or declarative generative UI is the right default. A2UI 1.0's stated principle is "Agents use your design system and nothing else", and sensitive values stay bound on the server. That is exactly what lets a DESIGN.md actually govern what the agent renders.

## A layered, swappable stack: protocols, frameworks, durable schedulers, observability

### Four protocols, one per boundary

The protocol landscape has resolved into layers. **AG-UI** is an MIT-licensed, event-based protocol between agents and user-facing apps. Its docs frame it as covering agent↔user, while MCP covers agent↔tools and A2A covers agent↔agent ([AG-UI docs](https://docs.ag-ui.com/introduction.md)). A secondary source reports about 16 event types, including human-approval interrupts and state deltas, and integrations from the agent frameworks of three leading software and cloud companies. No formal 1.0 version of AG-UI was confirmed.

**MCP Apps** went live on 26 January 2026 as the first official MCP extension. Tools return `ui://` HTML resources that render in a sandboxed iframe, with external domains declared in CSP metadata ([MCP blog](https://blog.modelcontextprotocol.io/posts/2026-01-26-mcp-apps/)). It is the route for any UI that must render inside the leading AI chat assistants.

**The MCP core spec 2026-07-28 is a breaking release.** It makes the protocol stateless and moves Tasks to an extension. It deprecates Sampling, Roots, Logging and the old HTTP+SSE transport in favour of Streamable HTTP, and it documents OpenTelemetry `traceparent` propagation ([MCP changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog)).

**A2A v1.0** shipped in March 2026 with signed agent cards and joined a neutral open-source foundation for agent standards in August. **A2UI 1.0** adds bidirectional function calls and built-in accessibility, and the agent never ships executable code. The protocol's repository README still calls v0.9.1 the production release, so expect the ecosystem to lag the announcement.

### Frontend runtimes and agent frameworks

On the frontend, **a leading TypeScript AI SDK (version 6)** adds an agent interface and tool-execution approval. Messages carry an approval-requested part that the app answers with an approval response, which is a ready-made approval gate. Release dates for version 6 conflict across sources.

**An open-source chat UI library** has adapters for that SDK, a leading agent-graph framework, AG-UI, A2A and a leading cloud company's agent kit, and a spec-driven generative UI primitive that takes a JSON spec plus a component allowlist. It runs at about 490k weekly downloads. The allowlist approach is the most direct way to make DESIGN.md components the only thing an agent can render.

**Avoid one leading AI lab's hosted path.** Its agent builder and evaluation tools disappear on 30 November 2026, and its earlier assistants API was sunset on 26 August 2026. This is a live lesson in the cost of vendor-hosted orchestration.

For frameworks, the choice follows language and how much durable human-in-the-loop work the product needs:

- **A leading Python agent-graph framework (1.x)** has the best interrupt model: it pauses indefinitely through the persistence layer and resumes with a resume command.
- **A TypeScript-native framework (1.0, Apache-2.0)** is the alternative for TypeScript projects.
- **A leading software company's agent framework (1.0, MIT, .NET and Python)** replaced its two earlier agent libraries. Both are now maintenance-only, so avoid them for new work.
- **A leading AI lab's agent SDK** wraps its coding agent's loop, with tools, sessions, subagents, permissions and hooks. It is a harness for agents that need a filesystem and a shell, not an orchestration graph.

### Durable schedulers decide whether a run survives a weekend

Agents stress runtimes in four ways: **many model calls, long idle waits, human approvals and large payloads**. Plain job queues do not remember where a run got to. Durable engines do. No engine makes external side effects happen exactly once, so idempotency keys remain your responsibility.

The engines are named by letter below.

| Engine | Licence (server) | Languages | Agent-relevant traits | Modelled cost* |
|---|---|---|---|---|
| A | MIT | Py, TS, Go, Ruby | Postgres-based; self-hostable | ~$33/mo |
| B | MIT (library) | Py, TS, Go, Java, Rust | Runs inside your app, checkpoints to Postgres | Pro $99/mo per 1M checkpoints |
| C | MIT | 8 SDKs | Signals for HITL; 51,200-event history cap means "continue-as-new" | ~$144/mo |
| D | SSPL (Apache 2.0 after 3 yrs) | TS, Py, Go, Kotlin | Wraps model calls as steps; 2 h step cap | ~$159/mo (conflicting) |
| E | Apache 2.0 | TS | Chat agent primitive with approvals; the self-hosted version lacks checkpoints | ~$458/mo incl. compute |
| F | BSL 1.1 | multiple | Per-key virtual objects (one agent per user) | ~$75/mo |
| G (managed edge platform) | Managed | TS | One durable object per agent with SQL, WebSockets and cron; waits for events up to 7 days | Idle waits cost no CPU |
| H (managed frontend cloud) | Managed | TS (Py beta) | Agent primitive, auto-reconnecting chat transport, built-in tool approval | $0.02 per 1k events |

\*One comparison's modelled workload is 100k runs/month, 20 steps each, one approval, list prices, December 2026. Licences and other details come from a second comparison and the platforms' own documentation. **Token costs will usually exceed all of these.** Engine D's price is disputed between sources, and engine H's general availability is unconfirmed.

Two points matter most for a one-person consultancy. First, **licence determines whether you can resell hosting.** D's SSPL and F's BSL restrict offering them as a service. A, B and C (MIT) and E (Apache 2.0) do not. Second, **for EU data residency and self-hosting, engine A or B on an EU-hosted Postgres is the strongest fit.** You can run them yourself, the licence is permissive, and the only state store is one you already operate. The managed options trade residency control for fewer moving parts. This report does not establish where platforms G and H store workflow state, so verify that before promising residency to clients.

Cron-only needs do not justify a separate scheduler. The built-in cron of the managed platforms and the schedules of several engines all cover them. Platform G's own guidance is to use its agents alone for tasks under 30 seconds and to add its workflows for human-in-the-loop work and guaranteed delivery.

### Transport: stream with SSE, approve over POST, resume from a server log

For transport, every major provider streams tokens over SSE. SSE falls short on mid-stream approval and cross-stream ordering, though. The key insight, from a realtime messaging vendor, is that **"a WebSocket reconnect restores the connection, not the output generated while it was down"**. Resumability is a server-side event-log problem, not a protocol problem.

The pragmatic pattern has three parts:

- SSE for tokens.
- Ordinary POST endpoints for approve and cancel.
- A durable run ID plus an event log the client can rejoin. Durable engines and an open-source library's resumable streams provide that log.

Reserve WebSockets for presence, voice or heavy steering. Web Push for "your agent needs you" notifications was not researched and needs separate verification.

### Observability: open conventions, self-hosted backend

For observability, instrument with **OpenTelemetry GenAI conventions**, which define spans such as `invoke_agent` and `execute_tool`. Pin a version: every `gen_ai.*` item is still "Development" status, and the conventions moved to a separate repository in June 2026 ([OpenTelemetry GenAI agent spans](https://opentelemetry.io/docs/specs/semconv/gen-ai/gen-ai-agent-spans/)).

**A self-hosted, open-source LLM observability platform is the sovereignty-friendly default.** The leading one is MIT across tracing, evals and prompt management, and a database company acquired it in January 2026 with a commitment to keep it open source. A leading agent framework's hosted tracing product offers self-hosting only on its enterprise plan, and another popular tracing tool is source-available rather than open source. Most of these comparisons are written by competing vendors.

The same traces feed the UI. The activity log component should render from the trace store rather than from a parallel logging system, so what users audit is what operators debug.

### Model APIs

The three big model APIs have converged on agent-oriented, stateful designs:

- **One provider** offers batch processing at 50% off, computer use, programmatic tool calling and OpenTelemetry spans.
- **Another** offers a responses API with server-side conversations.
- **The third** offers an interactions API, with background runs that clients can poll or reconnect to.

Provider-side background runs can replace a durable engine for simple long tasks. They are single-vendor, though, and do not cover multi-day human approvals.

**Recommended solo stack (TypeScript-first, EU-friendly):**

- A server-rendered TypeScript web app.
- The leading TypeScript AI SDK (version 6), or the open-source chat UI library with an allowlisted component catalog.
- AG-UI as the wire format if a Python agent-graph backend is involved.
- Engine A or B on an EU-hosted Postgres for durable runs and cron. Use platform G if you choose a managed edge runtime.
- MCP 2026-07-28 for tools, with MCP Apps only where the UI must appear inside third-party chat hosts.
- A self-hosted, open-source observability platform fed by OTel GenAI spans.
- Design tokens in DTCG 2025.10 JSON, transformed by a token build tool, with DESIGN.md as the agent-facing contract.

## Big-tech design languages converge on gray, one blue, an 8px rhythm and two motion modes

Two reference design languages rest on the same skeleton: the design system of a leading enterprise technology company (here *the enterprise system*) and the 2018 brand identity of a large Nordic telecom company (here *the telecom identity*). The enterprise system defines four themes, White #ffffff, Gray 10 #f4f4f4, Gray 90 #262626 and Gray 100 #161616. Its tokens are role-based (`$background`, `$text-secondary`), and the blue family is the primary action colour. The telecom identity publishes neutrals from #000000 through #F2F2F2 and a web blue #1174E6, adjusted from the print blue "for enhanced accessibility".

The telecom identity's colour rules translate directly into product discipline:

- Use blue to guide users to key actions and avoid "blue washing".
- No coloured typography: blue means link, not emphasis.
- No gradients from the brand palette.
- Sentence case only.

Two caveats apply. The telecom company's own trade-show kit uses an electric-blue-to-violet gradient, which is probably an exception for event visuals. Sources also conflict on its teal: #23969A versus #5cc5ba. The enterprise system's familiar primary blue, #0f62fe, **is from training data only**. It did not appear on the fetched colour page.

### Typography

Typography is where licensing decides the design. **The enterprise company's corporate type family is fully open under SIL OFL 1.1**, covering sans, serif, mono and many scripts. **The telecom company's corporate typeface is proprietary and downloadable by employees only.** A large enterprise software company's corporate typeface is described both as proprietary and as shipped under Apache 2.0 on different versions of the same page.

The enterprise system recommends only three weights, Light 300, Regular 400 and SemiBold 600, and limits italics to emphasis. It builds its type scale from a 12px base. It also splits styles into a *productive* set, compact with fixed headings for product UI, and an *expressive* set, larger with responsive headings for editorial pages.

The corporate family is that company's signature, so using its sans-serif for UI text would read as a clone. The research therefore paired **a widely used, neutral sans-serif for UI text** (tall x-height, tabular figures; its SIL OFL licence is widely known but was not verified in this research) with **the monospace member of the open corporate family for code, IDs and numeric logs**. A monospaced face is far less brand-identifying, and its licence is verified. Appendix A leaves both font names as placeholders.

### Spacing and grid

Spacing and grid are effectively standardized. The enterprise system uses 13 spacing steps from 2 to 160px, built on multiples of 2, 4 and 8. Its grid has 4, 8 and 16 columns at the small, medium and large breakpoints, 16px padding and an optional 32px gutter. Appendix A keeps the logic but names tokens by step and uses its own breakpoint widths.

### Motion

The enterprise system gives the clearest enterprise motion model. **Productive motion** is subtle and task-focused. **Expressive motion** is reserved for "occasional, important moments". Durations run in six steps from 70 to 700ms, with paired standard, entrance and exit curves. A leading software company's design system uses eight durations from 50 to 500ms. Its accessibility guidance requires a no-motion setting, keeps motion to the focused element, and asks for live regions to carry any information that animation would otherwise convey. A leading search company's design system has added spring physics.

### Photography

The enterprise company's photography system has three styles:

- **Reportage**: documentary, "working world".
- **Portraiture**: equal craft regardless of status.
- **Still life**: for products and abstract concepts.

The telecom identity uses blue as "a guiding principle for hero photography". No policy on AI-generated imagery was found for either reference, so the AI-imagery rules in Appendix A are this report's own recommendation.

### Format: DTCG tokens and DESIGN.md

The **W3C DTCG specification reached its first stable version, 2025.10, on 28 October 2025**. It is a Community Group report, not a W3C Standard, but it is described as stable for production ([W3C announcement](https://w3.org/community/design-tokens/2025/10/28/design-tokens-specification-reaches-first-stable-version/); [Format Module](https://www.w3.org/community/reports/design-tokens/CG-FINAL-format-20251028/)).

The open **DESIGN.md** format, published by a leading tech company (Apache 2.0, still "alpha"), pairs DTCG-inspired YAML tokens with prose in a fixed section order:

1. Overview
2. Colors
3. Typography
4. Layout
5. Elevation & Depth
6. Shapes
7. Motion & Micro-interaction
8. Voice & Content Strategy
9. Components
10. Do's and Don'ts

A secondary source reports that the format's command-line tool checks structure and WCAG AA contrast, and exports a utility-CSS configuration or DTCG tokens. DESIGN.md guides generation rather than constraining it. Pairing it with an A2UI or allowlist component catalog turns guidance into enforcement.

## Conclusion

The central shift is that in agentic products **disclosure design and runtime architecture are the same decision seen from two sides**. A run contract needs a cost cap the engine can enforce. An approval gate needs a durable pause that survives a laptop closing. An activity log needs traces in an open format. A resumption summary needs a server-side event log to summarize. Teams that pick the UI kit first and the runtime later tend to end up with spinners and lost runs. Teams that start from the five lifecycle phases get the calm surface almost for free, because each visible element is backed by a real system guarantee.

The second implication is that the design system has become an *agent interface*. With A2UI's "your design system and nothing else" principle, component allowlists in open-source chat UI libraries, DTCG 2025.10 tokens and DESIGN.md, the component catalog is now the security and brand boundary for generated UI, not just a style guide. For a consultancy, that makes a well-specified DESIGN.md plus a small, audited component set (including the five agent components) a deliverable worth selling in its own right. It is also the most defensible way to look as polished as a leading enterprise brand without borrowing a single proprietary asset.

---

## Appendix A: DESIGN.md

The file below follows the open DESIGN.md structure: YAML front matter with tokens, then the ten canonical sections in order. Imagery and the progressive-disclosure model are subsections inside canonical sections, because whether custom top-level sections are allowed is confirmed only by a secondary source. All colour pairs marked with a ratio were computed for this report with the WCAG 2.x relative-luminance formula. Run the format's lint tool before adoption, because the lint rules on `light`/`dark` subgroup naming and on component properties outside the core set have not been tested against this file. The two font families are placeholders: put the chosen openly licensed faces first in each stack.

````markdown
---
version: alpha
name: Calm Console
description: >
  Enterprise-grade, agent-ready design language. Near-monochrome neutrals,
  one action blue, a reserved AI accent, 4/8px rhythm, productive-first motion.
  Original palette; openly licensed fonts only.
omitted: []

colors:
  primary: "#1A5FD0"            # action blue — 5.85:1 on #FFFFFF
  light:
    background: "#FFFFFF"
    layer-01: "#F5F6F8"
    layer-02: "#EEF0F4"
    border-subtle: "#E1E4EA"    # decorative dividers only (non-text, non-boundary)
    border-strong: "#6B7280"    # input/control boundaries — 4.83:1 on bg, 4.47:1 on layer-01
    text-primary: "#16181D"     # 17.76:1 on bg
    text-secondary: "#5E6573"   # 5.86:1 on bg, 5.42:1 on layer-01, 5.13:1 on layer-02
    text-on-color: "#FFFFFF"
    interactive: "#1A5FD0"      # 5.85:1 on bg, 5.41:1 on layer-01
    interactive-hover: "#14489E" # 8.57:1 on bg
    focus: "#1A5FD0"
    link: "#1A5FD0"
    ai-accent: "#6B4FD8"        # AI provenance only — 5.62:1 on bg
    ai-accent-strong: "#5B3FC4" # 7.11:1 on bg
    ai-tint: "#F3F0FD"          # AI surface wash, never behind body text below 16px
    error: "#C0262D"            # 5.90:1
    warning: "#A35200"          # 5.58:1
    success: "#177245"          # 5.95:1
    info: "#1A5FD0"
  dark:
    background: "#16181D"
    layer-01: "#1F2229"
    layer-02: "#282C35"
    border-subtle: "#30343E"
    border-strong: "#6B7280"    # 3.67:1 on bg, 3.29:1 on layer-01
    text-primary: "#E9ECF1"     # 15.00:1 on bg, 13.44:1 on layer-01
    text-secondary: "#A8AEB9"   # 7.97:1 on bg, 7.14:1 on layer-01
    text-on-color: "#16181D"
    interactive: "#7AA7FF"      # 7.44:1 on bg, 6.67:1 on layer-01; dark text on it 7.44:1
    interactive-hover: "#9CBDFF"
    focus: "#7AA7FF"
    link: "#7AA7FF"
    ai-accent: "#B9A6FF"        # 8.42:1 on bg
    ai-tint: "#231F33"
    error: "#FF8A8F"            # 7.85:1
    warning: "#F2B45A"          # 9.68:1
    success: "#5FD39A"          # 9.53:1
    info: "#7AA7FF"
  dataviz:                      # categorical, use in order; validate per chart
    cat-01: "#1A5FD0"
    cat-02: "#0F8A8A"
    cat-03: "#6B4FD8"
    cat-04: "#C2571A"
    cat-05: "#3D7A2A"
    cat-06: "#B0306A"

typography:
  font-sans: { fontFamily: "system-ui, sans-serif" }    # put the chosen openly licensed UI face first
  font-mono: { fontFamily: "ui-monospace, monospace" }  # put the chosen openly licensed monospace first
  # Productive set (product UI) — fixed sizes
  label-sm:   { fontFamily: "{typography.font-sans.fontFamily}", fontSize: 12px, fontWeight: 400, lineHeight: 16px, letterSpacing: 0.16px }
  label-md:   { fontFamily: "{typography.font-sans.fontFamily}", fontSize: 14px, fontWeight: 600, lineHeight: 20px, letterSpacing: 0.1px }
  body-sm:    { fontFamily: "{typography.font-sans.fontFamily}", fontSize: 14px, fontWeight: 400, lineHeight: 20px }
  body-md:    { fontFamily: "{typography.font-sans.fontFamily}", fontSize: 16px, fontWeight: 400, lineHeight: 24px }
  heading-sm: { fontFamily: "{typography.font-sans.fontFamily}", fontSize: 16px, fontWeight: 600, lineHeight: 24px }
  heading-md: { fontFamily: "{typography.font-sans.fontFamily}", fontSize: 20px, fontWeight: 600, lineHeight: 28px }
  heading-lg: { fontFamily: "{typography.font-sans.fontFamily}", fontSize: 24px, fontWeight: 400, lineHeight: 32px }
  # Expressive set (landing, reports, onboarding) — scale down one step below 672px
  display-sm: { fontFamily: "{typography.font-sans.fontFamily}", fontSize: 32px, fontWeight: 300, lineHeight: 40px, letterSpacing: -0.2px }
  display-md: { fontFamily: "{typography.font-sans.fontFamily}", fontSize: 40px, fontWeight: 300, lineHeight: 48px, letterSpacing: -0.4px }
  display-lg: { fontFamily: "{typography.font-sans.fontFamily}", fontSize: 54px, fontWeight: 300, lineHeight: 62px, letterSpacing: -0.6px }
  # Data & code
  code-sm:    { fontFamily: "{typography.font-mono.fontFamily}", fontSize: 12px, fontWeight: 400, lineHeight: 16px }
  code-md:    { fontFamily: "{typography.font-mono.fontFamily}", fontSize: 14px, fontWeight: 400, lineHeight: 20px }
  numeric:    { fontFamily: "{typography.font-sans.fontFamily}", fontSize: 14px, fontWeight: 400, lineHeight: 20px, fontFeature: "'tnum' 1, 'zero' 1" }

rounded:
  none: 0px
  sm: 2px
  md: 4px
  lg: 8px
  pill: 999px

spacing:
  step-01: 2px
  step-02: 4px
  step-03: 8px
  step-04: 12px
  step-05: 16px
  step-06: 24px
  step-07: 32px
  step-08: 40px
  step-09: 48px
  step-10: 64px
  step-11: 80px
  step-12: 96px

motion:
  micro:          { duration: 80ms,  delay: 0ms, timingFunction: "cubic-bezier(0.2, 0, 0.2, 1)" }   # hover, press, toggle
  fade:           { duration: 120ms, delay: 0ms, timingFunction: "cubic-bezier(0.2, 0, 0.2, 1)" }
  state-change:   { duration: 160ms, delay: 0ms, timingFunction: "cubic-bezier(0.2, 0, 0.2, 1)" }   # disclosure expand, tab switch
  enter:          { duration: 240ms, delay: 0ms, timingFunction: "cubic-bezier(0, 0, 0.2, 1)" }     # toasts, popovers, new log rows
  exit:           { duration: 160ms, delay: 0ms, timingFunction: "cubic-bezier(0.4, 0, 1, 1)" }
  expressive:     { duration: 400ms, delay: 0ms, timingFunction: "cubic-bezier(0.3, 0.1, 0.2, 1)" } # run complete, first-load hero
  scrim:          { duration: 600ms, delay: 0ms, timingFunction: "cubic-bezier(0.2, 0, 0.2, 1)" }   # background dimming
  stagger:        { duration: 0ms,   delay: 30ms, timingFunction: "linear" }                       # per-item list delay, max 6 items

components:
  button-primary:
    backgroundColor: "{colors.light.interactive}"
    textColor: "{colors.light.text-on-color}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
    typography: "{typography.label-md}"
  button-secondary:
    backgroundColor: "{colors.light.background}"
    textColor: "{colors.light.interactive}"
    borderColor: "{colors.light.border-strong}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
    typography: "{typography.label-md}"
  button-danger:
    backgroundColor: "{colors.light.error}"
    textColor: "{colors.light.text-on-color}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
  input:
    backgroundColor: "{colors.light.layer-01}"
    textColor: "{colors.light.text-primary}"
    borderColor: "{colors.light.border-strong}"
    rounded: "{rounded.sm}"
    padding: "10px 12px"
    typography: "{typography.body-sm}"
  card:
    backgroundColor: "{colors.light.background}"
    borderColor: "{colors.light.border-subtle}"
    rounded: "{rounded.lg}"
    padding: "{spacing.step-06}"
  ai-label:
    backgroundColor: "{colors.light.background}"
    textColor: "{colors.light.ai-accent-strong}"
    borderColor: "{colors.light.ai-accent}"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
    typography: "{typography.label-sm}"
  ai-explain-popover:
    backgroundColor: "{colors.light.background}"
    textColor: "{colors.light.text-primary}"
    borderColor: "{colors.light.ai-accent}"
    rounded: "{rounded.lg}"
    padding: "{spacing.step-06}"
  status-line:
    textColor: "{colors.light.text-secondary}"
    typography: "{typography.body-sm}"
  run-contract:
    backgroundColor: "{colors.light.layer-01}"
    textColor: "{colors.light.text-primary}"
    borderColor: "{colors.light.border-subtle}"
    rounded: "{rounded.lg}"
    padding: "{spacing.step-06}"
  plan-preview:
    backgroundColor: "{colors.light.background}"
    textColor: "{colors.light.text-primary}"
    borderColor: "{colors.light.ai-accent}"
    rounded: "{rounded.lg}"
    padding: "{spacing.step-05}"
  approval-gate:
    backgroundColor: "{colors.light.background}"
    textColor: "{colors.light.text-primary}"
    borderColor: "{colors.light.warning}"
    rounded: "{rounded.lg}"
    padding: "{spacing.step-06}"
  activity-log-entry:
    backgroundColor: "{colors.light.background}"
    textColor: "{colors.light.text-primary}"
    borderColor: "{colors.light.border-subtle}"
    padding: "8px 16px"
    typography: "{typography.body-sm}"
  resumption-summary:
    backgroundColor: "{colors.light.layer-01}"
    textColor: "{colors.light.text-primary}"
    rounded: "{rounded.lg}"
    padding: "{spacing.step-06}"
---

## Overview

Calm Console is a design language for products where software agents do real work on people's behalf. Its stance is **simplistic, not simple**: a quiet first screen backed by a system that is fully inspectable. The agent absorbs complexity. The interface lets people direct it, check on it, approve its consequential actions and undo its mistakes. The mood is Nordic-industrial: precise, unhurried, mostly gray, with one confident blue for action and a reserved violet that means only "AI made this".

Four rules shape every screen:

1. **One primary action per view.** Blue marks where to act. Never use blue for emphasis or decoration.
2. **Two levels, fixed places.** Every control has a stable location. Disclosure varies how much is expanded, never where things are.
3. **Decision-critical information is never hidden.** Cost, risk, irreversibility and data sharing always stay on level 1.
4. **Status is always visible, in words.** No silent spinners.

### Imagery and photography

Three photographic modes, all real and all specific:

- **Work in context** (documentary). Real people doing real tasks in real environments: engineers at a rig, a planner at a depot, an analyst at a screen. Shoot in available light, avoid eye contact with the camera, and leave negative space for type. No staged handshakes, no "people pointing at screens", no holographic UI overlays.
- **Portraits.** Same lens, light and crop for everyone, regardless of seniority. Use a neutral gray or out-of-focus workplace background, with shoulders and head at roughly a 3:4 crop.
- **Object and abstract still life.** Hardware, materials and data made physical, on clean neutral surfaces with a single directional light. Use this mode to represent concepts such as "pipeline" and "audit trail" rather than illustrating robots or brains.

Colour treatment: grade images slightly cool. An optional subtle lift toward the primary blue in shadows is allowed for hero images only. Never tint images violet, because violet is reserved for AI provenance in the UI.

Aspect ratios: 16:9 for heroes, 3:2 for in-content images, 1:1 for avatars and tiles, and 4:3 for cards.

AI-generated imagery rules:

- AI-generated imagery is allowed for abstract or illustrative backgrounds only.
- It must never depict identifiable people, real customers, real products, real places, or evidence of events.
- When an AI-generated image appears in a product or report, caption it "AI-generated image" and store provenance metadata (C2PA where tooling allows).
- Do not "photograph" the AI itself. Avoid humanoid robots, glowing brains and anthropomorphic assistants.

Iconography: 16px and 20px outline icons on a 2px pixel-aligned stroke, with square terminals. Every icon in an interactive control needs a text label or an accessible name.

## Colors

The palette is near-monochrome. Neutrals carry about 90% of every screen.

- **Action blue (`primary`, #1A5FD0)** marks primary actions, links and focus. It passes 4.5:1 on all light surfaces.
- **AI violet (`ai-accent`)** marks AI provenance and agent surfaces: the AI label, plan preview border, AI explainability popover and AI-tint wash. It is functional, never decorative, and never used for brand moments.
- **Status colours** (error, warning, success) appear only with an icon and a text label. Colour is never the only signal.
- **Body text is never coloured.** Coloured text means link.
- **No gradients built from palette colours on product surfaces.** The single exception is a 1px top border on the AI explainability popover, fading from `ai-accent` to `primary`. It is permitted because it marks AI provenance, as the enterprise reference system's own AI treatment does.
- **Themes**: `light` (default) and `dark`. Dark mode raises surfaces by lightness (`layer-01`, `layer-02`), not by shadow.
- **Contrast floor**: 4.5:1 for text below 24px regular or 18.66px bold, 3:1 for large text, control boundaries and focus indicators. `border-subtle` is for decorative dividers only and must never be the sole boundary of an interactive control.
- **Data viz**: use the categorical set in order, add direct labels where possible, and verify each pair against its own background. Use tints and shades of a single hue for sequential scales.

## Typography

- **An openly licensed, neutral sans-serif** (SIL OFL 1.1, tall x-height, tabular figures) is the UI and editorial face. **An openly licensed monospace** (SIL OFL 1.1) is used for code, IDs, timestamps, token counts and log payloads. The UI face must not be a company's signature typeface. Self-host both as WOFF2 subsets; do not load them from third-party CDNs (EU privacy).
- Use three weights only: 300 for the expressive display set, 400 for everything else, and 600 for headings and labels. No bold body text and no all-caps. Italic is for emphasis and titles of works only.
- Use sentence case everywhere: headings, buttons and menu items.
- **Productive set** (label, body, heading) is the default inside the product, at fixed sizes.
- **Expressive set** (display) is for landing pages, reports and onboarding. Drop one step below 672px viewport width.
- Turn on tabular figures and the slashed zero (`numeric`) for every column of numbers, cost, duration or token count.
- Measure: 60–80 characters for body text. Line-height is 1.5× for wrapped body text.

## Layout

- **Base unit 4px, rhythm 8px.** Use spacing tokens by step name only.
- Grid and breakpoints:

| Breakpoint | Min width | Columns | Margin | Gutter |
|---|---|---|---|---|
| sm | 360px | 4 | 16px | 16px |
| md | 768px | 8 | 24px | 24px |
| lg | 1080px | 16 | 24px | 32px |
| xl | 1440px | 16 | 32px | 32px |
| max | 1680px | 16 | auto (centred) | 32px |

- **Agent workspace layout** (lg and up): a left rail for navigation and the agent inbox (3 columns), a main canvas for the task or artifact (9 columns), and a right panel for run status, plan and approvals (4 columns). The right panel collapses to a status bar under lg. The main canvas never reflows while an agent streams. New content appends below or arrives in the right panel.
- Density: comfortable (default, 48px rows) and compact (32px rows) for tables and logs. The user switches density, never the agent.

## Elevation & Depth

Flat by default. Separate with layers and borders rather than shadows.

- Level 0 is the page (`background`). Level 1 is cards and panels (`layer-01` or a 1px `border-subtle`). Level 2 is popovers and menus, with a shadow of 0 2px 6px rgba(22,24,29,0.12). Level 3 is modals, with 0 8px 24px rgba(22,24,29,0.18) plus a scrim of `text-primary` at 50%.
- In dark mode, replace shadows with a lighter layer and a 1px `border-subtle` outline.
- Agents never raise elevation on their own. A finished run surfaces as a toast or inbox item, not a modal, unless it needs a decision.

## Shapes

- 4px (`rounded.md`) for controls, 2px for inputs and tags, 8px for cards, panels and agent components, and pill only for the AI label, status chips and avatars.
- Use square, pixel-aligned geometry. Keep borders at 1px, with focus rings at 2px plus a 2px offset.

## Motion & Micro-interaction

Motion explains change. It never performs. There are two modes:

- **Productive (default).** Uses `micro`, `fade`, `state-change`, `enter` and `exit`. Applies to disclosure expand and collapse, new activity-log rows, status-line updates and popovers.
- **Expressive (rare).** Uses `expressive`. Reserved for run complete, first-run onboarding and a hero on first load. At most one expressive animation per view.

Rules:

- Elements entering decelerate (`enter`). Elements leaving accelerate and run shorter (`exit`).
- **Streaming text** appears in word or line chunks with no per-character typewriter effect and no blinking cursor after completion. Do not auto-scroll if the user has scrolled up. Show a "Jump to latest" pill instead.
- **Progress** uses a determinate bar when the step count is known (from the plan) and the status line otherwise. Indeterminate spinners are allowed only below 2 seconds.
- **Stagger** list entrances by 30ms, for at most 6 items. Everything after the sixth appears at once.
- **Reduced motion** (`prefers-reduced-motion: reduce`) removes all translation, scale and parallax. Keep opacity cross-fades at 120ms or less, and announce state changes through ARIA live regions (`polite` for progress, `assertive` only for approval requests and errors).
- No looping ambient animation and no "thinking" pulses longer than 2 seconds without a text update. Nothing flashes more than 3 times per second.

## Voice & Content Strategy

- Plain, specific, calm. The agent speaks in the first person ("I'll draft…"). The product speaks in the second person ("You approved…").
- **Status line formula: Action + Item + Limit.** Write "Comparing 14 supplier contracts · read-only · about 3 min left", not "Thinking…".
- **Verdict first.** Every agent answer opens with a one- or two-sentence conclusion. Reasoning, sources and detail follow behind disclosure. Label preliminary output "Draft" or "Preliminary".
- **Disclosure labels say what is inside.** Write "Show 6 sources", "Show plan (5 steps)" or "Open activity log", never "More…" or "Details".
- **Approval buttons state the consequence.** Write "Send 42 emails", "Delete 3 files", "Pay €1,200", never "OK" or "Confirm".
- Admit uncertainty with scope. Write "I'm confident about the 2025 figures; 2026 is estimated from Q1–Q2." Avoid bare percentages unless they are calibrated.
- Errors say what happened, what was kept and what to do next.
- Write in English or Swedish as the product requires. Keep agent and product voice consistent across languages.

## Components

### Progressive disclosure model

Every agent surface follows **two levels plus an audit destination**:

- **Level 1, always visible:** outcome or verdict, status line, pending decisions with their consequence, cost so far against the cap, and the AI label.
- **Level 2, one labelled click:** plan and progress, reasoning, sources, alternatives, settings for this run.
- **Audit destination (a separate view, never a third nested level):** the full activity log with tool calls, inputs, outputs, timestamps, token and cost per step, and per-entry undo.

Acceptance tests for every release:

- **Workbench test**: a first-time user can complete the top task with only level 1 visible.
- **Briefing test**: a returning user can state status, spend and pending decisions within 30 seconds of opening the resumption summary.

### AI label
A pill with the text "AI" in `ai-label` tokens, next to any AI-generated or AI-modified content.

- It is a button and a tab stop. Enter or Space opens `ai-explain-popover`, and Esc closes it and returns focus.
- The popover holds: model or agent name, one-sentence summary of how this was produced, sources count, a "Show reasoning" disclosure, and a link to the activity log entry.
- When a person edits AI content, the label changes to "Edited" with a "Revert to AI version" action.

### Run contract
Shown before any run longer than about 30 seconds or with side effects, and pinned at the top of the run panel afterwards.

- Fields: **Goal** (the user's words), **Time window**, **Cost cap**, **Will do**, **Won't do**, **Will ask before**, and **Autonomy** (Observe · Suggest · Act with approval · Act).
- The cost cap and the "Will ask before" list must be enforced by the runtime, not just displayed.
- Actions: "Start run" (primary) and "Edit".

### Plan preview
A numbered list of steps in plain language, each with an icon showing its side-effect class: read, write, external send, or spend money.

- Steps with side effects are marked "Will ask".
- Actions: **Proceed** (primary), **Edit plan**, **I'll do it myself**.
- During the run, each step shows pending, active, done, skipped or failed, so the list doubles as the progress indicator ("conceptual breadcrumbs").

### Approval gate
Appears when the agent reaches an irreversible, external or costly action.

- Layout: a one-sentence summary of what will happen and why, then the consequence (count, recipients, amount, reversibility), then a level 2 "Show exactly what will change" control (a diff or preview).
- Buttons: the consequence-named primary (for example "Send 42 emails"), "Edit first", and "Skip this step". Use `button-danger` for destructive actions.
- Never auto-approve on a timer. If the gate is unanswered, the run pauses, durably, and the item appears in the inbox and in notifications.

### Activity log
A reverse-chronological list of `activity-log-entry` rows. Each row has: time (`code-sm`), actor (agent or person), a typed verb (thought · action · elicitation · response · error), the object, and the result.

- A row expands to show inputs and outputs in `code-md`.
- Reversible actions show **Undo** plus the window remaining (for example "Undo · 24 h left").
- Render the log from the trace store (OpenTelemetry spans) so the user's audit and the operator's debugging view are the same data.

### Status line
A single line under the task title: Action + Item + Limit, plus elapsed time and cost against the cap.

- Updates at least every 10 seconds while the agent is working. If no update is available, it says "Still working on …, last step finished 40 s ago".
- When the run is waiting on the user, it says so first: "Waiting for your approval · 1 decision".

### Resumption summary
Shown when a user returns to a run that progressed while they were away. Four blocks:

- **You asked**
- **I did** (milestones, not steps)
- **Spent** (time and cost against the cap)
- **Needs you** (decisions with consequence-named buttons)

Links go to the plan and the activity log. In multi-stakeholder runs, each role sees its own "Needs you" block.

### Agent inbox item
One row per delegated task, showing the agent name with its AI label, task title, state (Working · Needs you · Done · Failed · Stale), last update time, and cost.

- "Needs you" items sort first.
- The row opens to the artifact (level 1), with the activity log one click away.

## Do's and Don'ts

**Do**
- Disclose AI on every AI-generated surface, and let people dismiss, revert, retry and undo.
- Put cost, risk, irreversibility and data-sharing on level 1.
- Name disclosure controls by their contents, and keep every control in a fixed place.
- Ask before irreversible, external or financial actions, and name the consequence in the button.
- Acknowledge every delegated task within 10 seconds, with a status line in words.
- Keep a durable activity log one click away, with undo and a stated permanence window.
- Generate UI only from this file's component catalog (allowlist, or an A2UI or AG-UI catalog). Never render agent-authored HTML in the main product surface.
- Respect `prefers-reduced-motion`, and announce agent state changes through live regions.

**Don't**
- Don't use blue for emphasis or violet for anything except AI provenance.
- Don't nest disclosure deeper than two levels. Send deeper detail to the activity log.
- Don't use adaptive menus that move controls based on usage.
- Don't hide warnings, fees or limits behind disclosure ("deception dressed as disclosure").
- Don't show "Thinking…", "Processing…" or bare spinners for anything longer than 2 seconds.
- Don't auto-approve, auto-send or auto-purchase on timeout.
- Don't animate streaming text character by character, auto-scroll against the user, or loop ambient motion.
- Don't use AI-generated images of people, products or real places.
- Don't use any company's proprietary fonts or brand colours in this system, and don't use a company's signature sans-serif as the UI face.
````

---

## Appendix B: Unverified values and source conflicts

| Item | Status | Detail |
|---|---|---|
| Enterprise system's primary blue = #0f62fe | **Unverified (training data only)** | Not on the fetched colour page. Confirm with the system's colour package. Not used in Appendix A. |
| Enterprise system's line-heights and full gray ramp | Not captured | Appendix A line-heights are original values, not the reference system's. |
| Telecom identity's teal | **Conflict** | #23969A (current brand hub) vs #5cc5ba (cached brand hub). |
| Telecom identity's gradients | **Conflict** | Colour page forbids palette gradients. The trade-show kit uses a blue→violet→navy gradient, probably an event exception. |
| Telecom identity's CMYK values | Unreliable | Values above 100 on the web palette page. Use the hex values. |
| Enterprise software company's typeface licence | **Conflict** | "Proprietary" on one version of the downloads page vs "Apache 2.0" on an earlier version. |
| Licences of the candidate open UI sans-serifs | Unverified in this research | Widely known as SIL OFL 1.1. Confirm in the font repositories before shipping. The open corporate family (OFL 1.1) is verified. |
| A2UI status | **Conflict** | 1.0 announced Dec 2026 vs repository README "production release v0.9.1". The v0.9 date is given as both April 2026 and July 2026 in the notes. |
| AG-UI version | Unverified | No formal 1.0 or spec version confirmed. The event count (~16) is from a secondary source. |
| TypeScript AI SDK 6 release date | **Conflict** | Dec 2025, May 7 2026 and May 15 2026 across sources. |
| Engine H general availability | Unconfirmed | Older docs still reference a beta period. |
| Engine D pricing | **Conflict** | Pro $99/mo for 1M executions (one comparison) vs ~$159/mo modelled (another). |
| Engine A billing | Internally inconsistent | Same page both says retries are unbilled and implies they are billed. |
| A Python agent framework's version | **Conflict** | "v1 stable / v2 beta" vs 2.55.0. |
| Framework version numbers | Secondary aggregator | Verify on the package registries. |
| The AI lab's browsing agent | Status changed | Help page variant says "no longer available". Cited here as a pattern only. |
| DESIGN.md command-line tool | Secondary source | The `lint`, `diff` and `export` commands come from a blog, not the primary README. Whether custom sections are allowed is also secondary-sourced. |
| Yocco metric thresholds | Author recommendations | Not industry benchmarks. |
| Nielsen "80% without opening anything" | Author estimate | Not measured. |
| EU data residency of managed platforms G and H | Not researched | Verify before promising residency to clients. |
| Web Push and realtime collaboration services for agent notifications | Not researched | Needs separate verification. |
| Appendix A contrast ratios | Computed for this report | WCAG 2.x relative-luminance formula. Re-check after any palette edit, and run the DESIGN.md linter. |

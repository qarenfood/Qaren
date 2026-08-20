---
name: spec
description: Use when asked to produce, update or publish a product spec — an interactive three-tab HTML page (PRD, Design, Tech) published as an Artifact. Covers the PRD's problem/solution/goals/milestones, the design direction, principles, tokens and components library, and the tech stack and data schema.
---

# Product spec

One page, three tabs, published as an Artifact:

| Tab | Answers | Stance |
| --- | --- | --- |
| **PRD** | What are we building and why? | Decides |
| **Design** | What does it look like, and what is it made of? | Decides |
| **Tech** | What is it built on and what is the data? | **Reports** |

The Design tab is the centre of gravity, and inside it the **components library** is the point.
Everything before it — direction, principles, tokens — exists to make the components defensible.
A spec whose design tab is a mood board has failed; one whose components library is complete can
be built from directly.

The Tech tab is different in kind. Stack and schema are normally already decided, so this tab
**reports what is true** and never proposes an alternative. If it disagrees with the codebase,
the tab is wrong.

## Step 0 — before writing any HTML

1. **Load the `artifact-design` skill.** Required before any artifact is written, and it
   calibrates how much design investment this page warrants. Do not skip it because a spec
   "looks like a document".
2. **Load `artifact-diagramming`** if the Tech tab will carry a schema diagram.
3. **Read `qaren.md` in this directory** when running in the Qaren repo. It lists the exact
   sources to draw from, the component inventory, and the constraints the page must not
   contradict. In another repo, do the equivalent gathering first.

**Gather before you write.** Every claim in the page comes from a file you read — the product
definition, the schema, the types, the git history. A spec that invents its own facts is worse
than no spec, because it gets cited.

## Tab 1 — PRD

Order: **problem → solution → goals → milestones → requirements.**

**Problem.** State the boundary, not the atmosphere. The most useful sentences are usually the
negative ones: what this product deliberately does *not* do. Omitting the negative space is how
a team builds the thing the product was defined against.

**Solution.** How the product answers the problem, in the product's own vocabulary. Name the
core mechanism. If a term of art carries the design (an "offer", a "listing", an "observation"),
define it here once and use it consistently in all three tabs.

**Goals.** Each goal gets a measure. "Users trust the data" is not a goal; "no offer is shown
without its last-seen age" is. Three to five. More than that means none of them rank.

**Milestones.** A sequence with a state — done / in progress / next. Derive the completed ones
from git history and the codebase rather than guessing; a milestone list that disagrees with
`git log` destroys confidence in the rest of the page.

**Requirements.** Short numbered lists grouped by area. Each requirement is **one testable
sentence** — something a person could verify by using the build. Prose paragraphs are not
requirements. Anything that restates the schema belongs in Tech, not here.

Keep the whole tab scannable. The PRD is the tab people re-read; density beats completeness.

## Tab 2 — Design

Order: **direction → principles → style guide → colour → typography → components library.**

**Direction.** One paragraph. Then three adjectives the design must be, and two it must not be.
The negative pair does more work than the positive three.

**Principles.** Rules that settle arguments. Each must be *violable* — if you cannot describe a
design that breaks it, it is not a principle. "Freshness is never hidden" is a principle.
"Clean and modern" is a mood.

**Style guide.** Spacing scale, radii, elevation, borders, iconography, motion. State the scale,
not one-off values.

**Colour and typography — emit tokens, not decoration.** This is what keeps the tab load-bearing.
Every colour and type decision is rendered **twice**: as the visual (a swatch, a specimen) and as
the **token it ships under**, in a copy-ready code block matching the project's config format.
The design tab's output should be pasteable into the project's theme config with no translation
step. Cover light and dark for every colour token, and state the contrast ratio for text pairs.

**Components library — the deliverable.** For each component, four things:

1. **The rendered component**, live in the page.
2. **Its states**, all of them — not just the happy one. Empty, loading, error, unknown,
   disabled, long-content overflow.
3. **The class string or markup** a developer copies, in the project's actual styling system.
4. **The data it binds to** — the type or field that drives it.

Two rules that decide whether the library is any good:

- **Derive the inventory from the code, don't invent it.** If the project has typed results, that
  type *is* the component contract: the library is complete when every variant and every
  nullable in it has a rendering. A state the types allow but the library omits is a bug someone
  will hit at runtime.
- **States that mean different things must look different.** "We cannot compute this" and "this
  is zero" are different claims; so are "unavailable" and "not ranked". Collapsing them in the
  design is how the product starts lying.

**Interactivity earns its place by showing states.** A control that flips a card through its
variants is the whole reason this is HTML and not a PDF. A theme toggle is worth it — every
component must be checked in both. Animation for its own sake is not.

## Tab 3 — Tech

**Stack.** A table: layer, choice, version, and *why* where the reason is non-obvious. Versions
come from the manifest, not memory.

**Data schema.** A diagram plus per-table detail. Artifacts render mermaid natively — put an
`erDiagram` in a `<pre class="mermaid">` block; no library, no external script.

A diagram cannot show meaning, so state alongside it:

- Which tables are **entities** and which are **append-only observations** — and that the
  append-only ones are never updated or deleted.
- The **sanctioned read path** (views, adapters) versus the raw tables.
- Anything **deprecated but not dropped**, marked as such. Undocumented dead tables get used.
- Units and invariants — integer money, basis points, what null means per nullable column.

Money, units and enums are worth their own small table. They are the details that get misread.

## Building the page

- **Self-contained.** Strict CSP: no external scripts, stylesheets, images or fetches. Google
  Fonts is the single exception (`fonts.googleapis.com` + `fonts.gstatic.com`); give every face a
  real fallback stack. Inline all CSS and JS.
- **Theme-aware in all three states.** Define the full light palette as tokens on bare `:root`;
  redefine only the changed tokens under `@media (prefers-color-scheme: dark)` guarded as
  `:root:not([data-theme="light"])`; redefine them again under `:root[data-theme="dark"]`. Give
  `body` an explicit token background — a transparent body borrows the host's theme.
- **Tabs in vanilla JS**, deep-linked as `#prd` / `#design` / `#tech` so a tab can be linked to
  directly, and so a reload keeps its place. Tabs are buttons with `aria-selected`, reachable by
  keyboard.
- **No horizontal body scroll.** Wide things — schema tables, code blocks, diagrams — scroll
  inside their own `overflow-x: auto` container.
- **Stable identity across redeploys.** Same `<title>` (a short noun-phrase name, not a summary),
  same favicon emoji. Users find the tab by its icon; changing either reads as a different page.
- Long tabs get an in-page section nav. Three tabs of wall-to-wall text is a document, not a spec.

## Publishing, and re-running

Write the HTML to a file in the scratchpad, then publish with the Artifact tool. Artifacts start
private; the user shares them if they choose.

**On a re-run, recover the existing artifact before writing anything.** The source file lives in
the session scratchpad and does not survive into a new session, so:

1. `Artifact` with `action: "list"` → find the spec by title, take its `url`.
2. `WebFetch` that URL to recover the current content.
3. Edit that content, then publish with `url:` set — this redeploys to the **same** link.

Skipping steps 1–2 silently creates a second artifact at a new URL, and every link anyone has
already shared now points at a stale page. If the URL cannot be found, ask for it rather than
guessing.

## Finishing

Hand back the link, and say plainly which parts are **decided** (drawn from the codebase) and
which are **proposals** awaiting sign-off. A spec that presents a draft palette with the same
authority as the schema invites someone to build on a decision nobody made.

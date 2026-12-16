# Pre-Merge Testing Workflow

Comprehensive pre-merge testing of pull requests and feature branches to find functional bugs, regressions, and test coverage gaps before merge.

**Audience:** humans running the workflow and agents executing it.  
**Contract:** follow the Procedure (MUST steps), emit the Output contract, apply the Severity guide. Examples are for judgment only.

---

## When to use

Use this workflow when:

- Conducting pre-merge review and testing
- Finding all functional issues in a feature branch
- Auditing commits before merge
- Assessing regression impacts of code changes
- Validating test coverage for new features
- User says `pre-merge test`, `review for bugs`, or `find all functional issues`

---

## Goals / non-goals

### Goals

- See **what changed vs `main`** (or the agreed base branch)
- Find **functional differences** introduced by the PR — what behaves differently for the user
- Find **regressions by exercising the app** on a local server running the PR branch
- Always judge results against the PR’s **acceptance criteria** (PR description, linked tickets, checklist)
- Assess **regression blast radius** (shared utils, page objects, mock data, other consumers)
- Treat **missing or stale Playwright E2E coverage** as reportable bugs (same template as functional bugs)

### Non-goals

- Style-only or pure refactor nits with no behavioural risk
- Pre-existing issues unrelated to the diff (do not report)
- Rewriting or implementing full test suites unless the user asks
- Expanding scope beyond files and behaviours touched by the branch

---

## Procedure

Complete every **MUST** step. **SHOULD** steps improve quality when time allows.

### Step 1 — Identify scope (MUST)

```bash
# Commits on the feature branch not yet in base
git log <base-branch>..HEAD --oneline

# Full diff of all changed files
git diff <base-branch>...HEAD
```

- Ask the user for the base branch if not provided.
- Default base branch: `main`.
- Record: branch name, commit count, files changed.

### Step 2 — Collect context (MUST)

For every file touched by the diff:

1. **Read the changed source** to understand before/after intent.
2. **Find matching Playwright E2E specs** under `playwright/e2e/`. Two passes:
   - **Direct match:** specs that import or reference the changed component/function by name.
   - **Route/page match:** from file path or parent, find the page/route, then search `playwright/e2e/` for specs that navigate there even without a direct import. These are high-risk for UI regressions.
3. **Read matched specs and page objects** under `playwright/page-objects/` for expected UI behaviour and assertions.
4. **Read acceptance criteria** from the PR description (and linked tickets if needed). If missing, ask once; then continue with diff + code and note “acceptance criteria not provided.”

### Step 3 — Compare, run locally, and identify issues (MUST)

Focus only on issues introduced by the new commits.

**3a. See the difference from main (MUST)**  
Use the diff and commits from Step 1 to answer: what is supposed to change for the user, and what should stay the same?

**3b. Always refer to acceptance criteria (MUST)**  
For each criterion, mark pass / fail / blocked. Expected behaviour in bugs must cite the criterion (or PR intent) you checked against.

**3c. Exercise the PR on a local server (MUST for humans; SHOULD for agents when a local app is available)**  
Run the app from the PR branch (see `docs/contributing.md` — typically `npm start`). In the browser:

1. Walk the flows the PR claims to change — confirm they match acceptance criteria.
2. Walk nearby / shared flows that the diff might affect — look for regressions vs how `main` behaved.
3. Note functional differences: new behaviour, missing behaviour, wrong labels/state, broken navigation, bad error handling.

**3d. Code-level checks (MUST)**  
Look for:

- Logic errors, off-by-one, incorrect conditions, missing guards
- Broken UI interactions or state management regressions
- Wrong API payloads/params or unhandled error paths
- Race conditions or async/await misuse
- Accessibility or form validation regressions

**Also report as bugs** (same template and severity headings — not notes-only):

1. **Missing Playwright E2E coverage** — new/changed user-facing behaviour has no matching Playwright spec (direct or route/page) that asserts the new behaviour. Example title: `BUG-00N · Missing E2E coverage for <flow>`.
2. **Stale / required Playwright E2E updates** — change alters UI, selectors, flows, or assertions that existing specs or page objects rely on. List affected `playwright/e2e/` and `playwright/page-objects/` files and what must change. Example title: `BUG-00N · E2E specs need update for <change>`.

**Regression impact** (MUST per bug or risky change):

- Which features, pages, or flows could break as a side effect
- Whether shared utilities, mock data, or page objects affect other consumers (check all consumers)
- Whether behaviour that existing Playwright specs rely on shifted (even if those specs still pass)
- Blast radius: isolated vs cross-cutting

### Step 4 — Emit the report (MUST)

Print the report inline using the Output contract below. Group under severity headings. List clean files under the ✅ section.

### Done criteria (MUST)

- Scope recorded (base, commits, files)
- Acceptance criteria reviewed (listed pass/fail/blocked, or noted as unavailable)
- Humans: local server exercised for changed flows and likely regression paths; agents: same when a running app is available, otherwise code + test analysis with that gap stated
- Every changed user-facing flow classified: covered / missing E2E / stale E2E
- Report uses the template; omit empty severity buckets or state “None”
- Clean touched files appear under ✅ when no issues found there

---

## Output contract

### Field rules

| Field | Required? | Notes |
|-------|-----------|--------|
| Report header (branch, base, counts) | MUST | |
| Severity grouping | MUST | Use Critical / Major / Minor headings from the guide |
| BUG-00N · title | MUST | Stable numbering within the report |
| Description | MUST | What is wrong and why it matters |
| Steps to reproduce | MUST | Numbered; can be code-path based for pure logic bugs |
| Expected behaviour | MUST | From **acceptance criteria**, PR intent, or existing Playwright specs — cite which |
| Actual behaviour | MUST | What the new code does |
| Code reference | MUST | Short snippet of the problematic change |
| Affected file(s) | MUST | Path + line when known |
| Regression impact | MUST | Blast radius and downstream consumers |
| Simulation setup | SHOULD / omit if N/A | Network, mocks, DevTools, roles/flags — only when needed to reproduce |

### Template

Copy and fill. Omit optional sections when N/A; do not invent placeholder content.

````markdown
## Pre-Merge Testing Report — <branch-name>

Diff base: `<base-branch>`  |  Commits reviewed: <N>  |  Files changed: <N>

---

### 🔴 Critical  (blocks merge / data loss / security risk)

#### BUG-001 · <Short title>

**Description**  
<One paragraph explaining what is wrong and why it matters.>

**Simulation setup** (omit if N/A)  
How to simulate conditions needed to reproduce. Examples:
- Network: block requests, timeouts, slow connection
- API mocks: error status codes, malformed bodies
- DevTools: throttling, offline, disable cache
- State: roles, cluster states, feature flags
- Examples: "Mock API 503 with empty body"; "Chrome DevTools → Network → Offline"; "`apiRequest.post` rejects with `new Error('Network timeout')`"

**Steps to reproduce**  
1. <Step 1>
2. <Step 2>
3. <Step N>

**Expected behaviour**  
<What should happen per acceptance criteria / PR intent / existing Playwright specs. Cite the criterion.>

**Actual behaviour**  
<What actually happens with the new code.>

**Code reference**  
```ts
// The problematic change
<snippet>
```

**Regression impact**  
<Side effects, blast radius (isolated vs cross-cutting), downstream consumers.>

**Affected file(s)**  
`path/to/file.ts` — line <N>

---

### 🟡 Major  (user-visible bug, degraded UX, workaround exists)

#### BUG-002 · ...
(same fields)

---

### 🟠 Minor  (edge case, cosmetic, low impact)

#### BUG-003 · ...
(same fields)

---

### ✅ No issues or regression risks found in
- `path/to/clean-file.ts`
````

---

## Severity guide

| Severity | Criteria |
|----------|----------|
| 🔴 Critical | Data loss, security hole, crash, blocks core user flow; missing E2E for a critical path with no other coverage |
| 🟡 Major | Wrong output, broken feature, regression visible to most users; missing E2E for a primary user flow; existing E2E/page objects that would fail or assert wrong behaviour after the change |
| 🟠 Minor | Edge case, cosmetic glitch, misleading label, low-traffic path; missing E2E for a secondary flow; minor selector/assertion updates needed |

---

## Agent notes

- Prefer exact commands and search globs from this doc over improvising broader reviews.
- Always ground Expected behaviour in **acceptance criteria** when available; otherwise PR intent / existing Playwright specs.
- When a local server is available, exercise changed and nearby flows there; if not, say that runtime checks were skipped.
- Do not report pre-existing issues; if unsure whether a bug is introduced by the diff, say so briefly under Description and lower severity or skip.
- Missing/stale Playwright coverage uses the **same bug template**, not a separate “notes” section.
- If base branch is unknown, ask once, then default to `main`.
- Print the report inline in the reply; do not only write it to a file unless the user asks.

---

## How to run this as a human

You are checking the PR the way a teammate would before merge: **what changed from main, does it meet the acceptance criteria, and did anything else break?**

### 1. See the difference from main

```bash
git log main..HEAD --oneline
git diff main...HEAD
```

Skim the PR description and any linked ticket. Write down (even roughly):

- What should be **new or different**
- What should **still work the same**

That list is your test map. Always keep the **acceptance criteria** next to you while testing — every check should map back to a criterion or to “must not regress.”

### 2. Run the PR locally

Check out the PR branch and start the local app (see `docs/contributing.md`):

```bash
npm start
```

Open the app in the browser against that local server (not an old build of `main`). You are validating **this** PR’s code as it runs.

### 3. Find functional differences

For each acceptance criterion:

1. Do the steps a user would do.
2. Ask: does the UI/API behaviour match what the PR promised?
3. Mark **pass**, **fail**, or **blocked** (and why).

Call out real functional differences — wrong result, missing control, broken submit, confusing empty state — not drive-by style opinions.

### 4. Hunt regressions

Using the same local server, re-check nearby flows touched by the diff (shared pages, toolbars, wizards, links). Compare to what you know from `main` / staging:

- Same entry points still work?
- Filters, navigation, permissions, error paths still sane?
- Anything shared (hooks, helpers, page layout) feeling broken outside the feature?

If something fails, note whether it is a **new functional gap** or a **regression** (worked before, broken now).

### 5. Write it up

Use the bug template. For **Expected behaviour**, quote or paraphrase the acceptance criterion you used. Severity: Critical blocks merge; Major should be fixed or explicitly accepted; Minor can ship with follow-up.

**Simulation setup** is only for awkward cases (error responses, feature flags, roles). Skip it when a normal click-path shows the bug.

The ✅ list is for reviewers: “I opened these areas on the local PR build and they looked fine.”

---

## Example (illustrative only)

Minimal Major bug entry shape (not a real finding):

```markdown
#### BUG-001 · Missing E2E coverage for cluster list filter reset

**Description**  
The PR adds a "Reset filters" control on the cluster list. No Playwright spec asserts the control clears applied filters.

**Steps to reproduce**  
1. Open cluster list with name and status filters applied.
2. Click Reset filters.
3. Observe filters clear in the UI; no E2E covers this path.

**Expected behaviour**  
A Playwright spec (direct or route/page match for cluster list) asserts reset clears filters.

**Actual behaviour**  
`playwright/e2e/clusters/` has no assertion for reset.

**Code reference**  
```tsx
// new Reset filters button in ClusterListToolbar
```

**Regression impact**  
Isolated to cluster list filtering; low blast radius, but primary list UX is unguarded in E2E.

**Affected file(s)**  
`src/components/.../ClusterListToolbar.tsx` — (new control)
```

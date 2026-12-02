# OCMUI Design Document Template

Replace guidance with feature content. Where Jira / PRD / ADR data is missing, write
`N/A` rather than speculating.

**Draft-only note:** Working drafts may include an **Open Issues** section (from codebase
/ source discrepancies). Resolve or move those before treating the DDR as review-ready.
The official How guidance still says to avoid leaving open questions in a final DDR.

---

## OCMUI DDR \<KEY\>: \<Feature Title\>

### *\<One-sentence summary, e.g., "How we would like to propose and agree on designs"\>*

| Field | Value |
| :--- | :--- |
| **Date** | \<today's date\> |
| **Status** | Draft |
| **Status changed date** | \<today's date\> |
| **Status changed reason** | Initial draft |
| **Authors** | \<@Author(s)\> |
| **Sponsor** | \<@Sponsor — must be a Team Lead or Staff Engineer\> |
| **Governing ADR(s)** | \<ADR link\> |
| **Governing STRAT(s)** | \<XCMSTRAT or SDSTRAT links\> |
| **OCM Epic(s)** | \<Jira ticket link(s)\> |
| **Other docs** | \<links\> |
| **Slack Channel** (optional) | \<#channel\> |

## Prerequisites (Before you start a DDR — omit from final published draft)

Treat LLMs as a refinement tool, not an author. You own the content, structure, and
accuracy of the DDR.

**When writing**

- Use an LLM to help refine, clarify, reorganize, draft, or provide a final review of
  your DDR. An assistant-written **first draft** is allowed; you still own the content.
- Do not treat an LLM draft as finished: review and edit before publishing or marking
  the DDR review-ready. Do not let an LLM complete the document end-to-end **without**
  that author review.
- Keep only LLM output that is clear, accurate, and useful. Discard anything that is
  sloppy, repetitive, padded, or confusing.
- Keep DDRs concise and slop-free so reviewers can focus on the decision, not the prose.

**When reviewing**

- Immediately reject any DDR (or refinement) that reads as LLM-generated slop—filler,
  repetition, vague abstractions, or unnecessary detail.

## What

<!-- GUIDANCE: Feature framing only (1–2 short paragraphs).
Do NOT list “Primary UI use cases” here — put console scenarios in User Stories.
Do NOT put “UI scope” / wizard-step inventories here (that is How).
Do NOT put Why justification or API/implementation detail here. -->

Short summary of what decision this document is reaching and what capability it
introduces for console users.

\<Link to a document about how to review a DDR\>

*Example: This design doc is proposing an implementation for BYO OIDC in ROSA.*

## User Stories

<!-- GUIDANCE: This is the single place for console scenarios (formerly “use cases”).
Prefer one persona group unless sources name others — do not invent roles. Avoid
repeating “As a cluster administrator” on every line; heading once, then bullets. -->

Describe user stories for this change from Managed OpenShift / UI console personas.

User stories provide context but do not replace business requirements (XCMSTRAT) or
SD-wide architecture (ADRs).

Keep concise. If multiple stories share a persona, state the persona once and group:

*Example:*
- *As a console.redhat.com/openshift user who can manage identity providers
  (Identity provider editor, Cluster editor, Cluster owner, Organization
  administrator), I want to:*
  - *manage the existing htpasswd IDP so I can change users without recreating it.*
- *As a console.redhat.com/openshift user who can manage the cluster subscription
  (Cluster editor, Cluster owner, Organization administrator), I want to:*
  - *switch release channel to EUS so I stay compliant and still get critical updates.*

Do **not** use a bare “cluster admin” / OpenShift cluster-admin persona for console
actions — prefer subscription roles (see `ocmui-refinement` skill).

## Why

<!-- GUIDANCE: Concise. Do not restate What or User Stories. Render as a markdown
table (required shape for new DDRs). Official guideline rows first; Pain points /
demand LAST. N/A when empty; omit empty rows from the published draft; do not pad.
Do not use H3 + bullet “Routes-style” Why sections for new DDRs — migrate that
content into this table. -->

Why this feature matters for customers using the UI, without repeating What / User
Stories.

| Guideline | Content |
| :--- | :--- |
| **Feature origin** | Who asked? (customer / internal / catching up with OpenShift) |
| **Reasoning** | How this helps the product (outcomes, not mechanisms) |
| **Feature usage** | Numbers/data if any; else N/A |
| **Competitor analysis** | If known; else N/A |
| **Feature availability** | Why it belongs in the UI |
| **Pain points / demand** | *(last)* What is hard today; what drove the request |

Provide only information collected from these questions. Do not copy/paste or link
raw conversations inside this document.

## How

<!-- GUIDANCE: Proposal for reviewers — UI behavior + API contract.
Day 1/Day 2 surfaces and control behavior live HERE (not in What as “UI scope”).
DO NOT include file/path tables, component inventories, or story-level
implementation detail (that belongs in Jira implementation stories).
DO include ### API usage with one clearly separated block per API/operation.
Each block: (1) short example call (method, path, key JSON fields), then
(2) brief when/why/errors — not a wall of text; not a full OpenAPI dump.
DO NOT put Tracking here — Tracking is the following top-level section only. -->

Full overview of the proposed solution.

Guidelines:

- Concise and concrete; avoid opinions where possible
- Impact on existing UX — significant changes needed? (behavioral, not file lists)
- Required roles/permissions
- **API usage (required)** — one subsection per API/operation the UI uses. For
  each: example request first, then a short paragraph (when used, fields, errors /
  gaps). Visually separate APIs. No full schema dump; no code-path tables.
  Example shape:

  ### API usage

  #### Cluster create (`POST …/clusters`)
  ```http
  POST /api/clusters_mgmt/v1/clusters
  { "nodes": { "compute": 0 } }
  ```
  When the user chooses fixed size 0 on eligible HCP create… (1 short paragraph)

  #### Node pool update (`PATCH …/node_pools/{id}`)
  ```http
  PATCH /api/clusters_mgmt/v1/clusters/{id}/node_pools/{pool_id}
  { "replicas": 0 }
  ```
  Day-2 scale-to-zero… (1 short paragraph)
- Error handling (prefer surfacing API/CS errors when they own validation)
- Testing approach (high level)
- FedRAMP impact and rollout (independent vs synchronized release)
- May include: diagrams; short API field/endpoint callouts
- Avoid: copy/pasted Slack/email/Jira; unclear solutions; React/TS file maps;
  “code touchpoints” tables

Ultimately, DDRs must pass the **"Author Vacation Test"** for **design and API
contract** — implementers still break work into Jira stories for code-level detail.

If UXD involvement is required, state that in How. Do **not** add a standalone
**Mockups** section — link mockups from **References** (first bullet) when available.

## Tracking

<!-- GUIDANCE: Only appearance of Tracking in the DDR. Do not also add ### Tracking
under How. -->

Metrics for this feature. Segment → Amplitude for usage tracking and telemetry.

Segment / Amplitude events are **required** when the feature adds or changes
user-visible console behavior that should be measured (new controls, flows, or
outcomes). List the events and triggers briefly.

**N/A is allowed** when there is no new measurable UI behavior (docs-only,
pure refactor with identical UX, internal-only change, or telemetry explicitly
deferred with owner/ticket). State `N/A` and one-line reason — do not invent
vanity events.

## References

<!-- GUIDANCE: Only materials NOT already in the header table (Other docs, OCM
Epic(s), Governing STRAT(s)/ADR(s), etc.). Never link local draft_ddr_dir paths
(refinement notes, local markdown) — the published DDR is a Google Doc. -->

Related materials **not** already listed in the header, for example:

- Link to Mockup if available *(first bullet when mockups exist)*
- Follow-up Jira tickets
- Impacted Jira tickets
- Related design documents (if not in Other docs)
- External documentation providing context
- Test plans

## Alternatives

Optional. Alternatives investigated during design. Defend why **How** is preferred.
Explain impact of not doing the work / not taking the decision, if needed.

## Open Issues

<!-- DRAFT USE: Carry Phase 3 “discrepancies worth flagging” and other unresolved
source conflicts here. Each item: what / why it matters for UI / proposed next step
or owner. Resolve before review; use N/A if none remain. -->

Unresolved items that block or shape the UI decision (API gaps, product-scope
conflicts, parity questions with CLI/other clients, missing requirements).

## Acceptance Criteria

Required only if the DDR affects more than one domain (OCM, HCC, ACM, etc.). List
domains and required acceptance from each domain owner. Sponsor may also list
required actions, dependent designs, or groups to inform.

Skip if only one domain is affected.

## Reviews

As author, assign reviewers and `@` them so they are notified, then post a Slack
message to the reviewer list in the team channel.

**Required OCMUI reviewers (3 total):**

- At least **two** people from **OCMUI Junior Staff**
- **One** person from **OCMUI Senior Staff**

Anybody may review and provide feedback. **Acceptance** requires approval from
all three required OCMUI reviewers above.

**Who may accept or reject**

- **Multi-domain DDR** (Acceptance Criteria section present): the domain
  stakeholders listed there **and** the three required OCMUI reviewers.
- **Single-domain / OCMUI-only DDR** (Acceptance Criteria omitted): the three
  required OCMUI reviewers (2× Junior Staff + 1× Senior Staff). Do not leave
  acceptance undefined when AC is skipped.

| Reviewed by | Date | Notes |
| :--- | :--- | :--- |
| | | |

**Review SLA:**

- The DDR author assigns a comment to the appropriate area owners that triggers the
  **72-hour SLA**. Re-reviews reset the SLA.
- If the SLA is breached, the author escalates to management so the review is
  prioritised.

**Guidelines:** Multiple reviews from the same person go in different rows.

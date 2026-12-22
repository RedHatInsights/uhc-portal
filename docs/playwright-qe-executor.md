# Playwright QE Executor

Creates ephemeral cloud infra, runs Playwright E2E tests, then tears everything down.

| Who | How |
| --- | --- |
| Local (container) | Prefer [`run-e2e-in-container.md`](./run-e2e-in-container.md) |
| Local (host) | `ENV_FILE=playwright.env.json ./playwright/scripts/playwright-qe-executor.sh` |
| OpenShift CI | Prow calls this script (`CREDENTIALS_DIR` / `ARTIFACT_DIR` injected) |

Related: [test-writing guidelines](./Playwright-e2e-test-automation-guidelines.md) · [env file structure](../playwright/README.md#configuration-files)

---

## Architecture

Scripts under `playwright/scripts/`. Cloud create/cleanup lives in `qe-helper-scripts/`.

```
playwright-qe-executor.sh           ← orchestrator (EXIT trap → cleanup)
  ├── playwright-prepare-env.sh      ← credentials + working env file
  ├── playwright-setup-aws.sh        ← AWS auth → create-aws-infrastructure.sh
  │     └── ROSA OCM/account roles   (rosa CLI)
  ├── playwright-setup-gcp.sh        ← gcloud auth → create-gcp-infrastructure.sh
  ├── playwright-run-tests.sh        ← npx playwright test + artifacts
  └── playwright-cleanup.sh          ← helpers --cleanup + scrub env

playwright-lib.sh                    ← logging, state, secure_replace_file
```

Phases run as **subprocesses**. Shared state: JSON file in `SHARED_DIR` (or a tmpdir) plus exported env vars.

An EXIT trap always runs `playwright-cleanup.sh` if a phase fails mid-flight. On the happy path, cleanup runs after tests and the trap is skipped.

Setup scripts handle CLI auth, env export, VPC naming, state recording, and (AWS) ROSA roles. VPC/subnet/NAT/SQS/S3/IAM/KMS/firewall work is in:

- `qe-helper-scripts/create-aws-infrastructure.sh`
- `qe-helper-scripts/create-gcp-infrastructure.sh`

---

## Workflow

```
prepare-env
  → resolve credentials → working env copy
  → inject BUILD_IDENTIFIER + BASE_URL
  → strip static QE_INFRA_* when ephemeral cloud is on

cloud setup (if enabled)
  → one cloud: run that setup script against ENV_DEST
  → AWS + GCP: run both in parallel on separate env copies, then merge into ENV_DEST
     AWS: STS auth → create-aws-infrastructure.sh → optional ROSA roles
     GCP: gcloud auth → create-gcp-infrastructure.sh → KMS identity into env copy

run-tests
  → npx playwright test (always copies artifacts)

cleanup (always)
  → helpers --cleanup --skip-env-update
  → scrub credentials to .scrubbed.json
```

### State file

`.playwright-executor-state.json` in `SHARED_DIR` (or the temp workdir). Setup records what it created (`VPC_CREATED`, `VPC_NAME`, `REGION`, …); cleanup reads it. Writes are atomic (`jq` + `secure_replace_file`).

---

## Prerequisites

1. **`playwright.env.json`** (or `ENV_FILE=…`) with SSO keys; add cloud keys when enabling setup:

   | Keys | Needed when |
   | ---- | ----------- |
   | `TEST_WITHQUOTA_USER` / `TEST_WITHQUOTA_PASSWORD` | Always |
   | `QE_AWS_ACCESS_KEY_ID` / `QE_AWS_ACCESS_KEY_SECRET` | `SETUP_AWS_CLOUD=true` |
   | `QE_ORGADMIN_CLIENT_ID` / `QE_ORGADMIN_CLIENT_SECRET` | `SETUP_ROSA_ROLES=true` |
   | `QE_GCP_OSDCCSADMIN_JSON` (and related) | `SETUP_GCP_CLOUD=true` |

2. **Host only** — browsers for `@playwright/test` (`npx playwright install`).
3. **Optional** — GNU `timeout`. Without it, CLI/infra timeouts are skipped with a warning.

---

## How to run

From the repo root with a valid `playwright.env.json`.

### Cloud vs static infra

| Goal | Flags |
| --- | --- |
| Ephemeral AWS VPC + roles (default) | `SETUP_AWS_CLOUD=true` |
| Also ephemeral GCP | `SETUP_GCP_CLOUD=true` |
| No cloud create (use static infra in env file) | `SETUP_AWS_CLOUD=false` |
| Skip capacity reservation | `SKIP_CAPACITY_RESERVATION=true` |

When ephemeral cloud is on, static `QE_INFRA_REGIONS` / `QE_INFRA_GCP` are stripped from the working copy (`STRIP_STATIC_INFRA`).

### What to run

Default grep: `@ci|@smoke|@wizard-validation`. Prefer `GREP_TAGS` for simple filters; use `TEST_ARGS` with a quoted `--grep` for complex patterns.

```bash
# Default mix
ENV_FILE=playwright.env.json ./playwright/scripts/playwright-qe-executor.sh

# @ci only, no ephemeral VPC
ENV_FILE=playwright.env.json SETUP_AWS_CLOUD=false GREP_TAGS='@ci' \
  ./playwright/scripts/playwright-qe-executor.sh

# @smoke with ephemeral AWS
ENV_FILE=playwright.env.json SETUP_AWS_CLOUD=true GREP_TAGS='@smoke' \
  ./playwright/scripts/playwright-qe-executor.sh

# Single folder
ENV_FILE=playwright.env.json TEST_ARGS='playwright/e2e/rosa --grep "@ci"' \
  ./playwright/scripts/playwright-qe-executor.sh
```

Common tags: `@ci`, `@smoke`, `@wizard-validation`, `@rosa` / `@rosa-hosted` / `@rosa-classic`, `@osd`, `@day1` / `@day2` / `@day3`. Full strategy: [guidelines](./Playwright-e2e-test-automation-guidelines.md#tagging-strategy).

### Local knobs

| Variable | Typical value | Notes |
| -------- | ------------- | ----- |
| `EUT` | `staging` | Also `production` / `local` |
| `WORKERS` | `2` or `50%` | Lower on a laptop |
| `BROWSER` | `chromium` | |
| `SHARED_DIR` | `/tmp/qe-shared` | Inspectable working env + state |
| `PLAYWRIGHT_TRACE` | `on` | Heavier artifacts |
| `FAIL_ON_CLEANUP` | `true` | Set `false` to ignore cleanup failures when tests pass |

### After a run

1. Read the **Executor summary** (tests + cleanup).
2. Open `playwright-artifacts/` (HTML report, traces, screenshots).
3. `jq . /tmp/qe-shared/.playwright-executor-state.json` (if you set `SHARED_DIR`).
4. If cleanup failed, use [Cleanup leftovers](#cleanup-leftovers).

### CI

```bash
CREDENTIALS_DIR=/var/run/secrets/uhc-portal-playwright \
  ./playwright/scripts/playwright-qe-executor.sh
```

Prow injects credentials and usually `ARTIFACT_DIR`. When set, the executor also writes `cleanup-status.json` there.

---

## Cleanup leftovers

Use when a previous run left AWS/GCP resources. Do **not** re-run the executor just to clean — that creates a new VPC and runs tests again.

> [!IMPORTANT]
> Helpers need ambient CLI credentials — `PLAYWRIGHT_ENV_FILE` does not authenticate them.
> Export `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` for AWS; `gcloud auth activate-service-account` for GCP.
> Always pass `--skip-env-update`.

```bash
# AWS
PLAYWRIGHT_ENV_FILE=playwright.env.json \
  ./qe-helper-scripts/create-aws-infrastructure.sh \
  --cleanup --skip-env-update --region us-west-2 \
  --vpc-name ocmui-<last-5-of-build-id>

# GCP
PLAYWRIGHT_ENV_FILE=playwright.env.json \
  ./qe-helper-scripts/create-gcp-infrastructure.sh \
  --cleanup --skip-env-update --project ocm-ui-dev \
  --region asia-south2 \
  --vpc-name ocmui-<build-id>-<attempt>
```

GCP cleanup removes networking only. Managed KMS keys/SAs are reused across runs.

ROSA OCM and account roles are **not** deleted. Check ownership before removing (`rosa list ocm-roles`, `rosa list account-roles`).

Exact names from a previous run:

```bash
jq . /tmp/qe-shared/.playwright-executor-state.json
```

---

## Configuration reference

### Cloud

| Variable | Default | Purpose |
| -------- | ------- | ------- |
| `SETUP_AWS_CLOUD` | `true` | Ephemeral AWS VPC |
| `SETUP_GCP_CLOUD` | `false` | Ephemeral GCP VPC + KMS |
| `SETUP_ROSA_ROLES` | follows AWS | OCM + account roles |
| `STRIP_STATIC_INFRA` | on when either cloud is on | Strip static infra keys from working env |
| `SKIP_SQS_QUEUE` / `SKIP_S3_BUCKET` | `false` | Skip those AWS resources |
| `SKIP_CAPACITY_RESERVATION` | `false` | Skip EC2 capacity reservation |
| `FAIL_ON_CLEANUP` | `true` | Fail job when cleanup fails but tests pass |

### Credentials & env

| Variable | Default | Purpose |
| -------- | ------- | ------- |
| `ENV_FILE` | — | Local path to env JSON |
| `PLAYWRIGHT_ENV_SOURCE` | — | Highest-precedence override |
| `CREDENTIALS_DIR` | `/var/run/secrets/uhc-portal-playwright` | Vault mount |
| `EUT` | `staging` | `staging` \| `production` \| `local` |

Precedence: `PLAYWRIGHT_ENV_SOURCE` → `ENV_FILE` → `CREDENTIALS_DIR/playwright.env.json` → per-key files under `CREDENTIALS_DIR`.

### Tests

| Variable | Default | Purpose |
| -------- | ------- | ------- |
| `GREP_TAGS` | `@ci\|@smoke\|@wizard-validation` | Default `--grep` |
| `TEST_ARGS` | `playwright/e2e --grep ${GREP_TAGS}` | Full Playwright args |
| `BROWSER` | `chromium` | |
| `WORKERS` | `50%` | Count or `%` of CPUs |
| `PLAYWRIGHT_TRACE` | `off` | |
| `VERSION` | — | `rosa create account-roles --version` |

### Naming & CI

| Variable | Default | Purpose |
| -------- | ------- | ------- |
| `BUILD_IDENTIFIER` | Prow id / `local-<timestamp>` | Resource name suffix |
| `VPC_NAME` / `REGION` | `ocmui-${BUILD_IDENTIFIER: -5}` / env region | AWS |
| `GCP_VPC_NAME` / `GCP_REGION` | `ocmui-${GITHUB_RUN_ID:-$BUILD_IDENTIFIER}-${GITHUB_RUN_ATTEMPT:-1}` / `asia-south2` | GCP |
| `SHARED_DIR` | — | Working env + state file |
| `ARTIFACT_DIR` | — | Playwright results (+ `cleanup-status.json`) for Prow |
| `CLI_TIMEOUT_SECS` | `120` | Short CLI calls |
| `INFRA_TIMEOUT_SECS` | `1200` | AWS/GCP helpers |

---

## Troubleshooting

| Symptom | Fix |
| ------- | --- |
| `Executable doesn't exist ... chromium_headless_shell-…` | `npx playwright install` |
| Missing AWS keys during setup | Complete `ENV_FILE` / vault mount |
| `selectVPC: vpcName is undefined` / empty `QE_INFRA_REGIONS` | `SETUP_AWS_CLOUD=true`, or provide static infra when cloud setup is off |
| `InsufficientInstanceCapacity` | Retry, change AZ/region, or `SKIP_CAPACITY_RESERVATION=true` |
| `Cloud cleanup: FAILED` | Helper `--cleanup` with name/region from the state file |
| SSO stuck on authenticate | Check `TEST_WITHQUOTA_*`; try headed debugging |
| Partial create then abort | Tear down with helpers using names from state file or logs |
| Green tests + red job | Default `FAIL_ON_CLEANUP=true`. Set `false` to ignore cleanup errors. |

Cleanup uses `--skip-env-update` so the discarded work file is not rewritten. Credentials go to a separate `.scrubbed.json` — the original env file is never overwritten.

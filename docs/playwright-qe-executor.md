# Playwright QE Executor

The executor creates ephemeral cloud infra, runs Playwright E2E tests, then tears everything down.

| Who | How |
| --- | --- |
| Local (container) | Prefer [`run-e2e-in-container.md`](./run-e2e-in-container.md) |
| Local (host) | Run this script with `ENV_FILE=playwright.env.json` |
| OpenShift CI | Prow calls this script (`CREDENTIALS_DIR` / `ARTIFACT_DIR` injected) |

Related: [test-writing guidelines](./Playwright-e2e-test-automation-guidelines.md) · [env file structure](../playwright/README.md#configuration-files)

---

## Architecture

The executor is decomposed into single-responsibility scripts under `playwright/scripts/`.
Infrastructure creation and cleanup are delegated to the helper scripts in `qe-helper-scripts/`.

```
playwright-qe-executor.sh           ← thin orchestrator (EXIT trap guarantees cleanup)
  ├── playwright-prepare-env.sh      ← credential resolution + env file assembly
  ├── playwright-setup-aws.sh        ← AWS CLI auth → create-aws-infrastructure.sh
  │     └── ROSA OCM/account roles   (rosa CLI, not in the helper)
  ├── playwright-setup-gcp.sh        ← gcloud auth → create-gcp-infrastructure.sh
  ├── playwright-run-tests.sh        ← npx playwright test + artifact copy
  └── playwright-cleanup.sh          ← AWS/GCP auth → helpers --cleanup
        └── scrub env file

playwright-lib.sh                    ← shared utilities (logging, state, secure_replace_file)
```

All phases run as **subprocesses** of the orchestrator — no sourcing asymmetry.
State is shared via a **JSON state file** in `SHARED_DIR` (or a tmpdir) and exported env vars.

### Cleanup guarantee

A focused EXIT trap on the orchestrator calls `playwright-cleanup.sh` if any phase
fails (e.g. VPC half-created). On the happy path, cleanup runs after tests and sets
a flag so the trap doesn't repeat. This replaces the monolith's 60-line `on_exit()`.

### Infrastructure delegation

The setup scripts are thin wrappers. All VPC/subnet/NAT/SQS/S3/IAM/KMS/firewall logic
lives in the existing helper scripts:

- `qe-helper-scripts/create-aws-infrastructure.sh` (2,210 lines) — AWS infra + cleanup
- `qe-helper-scripts/create-gcp-infrastructure.sh` (1,602 lines) — GCP infra + cleanup

The setup scripts only handle: CLI authentication, `PLAYWRIGHT_ENV_FILE` export,
VPC naming, state recording, and (AWS only) ROSA role setup.

---

## Workflow

```
orchestrator
  │
  ├─ Phase 1: playwright-prepare-env.sh
  │    resolve credentials → working env copy → inject BUILD_IDENTIFIER + BASE_URL
  │    → strips static QE_INFRA_REGIONS / QE_INFRA_GCP when ephemeral cloud is on
  │
  ├─ Phase 2: playwright-setup-aws.sh (if SETUP_AWS_CLOUD / SETUP_ROSA_ROLES)
  │    authenticate AWS CLI (STS check)
  │    → call create-aws-infrastructure.sh --region --vpc-name [--skip-*]
  │    → setup ROSA OCM + account roles (if SETUP_ROSA_ROLES)
  │
  ├─ Phase 2b: playwright-setup-gcp.sh (if SETUP_GCP_CLOUD)
  │    authenticate gcloud (service account)
  │    → call create-gcp-infrastructure.sh --project --vpc-name --region --key-ring-* --kms-sa-*
  │    → merge resolved KMS identity back to ENV_DEST
  │
  ├─ Phase 3: playwright-run-tests.sh
  │    npx playwright test (captures exit code, always copies artifacts)
  │
  └─ Phase 4: playwright-cleanup.sh (always runs — EXIT trap or normal path)
       authenticate AWS/GCP (lightweight, from env file or exports)
       → call create-aws-infrastructure.sh --cleanup --skip-env-update
       → call create-gcp-infrastructure.sh --cleanup --skip-env-update
       → scrub credentials to separate .scrubbed.json file
```

### State file

Phases communicate via a JSON state file (`.playwright-executor-state.json` in `SHARED_DIR`).
Setup scripts record what they create (`VPC_CREATED`, `VPC_NAME`, `REGION`, etc.);
cleanup reads the state to know what to tear down. The file uses atomic JSON writes
via `jq` + `secure_replace_file` — bounded size, proper escaping, no locking issues.

---

## Prerequisites

1. **`playwright.env.json`** (or `ENV_FILE=...`) with at least SSO keys; add cloud keys for ephemeral setup:

   | Keys | Needed when |
   | ---- | ----------- |
   | `TEST_WITHQUOTA_USER` / `TEST_WITHQUOTA_PASSWORD` | Always (SSO) |
   | `QE_AWS_ACCESS_KEY_ID` / `QE_AWS_ACCESS_KEY_SECRET` | `SETUP_AWS_CLOUD=true` |
   | `QE_ORGADMIN_CLIENT_ID` / `QE_ORGADMIN_CLIENT_SECRET` | `SETUP_ROSA_ROLES=true` |
   | `QE_GCP_OSDCCSADMIN_JSON` (and related) | `SETUP_GCP_CLOUD=true` |

2. **Host only** — browsers matching `@playwright/test` (`npx playwright install`).
3. **Optional** — GNU `timeout` (coreutils). Without it, CLI/infra timeouts are skipped with a warning.

---

## How to test

All commands assume you are at the repo root with a valid `playwright.env.json`.

### Choose cloud vs static infra

| Goal | Flags | Notes |
| --- | --- | --- |
| Match CI (ephemeral AWS VPC + roles) | `SETUP_AWS_CLOUD=true` | Default on this script. Static AWS infra keys are stripped from the working copy. |
| Also need GCP networking | `SETUP_GCP_CLOUD=true` | Creates ephemeral GCP VPC; strips static `QE_INFRA_GCP`. |
| Fast / no cloud create | `SETUP_AWS_CLOUD=false` | Needs usable static `QE_INFRA_REGIONS` already in the env file. |
| Wizard / networking without capacity reservation | `SKIP_CAPACITY_RESERVATION=true` | Skip CR when the suite does not need it or AZ capacity is exhausted. |

### Choose what to run (`GREP_TAGS` / `TEST_ARGS`)

Default grep is `@ci|@smoke|@wizard-validation`.

| Suite | Command |
| --- | --- |
| Default CI-ish mix | `ENV_FILE=playwright.env.json ./playwright/scripts/playwright-qe-executor.sh` |
| `@ci` only (no ephemeral VPC) | `ENV_FILE=playwright.env.json SETUP_AWS_CLOUD=false GREP_TAGS='@ci' ./playwright/scripts/playwright-qe-executor.sh` |
| `@smoke` with ephemeral AWS | `ENV_FILE=playwright.env.json SETUP_AWS_CLOUD=true GREP_TAGS='@smoke' ./playwright/scripts/playwright-qe-executor.sh` |
| Single folder | `ENV_FILE=playwright.env.json TEST_ARGS='playwright/e2e/rosa --grep "@ci"' ./playwright/scripts/playwright-qe-executor.sh` |

Prefer `GREP_TAGS` for simple tag filters. For patterns with spaces or complex expressions, set `TEST_ARGS` with a quoted `--grep` instead.

Common tags (full strategy in the [guidelines](./Playwright-e2e-test-automation-guidelines.md#tagging-strategy)): `@ci`, `@smoke`, `@wizard-validation`, `@rosa` / `@rosa-hosted` / `@rosa-classic`, `@osd`, `@day1` / `@day2` / `@day3`.

### Useful knobs while testing

| Variable | Typical local value | Why |
| -------- | ------------------- | --- |
| `EUT` | `staging` (default) | Target console (`production` / `local` also supported) |
| `WORKERS` | `2` or `50%` | Lower on a laptop to reduce flakiness / load |
| `BROWSER` | `chromium` | |
| `SHARED_DIR` | `/tmp/qe-shared` | Keep the working env copy + state file inspectable |
| `PLAYWRIGHT_TRACE` | `on` when debugging | Heavier artifacts under `playwright-artifacts/` |
| `FAIL_ON_CLEANUP` | `true` (default) | Set `false` if AWS cleanup is flaky and you prefer green CI for passing tests |

### After the run

1. Check the **Executor summary** (Playwright pass/fail + cleanup status).
2. Open `playwright-artifacts/` (HTML report, traces, screenshots).
3. Inspect the state file: `cat /tmp/qe-shared/.playwright-executor-state.json | jq .`
4. If cleanup failed, tear down with [Cleanup leftovers](#cleanup-leftovers) using the VPC name/region from the state file.

### Prow / CI shape

```bash
CREDENTIALS_DIR=/var/run/secrets/uhc-portal-playwright \
  ./playwright/scripts/playwright-qe-executor.sh
```

Prow supplies credentials and usually `ARTIFACT_DIR`. Defaults already match the CI tag mix.

---

## Cleanup leftovers

Use when a previous run left AWS/GCP resources (hard kill, OOM, or failed teardown). Call the helpers directly — starting the executor again would create a new VPC and run tests.

> [!IMPORTANT]
> The helpers need ambient CLI credentials — `PLAYWRIGHT_ENV_FILE` does **not** authenticate them.
> Export `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` for AWS, and run `gcloud auth activate-service-account` for GCP before the cleanup command.
> Always pass `--skip-env-update` to prevent the helper from rewriting your input JSON.

```bash
# AWS — export AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY first
PLAYWRIGHT_ENV_FILE=playwright.env.json \
  ./qe-helper-scripts/create-aws-infrastructure.sh \
  --cleanup --skip-env-update --region us-west-2 \
  --vpc-name playwright-ocmui-local-<build-id>

# GCP — gcloud auth activate-service-account first
PLAYWRIGHT_ENV_FILE=playwright.env.json \
  ./qe-helper-scripts/create-gcp-infrastructure.sh \
  --cleanup --skip-env-update --project ocm-ui-dev \
  --region asia-south2 \
  --vpc-name ocmui-gcp-local-<build-id>
```

GCP `--cleanup` removes networking only. Managed KMS (`playwright-osd-keyring` / `playwright-osd-key` / `playwright-osd-sa`) is reused across runs on purpose.

> [!NOTE]
> ROSA OCM and account roles created by the executor are **not** removed during cleanup.
> Check ownership before removing them manually (`rosa list ocm-roles`, `rosa list account-roles`).

You can also read the state file from a previous run to get the exact names:
```bash
cat /tmp/qe-shared/.playwright-executor-state.json | jq .
```

---

## Configuration reference

### Cloud

| Variable | Default | Purpose |
| -------- | ------- | ------- |
| `SETUP_AWS_CLOUD` | `true` | Ephemeral AWS VPC |
| `SETUP_GCP_CLOUD` | `false` | Ephemeral GCP VPC + KMS |
| `SETUP_ROSA_ROLES` | follows AWS | OCM + account roles (not user roles) |
| `STRIP_STATIC_INFRA` | on when either cloud setup is on | Strip static AWS/GCP infra keys from the working env |
| `SKIP_SQS_QUEUE` / `SKIP_S3_BUCKET` | `false` | Skip those AWS side resources |
| `SKIP_CAPACITY_RESERVATION` | `false` | Skip targeted EC2 capacity reservation |
| `FAIL_ON_CLEANUP` | `true` | Fail the job when cleanup fails but tests pass. Set `false` for flaky teardown. |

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
| `TEST_ARGS` | `playwright/e2e --grep ${GREP_TAGS}` | Full Playwright args (parsed safely via xargs) |
| `BROWSER` | `chromium` | |
| `WORKERS` | `50%` | Count or `%` of CPUs |
| `PLAYWRIGHT_TRACE` | `off` | |
| `VERSION` | — | `rosa create account-roles --version` |

### Naming & CI

| Variable | Default | Purpose |
| -------- | ------- | ------- |
| `BUILD_IDENTIFIER` | Prow id / `local-<timestamp>` | Resource name suffix |
| `VPC_NAME` / `REGION` | derived | AWS |
| `GCP_VPC_NAME` / `GCP_REGION` | derived / `asia-south2` | GCP (does not inherit AWS `REGION`) |
| `SHARED_DIR` | — | Working-env + state file home |
| `ARTIFACT_DIR` | — | Copy Playwright results for Prow |
| `CLI_TIMEOUT_SECS` | `120` | Short CLI calls |
| `INFRA_TIMEOUT_SECS` | `1200` | AWS/GCP helpers |

---

## Troubleshooting

| Symptom | Fix |
| ------- | --- |
| `Executable doesn't exist ... chromium_headless_shell-…` | `npx playwright install` |
| Missing AWS keys during setup | Complete `ENV_FILE` / vault mount |
| `selectVPC: vpcName is undefined` / empty `QE_INFRA_REGIONS` | Enable `SETUP_AWS_CLOUD=true`, or provide static infra when cloud setup is off |
| `InsufficientInstanceCapacity` | Retry, change AZ/region, or `SKIP_CAPACITY_RESERVATION=true` |
| `Cloud cleanup: FAILED` | Use helper `--cleanup` with name/region from the state file |
| SSO stuck on authenticate | Check `TEST_WITHQUOTA_*`; try headed debugging |
| Partial create then abort | Tear down with helpers using names from state file or logs |
| Green tests + red CI | `FAIL_ON_CLEANUP=true` (default) fails the job on cleanup errors. Set `false` to suppress. |

Working copy notes: helpers run with `--skip-env-update` during cleanup so the discarded work file is not rewritten. Credentials are scrubbed to a separate `.scrubbed.json` file — the original env is never overwritten.

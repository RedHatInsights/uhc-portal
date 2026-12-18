# Run E2E in Container

Local wrapper that builds the CI Playwright image and runs tests inside it (CI parity on a laptop).

CI itself does **not** use this script — Prow calls [`playwright-qe-executor.sh`](./playwright-qe-executor.md) directly.

```
run-e2e-in-container.sh   (host: build image, mounts, env)
  └─ container
       SETUP_AWS_CLOUD / SETUP_GCP_CLOUD on  → playwright-qe-executor.sh
       both off                              → npx playwright test
```

Related: [executor docs](./playwright-qe-executor.md) · [test-writing guidelines](./Playwright-e2e-test-automation-guidelines.md) · [env file](../playwright/README.md#configuration-files)

---

## Prerequisites

- Podman or Docker (Podman preferred)
- `Dockerfile.playwright` at the repo root (or `BUILD=false` with an existing image)
- `playwright.env.json` with SSO credentials; add AWS/ROSA/GCP keys when enabling cloud setup

> [!NOTE]
> This wrapper defaults `SETUP_AWS_CLOUD=false`. The host executor defaults it to `true`. Set the flag explicitly when comparing the two.

---

## Workflow

1. Resolve `ENV_FILE` to an absolute path (required for Podman bind mounts).
2. Optionally build `uhc-portal-playwright:local` for the host arch.
3. Start the container with credentials + artifact mounts.
4. **Playwright-only** (default): `npx playwright test` with `TEST_ARGS` parsed safely via `xargs`.
5. **Cloud pipeline**: entrypoint is the executor (create → tests → cleanup).

Artifacts land in `playwright-artifacts/container/` (or `ARTIFACT_DIR`).

### Container runtime details

- **`--security-opt=no-new-privileges`** — prevents privilege escalation inside the container.
- **Rootless Podman on Linux** — `--userns=keep-id` maps the host UID 1:1 so the container user can read `:ro` bind mounts. Applied automatically when running Podman on Linux.
- **Platform** — defaults to the host architecture (native on Apple Silicon). Override with `PLATFORM=linux/amd64` for qemu emulation (slower).

---

## How to test

All commands from the repo root.

### Quick paths

```bash
# Tests only (default — no cloud infra)
./playwright/scripts/run-e2e-in-container.sh

# Ephemeral AWS + ROSA roles + tests + teardown
SETUP_AWS_CLOUD=true ./playwright/scripts/run-e2e-in-container.sh

# Skip image rebuild
BUILD=false ./playwright/scripts/run-e2e-in-container.sh
```

### Choose a suite

| Goal | Command |
| --- | --- |
| All e2e under `playwright/e2e` | `./playwright/scripts/run-e2e-in-container.sh` |
| `@smoke` | `GREP_TAGS='@smoke' ./playwright/scripts/run-e2e-in-container.sh` |
| `@ci` | `GREP_TAGS='@ci' ./playwright/scripts/run-e2e-in-container.sh` |
| Wizard validation + cloud | `SETUP_AWS_CLOUD=true SETUP_GCP_CLOUD=true SKIP_CAPACITY_RESERVATION=true GREP_TAGS='@wizard-validation' ./playwright/scripts/run-e2e-in-container.sh` |
| One folder | `TEST_ARGS='playwright/e2e/rosa --grep "@smoke"' ./playwright/scripts/run-e2e-in-container.sh` |
| Staging vs local console | `EUT=staging …` or `EUT=local …` |

> [!TIP]
> `TEST_ARGS` is parsed safely via `xargs` — quoted arguments with spaces (e.g. `--grep "Create ROSA cluster"`) are preserved correctly in both the executor and Playwright-only paths.

### Cloud vs no-cloud

| Mode | When to use |
| --- | --- |
| Default (`SETUP_AWS_CLOUD=false`) | Static infra already in env, or suites that do not need a VPC |
| `SETUP_AWS_CLOUD=true` | Local equivalent of CI ephemeral VPC + optional ROSA roles |
| `SETUP_GCP_CLOUD=true` | OSD GCP / wizard paths that need ephemeral GCP networking |

Cleanup-only is **not** available from this wrapper. Use the helper `--cleanup` commands in the [executor cleanup section](./playwright-qe-executor.md#cleanup-leftovers).

### GCP region independence

AWS and GCP use separate region variables (`REGION` / `AWS_REGION` for AWS, `GCP_REGION` for GCP).
Setting `REGION=us-west-2` does **not** affect GCP — it defaults to `asia-south2` independently.

---

## Configuration

| Variable | Default | Notes |
| -------- | ------- | ----- |
| `ENV_FILE` | `./playwright.env.json` | Use an absolute path under Podman |
| `BUILD` | `true` | `false` reuses an existing image |
| `IMAGE_NAME` | `uhc-portal-playwright:local` | |
| `PLATFORM` | host arch | Prefer native on Apple Silicon; `linux/amd64` under qemu is slow |
| `CONTAINER_ENGINE` | podman → docker | |
| `ARTIFACT_DIR` | `./playwright-artifacts/container` | |
| `EUT` | `staging` | `staging` \| `production` \| `local` |
| `BROWSER` | `chromium` | |
| `WORKERS` | `2` | |
| `TEST_ARGS` | `playwright/e2e` | Full Playwright args (parsed via xargs) |
| `GREP_TAGS` | _(empty)_ | Adds `--grep` to default `TEST_ARGS` |

Cloud toggles (passed through to the executor; case-insensitive booleans):

| Variable | Default | Notes |
| -------- | ------- | ----- |
| `SETUP_AWS_CLOUD` | `false` | Alias: `SETUP_CLOUD` when unset |
| `SETUP_GCP_CLOUD` | `false` | |
| `SETUP_ROSA_ROLES` | follows AWS | Only defaulted — explicit setting is respected even without cloud setup |
| `GCP_REGION` | `asia-south2` | Independent of AWS `REGION` |
| `SKIP_SQS_QUEUE` / `SKIP_S3_BUCKET` | `false` | |
| `SKIP_CAPACITY_RESERVATION` | `false` | |
| `FAIL_ON_CLEANUP` | `true` | Fail on cleanup errors; set `false` for flaky teardown |

Executor-only knobs (`SHARED_DIR`, timeouts, naming) are documented in [`playwright-qe-executor.md`](./playwright-qe-executor.md).

---

## Troubleshooting

| Symptom | Fix |
| ------- | --- |
| `Dockerfile.playwright: no such file` | Merge it, reuse an image (`BUILD=false`), or use the [host executor](./playwright-qe-executor.md) |
| `missing env file` | Create `playwright.env.json` or set absolute `ENV_FILE` |
| `QE_AWS_ACCESS_KEY_ID ... missing` | Incomplete env / scrubbed copy — use the original `.json`, not `.scrubbed.json` |
| `AWS STS check failed` | Bad keys, or qemu networking — prefer native `PLATFORM` |
| SSO stuck on authenticate | Check `TEST_WITHQUOTA_*` |
| Slow/flaky on Mac | Do not force `PLATFORM=linux/amd64` on Apple Silicon |
| Stale CLIs in the image | `BUILD=true` |
| `permission denied` on bind mount (Linux) | Rootless Podman UID mismatch — `--userns=keep-id` is applied automatically; check `CONTAINER_ENGINE=podman` is detected |
| Green tests + red CI | `FAIL_ON_CLEANUP=true` (default) — set `false` to suppress cleanup-only failure |

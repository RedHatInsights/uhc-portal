#!/usr/bin/env bash
# Playwright QE executor — thin orchestrator.
#
# Flow: prepare env → (AWS / ROSA / GCP setup) → Playwright → cleanup
#
# All phases run as subprocesses (no sourcing asymmetry). State is shared
# via a JSON state file + exported env vars. The EXIT trap guarantees
# cleanup runs even if setup dies mid-flight (e.g. VPC half-created).
#
# FAIL_ON_CLEANUP (default: true) — when cleanup fails but tests pass, the
# job exits non-zero. Set to false if AWS cleanup is flaky and you prefer
# green CI for passing tests. Leaked resources still produce error logs.
set -euo pipefail

SCRIPTS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "${SCRIPTS_DIR}/playwright-lib.sh"

# ── Env defaults ─────────────────────────────────────────────────────────────
if [[ -z "${SETUP_AWS_CLOUD+x}" && -n "${SETUP_CLOUD+x}" ]]; then
  SETUP_AWS_CLOUD="${SETUP_CLOUD}"
fi

SETUP_AWS_CLOUD="$(normalize_bool "${SETUP_AWS_CLOUD:-true}")"
SETUP_GCP_CLOUD="$(normalize_bool "${SETUP_GCP_CLOUD:-false}")"
SETUP_ROSA_ROLES="$(normalize_bool "${SETUP_ROSA_ROLES:-${SETUP_AWS_CLOUD}}")"
_default_strip=false
[[ "${SETUP_AWS_CLOUD}" == "true" || "${SETUP_GCP_CLOUD}" == "true" ]] && _default_strip=true
STRIP_STATIC_INFRA="$(normalize_bool "${STRIP_STATIC_INFRA:-${_default_strip}}")"
SKIP_SQS_QUEUE="$(normalize_bool "${SKIP_SQS_QUEUE:-false}")"
SKIP_S3_BUCKET="$(normalize_bool "${SKIP_S3_BUCKET:-false}")"
SKIP_CAPACITY_RESERVATION="$(normalize_bool "${SKIP_CAPACITY_RESERVATION:-false}")"
FAIL_ON_CLEANUP="$(normalize_bool "${FAIL_ON_CLEANUP:-true}")"
EUT="${EUT:-staging}"
BROWSER="${BROWSER:-chromium}"
WORKERS="${WORKERS:-50%}"
PLAYWRIGHT_TRACE="${PLAYWRIGHT_TRACE:-off}"
# GREP_TAGS is a Playwright --grep regex (| = regex alternation, not a shell pipe).
GREP_TAGS="${GREP_TAGS:-@ci|@smoke|@wizard-validation}"
TEST_ARGS="${TEST_ARGS:-playwright/e2e --grep ${GREP_TAGS}}"
VERSION="${VERSION:-}"
CREDENTIALS_DIR="${CREDENTIALS_DIR:-/var/run/secrets/uhc-portal-playwright}"
BUILD_IDENTIFIER="${BUILD_IDENTIFIER:-${PROW_JOB_ID:-${BUILD_ID:-local-$(date +%s)}}}"
CLI_TIMEOUT_SECS="${CLI_TIMEOUT_SECS:-120}"
INFRA_TIMEOUT_SECS="${INFRA_TIMEOUT_SECS:-1200}"

if [[ -n "${SHARED_DIR:-}" ]]; then mkdir -p "${SHARED_DIR}"; fi

if [[ -n "${EXECUTOR_MODE:-}" ]]; then
  err "EXECUTOR_MODE is no longer supported."
  err "For cleanup-only: ./qe-helper-scripts/create-aws-infrastructure.sh --cleanup --region REGION --vpc-name NAME"
  exit 1
fi

export CI=true BROWSER PLAYWRIGHT_TRACE
[[ "${EUT}" == "local" ]] && export NODE_TLS_REJECT_UNAUTHORIZED="${NODE_TLS_REJECT_UNAUTHORIZED:-0}"

# Set up state directory before any phase runs.
# All phases are subprocesses — they share state via this dir + exported vars.
if [[ -n "${SHARED_DIR:-}" ]]; then
  PLAYWRIGHT_STATE_DIR="${SHARED_DIR}"
else
  _env_workdir="$(mktemp -d "${TMPDIR:-/tmp}/playwright-qe-env.XXXXXX")"
  PLAYWRIGHT_STATE_DIR="${_env_workdir}"
fi

export SETUP_AWS_CLOUD SETUP_GCP_CLOUD SETUP_ROSA_ROLES STRIP_STATIC_INFRA
export SKIP_SQS_QUEUE SKIP_S3_BUCKET SKIP_CAPACITY_RESERVATION FAIL_ON_CLEANUP
export EUT VERSION CREDENTIALS_DIR BUILD_IDENTIFIER CLI_TIMEOUT_SECS INFRA_TIMEOUT_SECS
export TEST_ARGS BROWSER WORKERS GREP_TAGS
export PLAYWRIGHT_STATE_DIR

# ── Cleanup guarantee (EXIT trap) ────────────────────────────────────────────
_cleanup_rc=0
_cleanup_ran=false
_ensure_cleanup() {
  local exit_rc=$?
  [[ "${_cleanup_ran}" == true ]] && return
  _cleanup_ran=true
  if [[ ${exit_rc} -ne 0 ]]; then
    err "Executor exiting with code ${exit_rc} — running cleanup..."
  fi
  set +e
  "${SCRIPTS_DIR}/playwright-cleanup.sh"
  _cleanup_rc=$?
  set -e
}
trap _ensure_cleanup EXIT

# ── Main ─────────────────────────────────────────────────────────────────────
log "Playwright QE executor (AWS=${SETUP_AWS_CLOUD}, GCP=${SETUP_GCP_CLOUD}, ROSA=${SETUP_ROSA_ROLES}, EUT=${EUT}, BUILD=${BUILD_IDENTIFIER})"

# Phase 1: prepare env (subprocess — writes ENV_DEST to state file).
"${SCRIPTS_DIR}/playwright-prepare-env.sh"
ENV_DEST="$(state_get ENV_DEST)"
export ENV_DEST PLAYWRIGHT_ENV_FILE="${ENV_DEST}"

# Phase 2: cloud setup. If set -e kills us here, the EXIT trap runs cleanup.
[[ "${SETUP_AWS_CLOUD}" == "true" || "${SETUP_ROSA_ROLES}" == "true" ]] && \
  "${SCRIPTS_DIR}/playwright-setup-aws.sh"
[[ "${SETUP_GCP_CLOUD}" == "true" ]] && \
  "${SCRIPTS_DIR}/playwright-setup-gcp.sh"

# Phase 3: tests (captures its own exit code, always copies artifacts).
set +e
"${SCRIPTS_DIR}/playwright-run-tests.sh"
test_rc=$?
set -e

# Phase 4: cleanup (normal path; flag prevents the EXIT trap from repeating).
_cleanup_ran=true
set +e
"${SCRIPTS_DIR}/playwright-cleanup.sh"
_cleanup_rc=$?
set -e

# Phase 5: temp workdir removal.
if [[ -n "${_env_workdir:-}" && -d "${_env_workdir}" ]]; then
  rm -rf "${_env_workdir}"
fi

# ── Summary ──────────────────────────────────────────────────────────────────
printf '\n==> Executor summary\n' >&2
if [[ "${test_rc}" -eq 0 ]]; then
  log "Playwright: passed"
else
  err "Playwright: FAILED (exit ${test_rc})"
fi
[[ "${_cleanup_rc}" -ne 0 ]] && err "Cloud cleanup: FAILED — see errors above."

# Write machine-readable cleanup status for external monitors / dashboards.
if [[ -n "${ARTIFACT_DIR:-}" ]]; then
  mkdir -p "${ARTIFACT_DIR}"
  cat > "${ARTIFACT_DIR}/cleanup-status.json" <<EOF
{
  "test_exit_code": ${test_rc},
  "cleanup_exit_code": ${_cleanup_rc},
  "cleanup_ok": $([ "${_cleanup_rc}" -eq 0 ] && echo true || echo false),
  "fail_on_cleanup": ${FAIL_ON_CLEANUP},
  "timestamp": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
}
EOF
fi

if [[ "${_cleanup_rc}" -ne 0 && "${test_rc}" -eq 0 ]]; then
  if [[ "${FAIL_ON_CLEANUP}" == "true" ]]; then
    err "Failing job on cleanup error (FAIL_ON_CLEANUP=true). Set FAIL_ON_CLEANUP=false to suppress."
    exit "${_cleanup_rc}"
  else
    warn "Cleanup failed but FAIL_ON_CLEANUP=false — reporting test result only."
    warn "Leaked resources: check cleanup-status.json in ARTIFACT_DIR."
    exit 2
  fi
fi
exit "${test_rc}"

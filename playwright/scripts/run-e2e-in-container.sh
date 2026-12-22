#!/usr/bin/env bash
# Build (optional) and run Playwright E2E suites in the CI container.
# Local host wrapper only — not used by Prow. See docs/run-e2e-in-container.md.
#
# By default runs ALL test suites under playwright/e2e (rosa, rosa-hosted,
# osd-aws, osd-gcp, clusters, access-control, downloads, etc.).
# Narrow the scope by overriding TEST_ARGS or GREP_TAGS.
#
# Modes:
#   Default (no cloud): mount env read-only, run Playwright only.
#   SETUP_AWS_CLOUD=true:   ephemeral VPC + optional ROSA roles + test + cleanup
#                           via playwright-qe-executor.sh.
#
# Architecture:
#   Defaults to the host arch (linux/arm64 on Apple Silicon, linux/amd64 on Intel/CI).
#   Override with PLATFORM=linux/amd64 or PLATFORM=linux/arm64.
#
# Examples:
#   ./playwright/scripts/run-e2e-in-container.sh
#   SETUP_AWS_CLOUD=true ./playwright/scripts/run-e2e-in-container.sh
#   TEST_ARGS='playwright/e2e/rosa --grep "@smoke"' ./playwright/scripts/run-e2e-in-container.sh
#   PLATFORM=linux/amd64 BUILD=true ./playwright/scripts/run-e2e-in-container.sh
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "${ROOT_DIR}"

log()  { printf '==> %s\n' "$*"; }
warn() { printf 'WARNING: %s\n' "$*" >&2; }
err()  { printf 'ERROR: %s\n' "$*" >&2; }

normalize_bool() {
  case "$(printf '%s' "${1:-}" | tr '[:upper:]' '[:lower:]')" in
    true|1|yes|y) printf 'true\n' ;;
    *) printf 'false\n' ;;
  esac
}

# ── Configuration ────────────────────────────────────────────────────────────
IMAGE_NAME="${IMAGE_NAME:-uhc-portal-playwright:local}"
ENV_FILE="${ENV_FILE:-${ROOT_DIR}/playwright.env.json}"
WORKERS="${WORKERS:-2}"

# SETUP_CLOUD was renamed to SETUP_AWS_CLOUD; accept the old name as a fallback.
if [[ -z "${SETUP_AWS_CLOUD+x}" && -n "${SETUP_CLOUD+x}" ]]; then
  SETUP_AWS_CLOUD="${SETUP_CLOUD}"
fi

SETUP_AWS_CLOUD="$(normalize_bool "${SETUP_AWS_CLOUD:-false}")"
SETUP_GCP_CLOUD="$(normalize_bool "${SETUP_GCP_CLOUD:-false}")"

# Only default SETUP_ROSA_ROLES when the user didn't set it explicitly.
# ROSA roles are IAM resources — they don't require a VPC.
if [[ -z "${SETUP_ROSA_ROLES+x}" ]]; then
  SETUP_ROSA_ROLES="${SETUP_AWS_CLOUD}"
else
  SETUP_ROSA_ROLES="$(normalize_bool "${SETUP_ROSA_ROLES}")"
fi

SKIP_SQS_QUEUE="$(normalize_bool "${SKIP_SQS_QUEUE:-false}")"
SKIP_S3_BUCKET="$(normalize_bool "${SKIP_S3_BUCKET:-false}")"
SKIP_CAPACITY_RESERVATION="$(normalize_bool "${SKIP_CAPACITY_RESERVATION:-false}")"
BUILD="$(normalize_bool "${BUILD:-true}")"
EUT="${EUT:-staging}"
GREP_TAGS="${GREP_TAGS:-}"
BROWSER="${BROWSER:-chromium}"

# Default: all tests under playwright/e2e. Set GREP_TAGS or override TEST_ARGS.
if [[ -n "${GREP_TAGS}" ]]; then
  TEST_ARGS="${TEST_ARGS:-playwright/e2e --grep \"${GREP_TAGS}\"}"
else
  TEST_ARGS="${TEST_ARGS:-playwright/e2e}"
fi

# Resolve EUT → BASE_URL for both paths (executor writes it into the env JSON,
# but the Playwright-only path needs it as a container env var).
case "${EUT}" in
  production) _EUT_BASE_URL="https://console.redhat.com/openshift/" ;;
  local)      _EUT_BASE_URL="https://prod.foo.redhat.com:1337/openshift/" ;;
  staging|*)  _EUT_BASE_URL="https://console.dev.redhat.com/openshift/" ;;
esac
BASE_URL="${BASE_URL:-${_EUT_BASE_URL}}"

# Host-native platform by default (multi-arch Dockerfile).
#
# Do NOT trust bare `uname -m` alone on macOS: Intel Homebrew bash
# (/usr/local/bin/bash) under Rosetta reports x86_64 even on Apple Silicon,
# which incorrectly forces linux/amd64 (qemu) builds. Prefer hw.optional.arm64.
normalize_platform() {
  case "$(printf '%s' "${1:-}" | tr '[:upper:]' '[:lower:]')" in
    arm64|aarch64|linux/arm64|linux/arm64/*) printf 'linux/arm64\n' ;;
    amd64|x86_64|x64|linux/amd64|linux/amd64/*) printf 'linux/amd64\n' ;;
    *) printf '%s\n' "$1" ;;
  esac
}

detect_host_platform() {
  local machine
  machine="$(uname -m)"
  if [[ "$(uname -s)" == "Darwin" ]]; then
    # Apple Silicon under Rosetta Intel bash: uname -m is x86_64. Prefer
    # hw.optional.arm64, then `arch -arm64` (works when sysctl is blocked).
    if [[ "$(sysctl -n hw.optional.arm64 2>/dev/null || true)" == "1" ]] \
      || arch -arm64 true >/dev/null 2>&1; then
      machine=arm64
    fi
  fi
  case "${machine}" in
    arm64|aarch64) printf 'linux/arm64\n' ;;
    *) printf 'linux/amd64\n' ;;
  esac
}

HOST_PLATFORM="$(detect_host_platform)"
if [[ -z "${PLATFORM:-}" ]]; then
  PLATFORM="${HOST_PLATFORM}"
else
  PLATFORM="$(normalize_platform "${PLATFORM}")"
fi
# Derive GOARCH-style TARGETARCH for Dockerfile CLI installs (Podman does not
# always inject automatic TARGETARCH the way BuildKit does).
TARGETARCH="${TARGETARCH:-${PLATFORM##*/}}"
if [[ "${PLATFORM}" != "${HOST_PLATFORM}" ]]; then
  warn "PLATFORM=${PLATFORM} differs from host (${HOST_PLATFORM}); cross-arch builds need qemu and are slow"
fi

# Absolute host paths required for -v mounts: Podman treats a bare filename
# as a named volume, not a bind mount.
if [[ "${ENV_FILE}" != /* ]]; then
  ENV_FILE="${ROOT_DIR}/${ENV_FILE#./}"
fi
if [[ ! -f "${ENV_FILE}" ]]; then
  err "Missing env file: ${ENV_FILE}"
  err "Create playwright.env.json (or set ENV_FILE=...) with SSO/AWS keys."
  exit 1
fi

# ── Container engine detection ───────────────────────────────────────────────
CONTAINER_ENGINE="${CONTAINER_ENGINE:-}"
if [[ -z "${CONTAINER_ENGINE}" ]]; then
  if command -v podman >/dev/null 2>&1; then
    CONTAINER_ENGINE=podman
  else
    CONTAINER_ENGINE=docker
  fi
fi

# ── Build ────────────────────────────────────────────────────────────────────
if [[ "${BUILD}" == "true" ]]; then
  log "Building ${IMAGE_NAME} (${PLATFORM}, TARGETARCH=${TARGETARCH}) with ${CONTAINER_ENGINE}"
  BUILD_ARGS=(
    --platform "${PLATFORM}"
    --build-arg "TARGETARCH=${TARGETARCH}"
    -f Dockerfile.playwright
    -t "${IMAGE_NAME}"
  )
  # --ignorefile is Podman-only; Docker reads .dockerignore automatically.
  if [[ "${CONTAINER_ENGINE}" == "podman" ]]; then
    BUILD_ARGS+=(--ignorefile .dockerignore)
  fi
  ${CONTAINER_ENGINE} build "${BUILD_ARGS[@]}" .
fi

# ── Artifact directory ───────────────────────────────────────────────────────
ARTIFACT_DIR="${ARTIFACT_DIR:-${ROOT_DIR}/playwright-artifacts/container}"
if [[ "${ARTIFACT_DIR}" != /* ]]; then
  ARTIFACT_DIR="${ROOT_DIR}/${ARTIFACT_DIR#./}"
fi
mkdir -p "${ARTIFACT_DIR}"

# ── Run arguments ────────────────────────────────────────────────────────────
log "Running Playwright in container"
log "  PLATFORM=${PLATFORM} (host=${HOST_PLATFORM}) ENGINE=${CONTAINER_ENGINE}"
log "  SETUP_AWS_CLOUD=${SETUP_AWS_CLOUD} SETUP_GCP_CLOUD=${SETUP_GCP_CLOUD} SETUP_ROSA_ROLES=${SETUP_ROSA_ROLES}"
log "  EUT=${EUT} BASE_URL=${BASE_URL}"
log "  TEST_ARGS=${TEST_ARGS}"
log "  WORKERS=${WORKERS}"

RUN_ARGS=(
  --rm
  --security-opt=no-new-privileges
  --platform "${PLATFORM}"
  -e CI=true
  -e "BROWSER=${BROWSER}"
  -e "WORKERS=${WORKERS}"
  -e "EUT=${EUT}"
  -e "BASE_URL=${BASE_URL}"
  -e "GREP_TAGS=${GREP_TAGS}"
  -e "TEST_ARGS=${TEST_ARGS}"
  -e "SETUP_AWS_CLOUD=${SETUP_AWS_CLOUD}"
  -e "SETUP_GCP_CLOUD=${SETUP_GCP_CLOUD}"
  -e "SETUP_ROSA_ROLES=${SETUP_ROSA_ROLES}"
  -e "SKIP_SQS_QUEUE=${SKIP_SQS_QUEUE}"
  -e "SKIP_S3_BUCKET=${SKIP_S3_BUCKET}"
  -e "SKIP_CAPACITY_RESERVATION=${SKIP_CAPACITY_RESERVATION}"
  -e "FAIL_ON_CLEANUP=${FAIL_ON_CLEANUP:-true}"
  -e "EXECUTOR_MODE=${EXECUTOR_MODE:-}"
  -e PLAYWRIGHT_ENV_SOURCE=/secrets/playwright.env.json
  -e ARTIFACT_DIR=/app/playwright-artifacts
  -v "${ENV_FILE}:/secrets/playwright.env.json:ro,Z"
  -v "${ARTIFACT_DIR}:/app/playwright-artifacts:Z"
)

# Rootless Podman on Linux: UID mapping can prevent the container user from
# reading :ro bind mounts. --userns=keep-id maps the host UID 1:1.
if [[ "$(uname)" == "Linux" && "${CONTAINER_ENGINE}" == "podman" ]]; then
  RUN_ARGS+=(--userns=keep-id)
fi

# GCP-specific env vars — use GCP_REGION, not REGION, to avoid bleeding
# AWS region defaults into GCP.
if [[ "${SETUP_GCP_CLOUD}" == "true" ]]; then
  RUN_ARGS+=(
    -e "GCP_VPC_NAME=${GCP_VPC_NAME:-}"
    -e "GCP_REGION=${GCP_REGION:-asia-south2}"
    -e "GCP_KEY_RING_NAME=${GCP_KEY_RING_NAME:-}"
    -e "GCP_KEY_NAME=${GCP_KEY_NAME:-}"
    -e "GCP_KMS_SA_ID=${GCP_KMS_SA_ID:-}"
  )
fi

# Only disable TLS verification for local dev (self-signed certs).
if [[ "${EUT}" == "local" ]]; then
  RUN_ARGS+=(-e NODE_TLS_REJECT_UNAUTHORIZED=0)
fi

# ── Run ──────────────────────────────────────────────────────────────────────
if [[ "${SETUP_AWS_CLOUD}" == "true" || "${SETUP_GCP_CLOUD}" == "true" || "${SETUP_ROSA_ROLES}" == "true" ]]; then
  # Cloud mode: run the full executor (setup → test → cleanup).
  ${CONTAINER_ENGINE} run "${RUN_ARGS[@]}" \
    --entrypoint /app/playwright/scripts/playwright-qe-executor.sh \
    "${IMAGE_NAME}"
else
  # Playwright-only: skip cloud setup/cleanup.
  # Parse TEST_ARGS safely via xargs (preserves quoted arguments with spaces).
  local_test_args=()
  while IFS= read -r -d '' arg; do
    local_test_args+=("${arg}")
  done < <(printf '%s' "${TEST_ARGS}" | xargs printf '%s\0')

  ${CONTAINER_ENGINE} run "${RUN_ARGS[@]}" \
    -e SETUP_AWS_CLOUD=false \
    -e SETUP_GCP_CLOUD=false \
    -e SETUP_ROSA_ROLES=false \
    -v "${ENV_FILE}:/app/playwright.env.json:ro,Z" \
    --entrypoint npx \
    "${IMAGE_NAME}" \
    playwright test \
    "${local_test_args[@]}" \
    "--project=${BROWSER}" \
    "--workers=${WORKERS}"
fi

#!/usr/bin/env bash
# playwright-setup-gcp.sh — authenticate gcloud, then delegate to create-gcp-infrastructure.sh.
#
# The heavy lifting (VPC, subnets, Cloud NAT, PSC, KMS, service accounts)
# is handled by qe-helper-scripts/create-gcp-infrastructure.sh (1602 lines).
# This script's only responsibilities:
#   - gcloud CLI authentication (activate-service-account)
#   - Exporting PLAYWRIGHT_ENV_FILE to the working copy path
#   - Recording state so cleanup.sh knows what to tear down
#   - Merging resolved KMS identity back to ENV_DEST

source "$(dirname "${BASH_SOURCE[0]}")/playwright-lib.sh"

# Prefer PLAYWRIGHT_ENV_FILE when set (parallel AWS+GCP uses per-cloud copies).
# Falling back to ENV_DEST first would ignore those copies and race on the
# shared working env, then the orchestrator merge would wipe QE_INFRA_*.
if [[ -n "${PLAYWRIGHT_ENV_FILE:-}" ]]; then
  ENV_DEST="${PLAYWRIGHT_ENV_FILE}"
elif [[ -z "${ENV_DEST:-}" ]]; then
  err "ENV_DEST / PLAYWRIGHT_ENV_FILE not set — cannot locate working env file"
  exit 1
fi
export PLAYWRIGHT_ENV_FILE="${ENV_DEST}"
CLI_TIMEOUT_SECS="${CLI_TIMEOUT_SECS:-120}"
INFRA_TIMEOUT_SECS="${INFRA_TIMEOUT_SECS:-1200}"

# ── gcloud authentication ───────────────────────────────────────────────────
configure_gcloud() {
  command -v gcloud >/dev/null 2>&1 || { err "gcloud CLI not found"; exit 1; }

  # Reuse existing project ID if env file is gone (cleanup path).
  if [[ -n "${GCP_PROJECT_ID:-}" ]] && ! { [[ -n "${ENV_DEST:-}" && -f "${ENV_DEST}" ]]; }; then
    warn "Env file missing; reusing GCP_PROJECT_ID=${GCP_PROJECT_ID}"
    export CLOUDSDK_CORE_DISABLE_PROMPTS=1; return 0
  fi
  if [[ -z "${ENV_DEST:-}" || ! -f "${ENV_DEST}" ]]; then
    err "Cannot configure gcloud: no env file and GCP_PROJECT_ID not set"; exit 1
  fi

  local was_tracing=false; [[ $- == *x* ]] && was_tracing=true; set +x
  local sa_key_json
  sa_key_json="$(jq -r '.QE_GCP_OSDCCSADMIN_JSON // empty' "${ENV_DEST}")"
  if [[ -z "${sa_key_json}" ]]; then
    [[ "${was_tracing}" == true ]] && set -x
    err "QE_GCP_OSDCCSADMIN_JSON missing in: ${ENV_DEST}"; exit 1
  fi

  local sa_key_file; sa_key_file="$(mktemp)"; chmod 600 "${sa_key_file}"
  register_exit_cleanup "rm -f $(printf '%q' "${sa_key_file}")"
  echo "${sa_key_json}" | jq -r 'if type == "string" then fromjson else . end' > "${sa_key_file}"

  local project_id client_email
  project_id="$(jq -r '.project_id // empty' "${sa_key_file}")"
  client_email="$(jq -r '.client_email // empty' "${sa_key_file}")"
  [[ "${was_tracing}" == true ]] && set -x

  if [[ -z "${project_id}" || -z "${client_email}" ]]; then
    err "SA key missing project_id or client_email"; rm -f "${sa_key_file}"; exit 1
  fi

  GCP_PROJECT_ID="${project_id}"
  export GCP_PROJECT_ID CLOUDSDK_CORE_DISABLE_PROMPTS=1

  log "Authenticating gcloud (project=${project_id})"
  if ! with_timeout "${CLI_TIMEOUT_SECS}" gcloud auth activate-service-account "${client_email}" \
    --key-file="${sa_key_file}" --project="${project_id}"; then
    err "gcloud auth failed — aborting"; rm -f "${sa_key_file}"; exit 1
  fi
  with_timeout "${CLI_TIMEOUT_SECS}" gcloud config set project "${project_id}"
  rm -f "${sa_key_file}"

  if ! with_timeout "${CLI_TIMEOUT_SECS}" gcloud projects describe "${project_id}" >/dev/null 2>&1; then
    err "GCP project describe failed — aborting to prevent false success"; exit 1
  fi
  log "GCP authentication: OK"
}

# ── Delegate to create-gcp-infrastructure.sh ─────────────────────────────────
# VPC naming matches CI smoke (.github/workflows/e2e-smoke-playwright.yml):
#   VPC_NAME="ocmui-${{ github.run_id }}-${{ github.run_attempt }}"
# Smoke sets BUILD_IDENTIFIER=github.run_id, so locally we use BUILD_IDENTIFIER
# (or GITHUB_RUN_ID when present) plus GITHUB_RUN_ATTEMPT (default 1).
# KMS names stay fixed across builds — same as smoke (cleanup does not delete keys).
setup_gcp_resources() {
  if [[ -z "${GCP_VPC_NAME:-}" ]]; then
    local run_id="${GITHUB_RUN_ID:-${BUILD_IDENTIFIER:-}}"
    local run_attempt="${GITHUB_RUN_ATTEMPT:-1}"
    if [[ -z "${run_id}" ]]; then
      err "BUILD_IDENTIFIER (or GITHUB_RUN_ID) is required to derive GCP_VPC_NAME (or set GCP_VPC_NAME explicitly)"
      exit 1
    fi
    GCP_VPC_NAME="ocmui-${run_id}-${run_attempt}"
  fi
  GCP_VPC_NAME="$(echo "${GCP_VPC_NAME}" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9-]/-/g; s/--*/-/g; s/^-//; s/-$//' | cut -c1-50 | sed 's/-$//')"

  if [[ -z "${GCP_REGION:-}" ]]; then
    GCP_REGION="$(jq -r '.QE_GCP_REGION // "asia-south2"' "${ENV_DEST}")"
  fi

  # Read KMS defaults from env file — the helper derives them too,
  # but we need them for state recording and ENV_DEST writeback.
  # Defaults match smoke: playwright-osd-keyring / playwright-osd-key / playwright-osd-sa
  local key_ring key_name kms_sa_id
  key_ring="${GCP_KEY_RING_NAME:-$(jq -r '.QE_GCP_KEY_RING // "playwright-osd-keyring"' "${ENV_DEST}")}"
  key_name="${GCP_KEY_NAME:-$(jq -r '.QE_GCP_KEY_NAME // "playwright-osd-key"' "${ENV_DEST}")}"
  kms_sa_id="${GCP_KMS_SA_ID:-}"
  if [[ -z "${kms_sa_id}" ]]; then
    local kms_sa_email
    kms_sa_email="$(jq -r '.QE_GCP_KMS_SERVICE_ACCOUNT // empty' "${ENV_DEST}")"
    [[ -n "${kms_sa_email}" && "${kms_sa_email}" == *"@"* ]] && kms_sa_id="${kms_sa_email%%@*}"
  fi
  kms_sa_id="${kms_sa_id:-playwright-osd-sa}"
  local key_ring_location="${KEY_RING_LOCATION:-$(jq -r '.QE_GCP_KEY_RING_LOCATION // "global"' "${ENV_DEST}")}"

  local args=(
    --project "${GCP_PROJECT_ID}" --vpc-name "${GCP_VPC_NAME}" --region "${GCP_REGION}"
    --key-ring-name "${key_ring}" --key-name "${key_name}" --kms-sa-id "${kms_sa_id}"
  )

  # Record BEFORE invoking — partial failures still need cleanup.
  state_set_many \
    GCP_VPC_CREATED true GCP_VPC_NAME "${GCP_VPC_NAME}" GCP_REGION "${GCP_REGION}" \
    GCP_PROJECT_ID "${GCP_PROJECT_ID}" \
    GCP_KEY_RING_NAME "${key_ring}" GCP_KEY_NAME "${key_name}" GCP_KMS_SA_ID "${kms_sa_id}" \
    GCP_KEY_RING_LOCATION "${key_ring_location}"

  log "Creating GCP infrastructure via create-gcp-infrastructure.sh (VPC=${GCP_VPC_NAME}, region=${GCP_REGION})"
  export PLAYWRIGHT_ENV_FILE="${ENV_DEST}"
  if ! with_timeout "${INFRA_TIMEOUT_SECS}" "${ROOT_DIR}/qe-helper-scripts/create-gcp-infrastructure.sh" "${args[@]}"; then
    err "GCP infrastructure setup failed"; exit 1
  fi
  log "GCP infrastructure: ready"

  # Merge resolved KMS identity back to ENV_DEST so Playwright reads effective
  # values, not stale originals.
  if [[ -n "${ENV_DEST:-}" && -f "${ENV_DEST}" ]]; then
    local kms_sa_email_effective="${kms_sa_id}@${GCP_PROJECT_ID}.iam.gserviceaccount.com"
    secure_replace_file "${ENV_DEST}" \
      jq --arg ring "${key_ring}" --arg key "${key_name}" \
         --arg sa "${kms_sa_email_effective}" --arg loc "${key_ring_location}" \
         '. + {QE_GCP_KEY_RING: $ring, QE_GCP_KEY_NAME: $key, QE_GCP_KMS_SERVICE_ACCOUNT: $sa, QE_GCP_KEY_RING_LOCATION: $loc}' \
         "${ENV_DEST}" \
      || warn "KMS merge failed (non-fatal — state file has them)"
  fi
}

# ── Main ─────────────────────────────────────────────────────────────────────
if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  configure_gcloud
  setup_gcp_resources
fi

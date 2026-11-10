#!/usr/bin/env bash
# playwright-cleanup.sh — tear down ephemeral cloud resources.
#
# Delegates to create-aws-infrastructure.sh --cleanup and
# create-gcp-infrastructure.sh --cleanup. These helpers handle all the
# actual teardown (VPC, subnets, NAT, SQS, S3, IAM, firewall, etc.).
# This script only: authenticates the CLI, reads state, calls the helper.

source "$(dirname "${BASH_SOURCE[0]}")/playwright-lib.sh"

ENV_DEST="${ENV_DEST:-${PLAYWRIGHT_ENV_FILE:-$(state_get ENV_DEST)}}"
if [[ -z "${ENV_DEST}" ]]; then
  err "ENV_DEST is empty — cannot determine environment file for cleanup"
  exit 1
fi
export PLAYWRIGHT_ENV_FILE="${ENV_DEST}"
CLI_TIMEOUT_SECS="${CLI_TIMEOUT_SECS:-120}"
INFRA_TIMEOUT_SECS="${INFRA_TIMEOUT_SECS:-1200}"

VPC_CREATED="${VPC_CREATED:-$(state_get VPC_CREATED false)}"
# Prefer state values for VPC names — setup normalises them in its subprocess
# and records the sanitised names to state.
VPC_NAME="$(state_get VPC_NAME "${VPC_NAME:-}")"
REGION="$(state_get REGION "${REGION:-}")"
GCP_VPC_CREATED="${GCP_VPC_CREATED:-$(state_get GCP_VPC_CREATED false)}"
GCP_VPC_NAME="$(state_get GCP_VPC_NAME "${GCP_VPC_NAME:-}")"
GCP_REGION="$(state_get GCP_REGION "${GCP_REGION:-}")"
GCP_PROJECT_ID="${GCP_PROJECT_ID:-$(state_get GCP_PROJECT_ID)}"
SKIP_SQS_QUEUE="${SKIP_SQS_QUEUE:-false}"
SKIP_S3_BUCKET="${SKIP_S3_BUCKET:-false}"
SKIP_CAPACITY_RESERVATION="${SKIP_CAPACITY_RESERVATION:-false}"

# ── Lightweight AWS auth (same as setup-aws configure_aws_cli) ───────────────
_auth_aws() {
  local access_key="" secret_key=""
  local was_tracing=false; [[ $- == *x* ]] && was_tracing=true; set +x
  if [[ -n "${ENV_DEST:-}" && -f "${ENV_DEST}" ]]; then
    access_key="$(jq -r '.QE_AWS_ACCESS_KEY_ID // empty' "${ENV_DEST}")"
    secret_key="$(jq -r '.QE_AWS_ACCESS_KEY_SECRET // empty' "${ENV_DEST}")"
  fi
  # Fall back to already-exported creds.
  access_key="${access_key:-${AWS_ACCESS_KEY_ID:-}}"
  secret_key="${secret_key:-${AWS_SECRET_ACCESS_KEY:-}}"
  [[ "${was_tracing}" == true ]] && set -x

  if [[ -z "${access_key}" || -z "${secret_key}" ]]; then
    err "Cannot authenticate AWS for cleanup — no credentials available"; return 1
  fi
  export AWS_ACCESS_KEY_ID="${access_key}" AWS_SECRET_ACCESS_KEY="${secret_key}"
  export AWS_DEFAULT_REGION="${REGION}" AWS_REGION="${REGION}"
  if ! with_timeout "${CLI_TIMEOUT_SECS}" aws sts get-caller-identity >/dev/null 2>&1; then
    err "AWS STS check failed during cleanup"; return 1
  fi
}

# ── Lightweight gcloud auth (same as setup-gcp configure_gcloud) ─────────────
_auth_gcp() {
  if [[ -n "${GCP_PROJECT_ID:-}" ]] && ! { [[ -n "${ENV_DEST:-}" && -f "${ENV_DEST}" ]]; }; then
    export CLOUDSDK_CORE_DISABLE_PROMPTS=1; return 0
  fi
  [[ -n "${ENV_DEST:-}" && -f "${ENV_DEST}" ]] || { err "Cannot authenticate GCP — no env file"; return 1; }

  local was_tracing=false; [[ $- == *x* ]] && was_tracing=true; set +x
  local sa_key_json
  sa_key_json="$(jq -r '.QE_GCP_OSDCCSADMIN_JSON // empty' "${ENV_DEST}")"
  [[ "${was_tracing}" == true ]] && set -x
  [[ -z "${sa_key_json}" ]] && { err "QE_GCP_OSDCCSADMIN_JSON missing"; return 1; }

  local sa_key_file; sa_key_file="$(mktemp)"; chmod 600 "${sa_key_file}"
  register_exit_cleanup "rm -f $(printf '%q' "${sa_key_file}")"
  set +x
  echo "${sa_key_json}" | jq -r 'if type == "string" then fromjson else . end' > "${sa_key_file}"
  local project_id client_email
  project_id="$(jq -r '.project_id // empty' "${sa_key_file}")"
  client_email="$(jq -r '.client_email // empty' "${sa_key_file}")"
  [[ "${was_tracing}" == true ]] && set -x

  GCP_PROJECT_ID="${project_id}"
  export GCP_PROJECT_ID CLOUDSDK_CORE_DISABLE_PROMPTS=1
  with_timeout "${CLI_TIMEOUT_SECS}" gcloud auth activate-service-account "${client_email}" \
    --key-file="${sa_key_file}" --project="${project_id}" || { rm -f "${sa_key_file}"; return 1; }
  rm -f "${sa_key_file}"
}

# ── Cleanup via helpers ──────────────────────────────────────────────────────
cleanup_aws() {
  if [[ "${VPC_CREATED}" != "true" || -z "${VPC_NAME:-}" ]]; then
    log "Skipping AWS cleanup"; return 0
  fi
  log "AWS cleanup: VPC=${VPC_NAME}, region=${REGION}"

  # If we recorded the VPC ID at creation, verify the VPC with this name
  # is still the same one. Guards against concurrent runs with name collisions.
  local recorded_vpc_id
  recorded_vpc_id="$(state_get VPC_ID '')"
  if [[ -n "${recorded_vpc_id}" ]]; then
    local current_vpc_id=""
    current_vpc_id="$(aws ec2 describe-vpcs \
      --filters "Name=tag:Name,Values=${VPC_NAME}" \
      --query 'Vpcs[0].VpcId' --output text --region "${REGION}" 2>/dev/null || true)"
    if [[ -n "${current_vpc_id}" && "${current_vpc_id}" != "None" \
       && "${current_vpc_id}" != "${recorded_vpc_id}" ]]; then
      err "VPC ID mismatch: recorded ${recorded_vpc_id} at creation, found ${current_vpc_id} now."
      err "Refusing to delete — this may be a different VPC with the same name."
      return 1
    fi
  fi

  # Read helper-role inputs so cleanup can remove CloudWatch/AutoNode roles.
  [[ -z "${CENTRAL_LOG_ROLE_ARN:-}" && -n "${ENV_DEST:-}" && -f "${ENV_DEST}" ]] && \
    CENTRAL_LOG_ROLE_ARN="$(jq -r '.CENTRAL_LOG_ROLE_ARN // empty' "${ENV_DEST}")"
  [[ -z "${OIDC_CONFIG_ISSUER_URL:-}" && -n "${ENV_DEST:-}" && -f "${ENV_DEST}" ]] && \
    OIDC_CONFIG_ISSUER_URL="$(jq -r '.OIDC_CONFIG_ISSUER_URL // empty' "${ENV_DEST}")"
  export CENTRAL_LOG_ROLE_ARN="${CENTRAL_LOG_ROLE_ARN:-}" OIDC_CONFIG_ISSUER_URL="${OIDC_CONFIG_ISSUER_URL:-}"

  local args=(--cleanup --skip-env-update --region "${REGION}" --vpc-name "${VPC_NAME}")
  [[ "${SKIP_SQS_QUEUE}" == "true" ]] && args+=(--skip-sqs-queue)
  [[ "${SKIP_S3_BUCKET}" == "true" ]] && args+=(--skip-s3-bucket)
  [[ "${SKIP_CAPACITY_RESERVATION}" == "true" ]] && args+=(--skip-capacity-reservation)

  if ! with_timeout "${INFRA_TIMEOUT_SECS}" "${ROOT_DIR}/qe-helper-scripts/create-aws-infrastructure.sh" "${args[@]}"; then
    err "AWS cleanup FAILED: VPC=${VPC_NAME} region=${REGION}"
    err "Manual: ./qe-helper-scripts/create-aws-infrastructure.sh --cleanup --region ${REGION} --vpc-name ${VPC_NAME}"
    return 1
  fi
  log "AWS cleanup: done"
}

cleanup_gcp() {
  if [[ "${GCP_VPC_CREATED}" != "true" || -z "${GCP_VPC_NAME:-}" ]]; then
    log "Skipping GCP cleanup"; return 0
  fi
  log "GCP cleanup: VPC=${GCP_VPC_NAME}, region=${GCP_REGION}, project=${GCP_PROJECT_ID:-unknown}"
  local args=(
    --cleanup --skip-env-update
    --project "${GCP_PROJECT_ID:-unknown}" --vpc-name "${GCP_VPC_NAME}" --region "${GCP_REGION}"
  )
  if ! with_timeout "${INFRA_TIMEOUT_SECS}" "${ROOT_DIR}/qe-helper-scripts/create-gcp-infrastructure.sh" "${args[@]}"; then
    err "GCP cleanup FAILED: VPC=${GCP_VPC_NAME} project=${GCP_PROJECT_ID:-unknown}"
    err "Manual: ./qe-helper-scripts/create-gcp-infrastructure.sh --cleanup --project ${GCP_PROJECT_ID:-unknown} --vpc-name ${GCP_VPC_NAME} --region ${GCP_REGION}"
    return 1
  fi
  log "GCP cleanup: done"
}

# ── Main ─────────────────────────────────────────────────────────────────────
if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  cleanup_failed=false
  if [[ "${VPC_CREATED}" == "true" ]]; then
    (_auth_aws && cleanup_aws) || cleanup_failed=true
  fi
  if [[ "${GCP_VPC_CREATED}" == "true" ]]; then
    (_auth_gcp && cleanup_gcp) || cleanup_failed=true
  fi
  if [[ -n "${ENV_DEST:-}" && -f "${ENV_DEST}" ]]; then
    scrub_env_file "${ENV_DEST}"
    if [[ "${ENV_DEST}" != "${ENV_SOURCE:-}" ]]; then
      rm -f "${ENV_DEST}"
      log "Removed unredacted working copy: ${ENV_DEST}"
    fi
  fi

  if [[ "${cleanup_failed}" == true ]]; then
    err "Cleanup FAILED — leaked resources require manual teardown."; exit 1
  fi
  log "Cloud cleanup: all done"
fi

#!/usr/bin/env bash
# playwright-setup-aws.sh — authenticate AWS CLI, then delegate to create-aws-infrastructure.sh.
#
# The heavy lifting (VPC, subnets, NAT, SQS, S3, IAM roles, CloudWatch, AutoNode)
# is handled by qe-helper-scripts/create-aws-infrastructure.sh (2210 lines).
# This script's only responsibilities:
#   - AWS CLI authentication (sts get-caller-identity)
#   - Exporting PLAYWRIGHT_ENV_FILE to the working copy path
#   - ROSA OCM/account role setup (rosa CLI — not in the helper)
#   - Recording state so cleanup.sh knows what to tear down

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

# ── AWS CLI authentication ───────────────────────────────────────────────────
configure_aws_cli() {
  local access_key="" secret_key="" region=""
  local was_tracing=false; [[ $- == *x* ]] && was_tracing=true; set +x

  if [[ -n "${ENV_DEST:-}" && -f "${ENV_DEST}" ]]; then
    access_key="$(jq -r '.QE_AWS_ACCESS_KEY_ID // empty' "${ENV_DEST}")"
    secret_key="$(jq -r '.QE_AWS_ACCESS_KEY_SECRET // empty' "${ENV_DEST}")"
    region="$(jq -r '.QE_AWS_REGION // "us-west-2"' "${ENV_DEST}")"
  elif [[ -n "${AWS_ACCESS_KEY_ID:-}" && -n "${AWS_SECRET_ACCESS_KEY:-}" ]]; then
    access_key="${AWS_ACCESS_KEY_ID}"; secret_key="${AWS_SECRET_ACCESS_KEY}"
    region="${REGION:-${AWS_DEFAULT_REGION:-${AWS_REGION:-us-west-2}}}"
    warn "Env file missing; using already-exported AWS credentials"
  else
    [[ "${was_tracing}" == true ]] && set -x
    err "Cannot configure AWS: no env file (${ENV_DEST:-unset}) and no exported credentials"; exit 1
  fi

  REGION="${REGION:-${region}}"
  export AWS_ACCESS_KEY_ID="${access_key}" AWS_SECRET_ACCESS_KEY="${secret_key}"
  export AWS_DEFAULT_REGION="${REGION}" AWS_REGION="${REGION}"

  if [[ -z "${access_key}" || -z "${secret_key}" ]]; then
    [[ "${was_tracing}" == true ]] && set -x
    err "AWS credentials empty"; exit 1
  fi
  [[ "${was_tracing}" == true ]] && set -x
  command -v aws >/dev/null 2>&1 || { err "aws CLI not found"; exit 1; }

  log "Verifying AWS credentials (region=${REGION})"
  if ! with_timeout "${CLI_TIMEOUT_SECS}" aws sts get-caller-identity >/dev/null 2>&1; then
    err "AWS STS check failed — aborting before creating resources"; exit 1
  fi
  log "AWS authentication: OK"
}

# ── Delegate to create-aws-infrastructure.sh ─────────────────────────────────
setup_aws_resources() {
  if [[ -z "${VPC_NAME:-}" ]]; then
    if [[ -z "${BUILD_IDENTIFIER:-}" ]]; then
      err "BUILD_IDENTIFIER is required to derive VPC_NAME (or set VPC_NAME explicitly)"
      exit 1
    fi
    VPC_NAME="ocmui-${BUILD_IDENTIFIER: -5}"
  fi
  VPC_NAME="$(echo "${VPC_NAME}" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9-]/-/g; s/--*/-/g; s/^-//; s/-$//' | cut -c1-60)"
  REGION="${REGION:-$(jq -r '.QE_AWS_REGION // "us-west-2"' "${ENV_DEST}")}"

  # Read helper-role inputs from env file (CloudWatch, AutoNode).
  [[ -z "${CENTRAL_LOG_ROLE_ARN:-}" ]] && CENTRAL_LOG_ROLE_ARN="$(jq -r '.CENTRAL_LOG_ROLE_ARN // empty' "${ENV_DEST}")"
  [[ -z "${OIDC_CONFIG_ISSUER_URL:-}" ]] && OIDC_CONFIG_ISSUER_URL="$(jq -r '.OIDC_CONFIG_ISSUER_URL // empty' "${ENV_DEST}")"
  export CENTRAL_LOG_ROLE_ARN="${CENTRAL_LOG_ROLE_ARN:-}" OIDC_CONFIG_ISSUER_URL="${OIDC_CONFIG_ISSUER_URL:-}"

  local args=(--region "${REGION}" --vpc-name "${VPC_NAME}")
  [[ "${SKIP_SQS_QUEUE}" == "true" ]] && args+=(--skip-sqs-queue)
  [[ "${SKIP_S3_BUCKET}" == "true" ]] && args+=(--skip-s3-bucket)
  [[ "${SKIP_CAPACITY_RESERVATION}" == "true" ]] && args+=(--skip-capacity-reservation)

  # Record BEFORE invoking — partial failures still need cleanup.
  state_set_many VPC_CREATED true VPC_NAME "${VPC_NAME}" REGION "${REGION}"

  log "Creating AWS infrastructure via create-aws-infrastructure.sh (VPC=${VPC_NAME}, region=${REGION})"
  export PLAYWRIGHT_ENV_FILE="${ENV_DEST}"
  if ! with_timeout "${INFRA_TIMEOUT_SECS}" "${ROOT_DIR}/qe-helper-scripts/create-aws-infrastructure.sh" "${args[@]}"; then
    err "AWS infrastructure setup failed"; exit 1
  fi
  log "AWS infrastructure: ready"

  # Record the VPC ID so cleanup can verify ownership before deleting.
  local vpc_id=""
  vpc_id="$(aws ec2 describe-vpcs \
    --filters "Name=tag:Name,Values=${VPC_NAME}" \
    --query 'Vpcs[0].VpcId' --output text --region "${REGION}" 2>/dev/null || true)"
  if [[ -n "${vpc_id}" && "${vpc_id}" != "None" ]]; then
    state_set "VPC_ID" "${vpc_id}"
    log "Recorded VPC ID: ${vpc_id}"
  else
    warn "Could not record VPC ID after creation — cleanup ownership check will be skipped"
  fi
}

# ── ROSA roles (not in the helper script) ────────────────────────────────────
setup_rosa_roles() {
  command -v rosa >/dev/null 2>&1 || { warn "rosa CLI not found; skipping"; return 0; }

  local rosa_env client_id client_secret ocm_prefix account_prefix
  [[ "${EUT}" == "production" ]] && rosa_env="production" || rosa_env="staging"

  local was_tracing=false; [[ $- == *x* ]] && was_tracing=true; set +x
  client_id="$(jq -r '.QE_ORGADMIN_CLIENT_ID // empty' "${ENV_DEST}")"
  client_secret="$(jq -r '.QE_ORGADMIN_CLIENT_SECRET // empty' "${ENV_DEST}")"
  ocm_prefix="$(jq -r '.QE_OCM_ROLE_PREFIX // "ocm-role"' "${ENV_DEST}")"
  account_prefix="$(jq -r '.QE_ACCOUNT_ROLE_PREFIX // empty' "${ENV_DEST}")"

  if [[ -z "${client_id}" || -z "${client_secret}" ]]; then
    [[ "${was_tracing}" == true ]] && set -x
    warn "QE_ORGADMIN_CLIENT_ID/SECRET missing; skipping ROSA roles"; return 0
  fi
  [[ "${was_tracing}" == true ]] && set -x

  log "ROSA login (env=${rosa_env})"
  set +x
  if with_timeout "${CLI_TIMEOUT_SECS}" rosa login \
    --client-id "${client_id}" --client-secret "${client_secret}" --env "${rosa_env}" >/dev/null 2>&1; then
    [[ "${was_tracing}" == true ]] && set -x
    log "ROSA login: OK"
  else
    [[ "${was_tracing}" == true ]] && set -x
    warn "ROSA login failed; continuing"
  fi

  # ── OCM role: use existing linked role or create a new one ──
  local linked_ocmrole=""
  linked_ocmrole="$(with_timeout "${CLI_TIMEOUT_SECS}" \
    rosa list ocm-roles 2>/dev/null \
    | awk '$NF == "Yes" { print $2 }' || true)"

  if [[ -n "${linked_ocmrole}" ]]; then
    log "OCM role already linked: ${linked_ocmrole} — skipping creation"
  else
    log "Creating OCM roles (prefix=${ocm_prefix})"
    local ocm_output
    if ! ocm_output="$(with_timeout "${CLI_TIMEOUT_SECS}" \
      rosa create ocm-role --prefix "${ocm_prefix}" \
      --mode auto --admin -y 2>&1)"; then
      # Check if the failure is "already exists" — that's fine
      if printf '%s' "${ocm_output}" | grep -qi "only one ocm-role"; then
        local existing_arn
        existing_arn="$(printf '%s' "${ocm_output}" \
          | grep -oE "arn:aws:iam::[0-9]+:role/[^'\"[:space:]]+" || true)"
        if [[ -n "${existing_arn}" ]]; then
          warn "OCM role already exists: ${existing_arn} — linking it"
          with_timeout "${CLI_TIMEOUT_SECS}" \
            rosa link ocm-role --role-arn "${existing_arn}" -y \
            >/dev/null 2>&1 || warn "Link failed; role may already be linked"
        else
          warn "OCM role exists but could not parse ARN; continuing"
        fi
      else
        err "OCM role creation failed"
        printf '%s\n' "${ocm_output}" >&2
        exit 1
      fi
    fi
  fi


  if [[ -n "${account_prefix}" ]]; then
    local acct_args=(--prefix "${account_prefix}" --mode auto -y)
    [[ -n "${VERSION:-}" ]] && acct_args+=(--version "${VERSION}")
    log "Creating account roles (prefix=${account_prefix}${VERSION:+ version=${VERSION}})"
    with_timeout "${CLI_TIMEOUT_SECS}" rosa create account-roles "${acct_args[@]}" >/dev/null 2>&1 || warn "Account roles completed with warnings"
  fi
  log "ROSA pre-config: done"
}

# ── Main ─────────────────────────────────────────────────────────────────────
if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  if [[ "${SETUP_AWS_CLOUD:-true}" == "true" || "${SETUP_ROSA_ROLES:-true}" == "true" ]]; then
    configure_aws_cli
  fi
  if [[ "${SETUP_AWS_CLOUD:-true}" == "true" ]]; then setup_aws_resources; fi
  if [[ "${SETUP_ROSA_ROLES:-true}" == "true" ]]; then setup_rosa_roles; fi
fi

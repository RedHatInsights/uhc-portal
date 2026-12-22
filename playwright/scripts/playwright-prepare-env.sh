#!/usr/bin/env bash
# playwright-prepare-env.sh — resolve credentials and produce a working env file.
#
# Runs as a subprocess (not sourced). Writes ENV_DEST to the JSON state file
# so the orchestrator and downstream scripts can read it.
#
# Required env: PLAYWRIGHT_STATE_DIR, EUT, BUILD_IDENTIFIER, CREDENTIALS_DIR,
#               SETUP_AWS_CLOUD, SETUP_GCP_CLOUD, STRIP_STATIC_INFRA

source "$(dirname "${BASH_SOURCE[0]}")/playwright-lib.sh"

init_env_dest() {
  if [[ -n "${ENV_DEST:-}" ]]; then
    export PLAYWRIGHT_ENV_FILE="${ENV_DEST}"
    return 0
  fi
  if [[ -n "${SHARED_DIR:-}" ]]; then
    ENV_DEST="${SHARED_DIR}/playwright.env.work.json"
  else
    ENV_WORKDIR="$(mktemp -d "${TMPDIR:-/tmp}/playwright-qe-env.XXXXXX")"
    ENV_DEST="${ENV_WORKDIR}/playwright.env.json"
    state_set "ENV_WORKDIR" "${ENV_WORKDIR}"
  fi
  export PLAYWRIGHT_ENV_FILE="${ENV_DEST}"
  log "Working env file: ${ENV_DEST}"
}

resolve_env_source() {
  if [[ -n "${PLAYWRIGHT_ENV_SOURCE:-}" && -f "${PLAYWRIGHT_ENV_SOURCE}" ]]; then
    echo "${PLAYWRIGHT_ENV_SOURCE}"; return
  fi
  if [[ -n "${ENV_FILE:-}" && -f "${ENV_FILE}" ]]; then
    echo "${ENV_FILE}"; return
  fi
  if [[ -f "${CREDENTIALS_DIR}/playwright.env.json" ]]; then
    echo "${CREDENTIALS_DIR}/playwright.env.json"; return
  fi
  return 1
}

assemble_env_from_vault_keys() {
  local dir="$1" out="$2"
  [[ -d "${dir}" ]] || return 1
  if [[ -f "${dir}/playwright.env.json" ]]; then
    cp "${dir}/playwright.env.json" "${out}"; chmod 600 "${out}"; return 0
  fi
  local found=false f
  for f in "${dir}"/*; do [[ -f "${f}" ]] || continue; found=true; break; done
  [[ "${found}" == true ]] || return 1

  log "Assembling env from credential files in ${dir}"
  python3 - "${dir}" "${out}" <<'PY'
import json, os, sys
src, dest = sys.argv[1], sys.argv[2]
data = {}
for name in sorted(os.listdir(src)):
    path = os.path.join(src, name)
    if not os.path.isfile(path): continue
    raw = open(path, "r", encoding="utf-8").read().strip()
    try: data[name] = json.loads(raw)
    except json.JSONDecodeError: data[name] = raw
fd = os.open(dest, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
with os.fdopen(fd, "w") as fh:
    json.dump(data, fh, indent=2); fh.write("\n")
PY
}

prepare_env_file() {
  init_env_dest
  mkdir -p "$(dirname "${ENV_DEST}")"

  local src=""
  if src="$(resolve_env_source)"; then
    log "Using env source: ${src} → ${ENV_DEST}"
    if [[ "$(realpath "${src}")" == "$(realpath "${ENV_DEST}" 2>/dev/null || echo "")" ]]; then
      local pristine="${ENV_DEST}.orig"
      cp "${src}" "${pristine}"; chmod 600 "${pristine}"
      log "Pristine backup saved: ${pristine}"
    else
      cp "${src}" "${ENV_DEST}"
    fi
    chmod 600 "${ENV_DEST}"
  elif assemble_env_from_vault_keys "${CREDENTIALS_DIR}" "${ENV_DEST}"; then
    log "Assembled env from Vault key files at ${CREDENTIALS_DIR}"
  else
    err "No playwright.env.json found."
    err "Set ENV_FILE or PLAYWRIGHT_ENV_SOURCE, or mount Vault credentials at CREDENTIALS_DIR (${CREDENTIALS_DIR})."
    exit 1
  fi

  if ! jq empty "${ENV_DEST}" >/dev/null 2>&1; then
    err "Working env file is not valid JSON: ${ENV_DEST}"; exit 1
  fi

  local base_url
  case "${EUT}" in
    production) base_url="https://console.redhat.com/openshift/" ;;
    local)      base_url="https://prod.foo.redhat.com:1337/openshift/" ;;
    staging|*)  base_url="https://console.dev.redhat.com/openshift/" ;;
  esac

  local jq_filter=". + {BUILD_IDENTIFIER: \$bid} | .BASE_URL = \$url"
  if [[ "${STRIP_STATIC_INFRA}" == "true" && "${SETUP_AWS_CLOUD}" == "true" ]]; then
    log "Stripping static QE_INFRA_REGIONS (ephemeral AWS VPC will be created)"
    jq_filter="${jq_filter} | del(.QE_INFRA_REGIONS, .QE_SPOT_INTERRUPTION_QUEUE_URL, .QE_LOG_FORWARDING_S3_BUCKET_NAME, .QE_LOG_FORWARDING_S3_BUCKET_PREFIX)"
  fi
  if [[ "${STRIP_STATIC_INFRA}" == "true" && "${SETUP_GCP_CLOUD}" == "true" ]]; then
    log "Stripping static QE_INFRA_GCP (ephemeral GCP VPC will be created)"
    jq_filter="${jq_filter} | if .QE_INFRA_GCP.SHARED_VPC_INFRA then .QE_INFRA_GCP = {SHARED_VPC_INFRA: .QE_INFRA_GCP.SHARED_VPC_INFRA} else del(.QE_INFRA_GCP) end"
  fi

  if ! secure_replace_file "${ENV_DEST}" \
    jq --arg bid "${BUILD_IDENTIFIER}" --arg url "${base_url}" \
      "${jq_filter}" "${ENV_DEST}"; then
    err "Failed to update working env file: ${ENV_DEST}"; exit 1
  fi

  state_set "ENV_DEST" "${ENV_DEST}"
}

# ── Main ─────────────────────────────────────────────────────────────────────
prepare_env_file
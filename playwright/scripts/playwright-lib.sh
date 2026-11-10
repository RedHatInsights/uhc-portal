#!/usr/bin/env bash
# playwright-lib.sh — shared utilities for the Playwright QE executor.
# Source this from every phase script: source "$(dirname "${BASH_SOURCE[0]}")/playwright-lib.sh"

set -euo pipefail

PLAYWRIGHT_SCRIPTS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${PLAYWRIGHT_SCRIPTS_DIR}/../.." && pwd)"

# ── Logging ──────────────────────────────────────────────────────────────────
log()  { printf '==> %s\n' "$*"; }
warn() { printf 'WARNING: %s\n' "$*" >&2; }
err()  { printf 'ERROR: %s\n' "$*" >&2; }

# ── Boolean normalisation ────────────────────────────────────────────────────
normalize_bool() {
  case "$(printf '%s' "${1:-}" | tr '[:upper:]' '[:lower:]')" in
    true|1|yes|y) printf 'true\n' ;;
    *) printf 'false\n' ;;
  esac
}

# ── Timeout wrapper ──────────────────────────────────────────────────────────
_timeout_unavailable_warned=false
with_timeout() {
  local secs="$1"; shift
  if command -v timeout >/dev/null 2>&1; then
    timeout "${secs}" "$@"
  else
    if [[ "${_timeout_unavailable_warned}" != true ]]; then
      warn "'timeout' not found — CLI calls run without a timeout bound"
      _timeout_unavailable_warned=true
    fi
    "$@"
  fi
}

# ── EXIT-trap composition ────────────────────────────────────────────────────
# Stashes $? so the existing handler sees the real exit status,
# not the success/failure of new_cmd (e.g. rm -f for a temp key file).
register_exit_cleanup() {
  local new_cmd="$1"
  local existing
  existing="$(trap -p EXIT | sed -E "s/^trap -- '(.*)' EXIT$/\\1/")"
  if [[ -n "${existing}" ]]; then
    # shellcheck disable=SC2064
    trap "__ec=\$?; ${new_cmd}; (exit \$__ec); ${existing}" EXIT
  else
    # shellcheck disable=SC2064
    trap "${new_cmd}" EXIT
  fi
}

# ── Secure file replacement ──────────────────────────────────────────────────
# Atomically replace a file via a 0600 temp; if the command fails, the
# original is untouched and the temp is cleaned up.
secure_replace_file() {
  local dest="$1"; shift
  local tmp
  tmp="$(mktemp "${dest}.XXXXXX")"
  chmod 600 "${tmp}"
  if ! "$@" > "${tmp}"; then
    rm -f "${tmp}"
    return 1
  fi
  if ! mv -f "${tmp}" "${dest}"; then
    rm -f "${tmp}"
    err "Failed to replace ${dest}"
    return 1
  fi
  chmod 600 "${dest}"
}

# ── Credential scrubbing ────────────────────────────────────────────────────
# Writes scrubbed copy to a *separate* file so the credential handoff is not
# overwritten for subsequent pipeline steps.
scrub_env_file() {
  local src="$1" dest="${2:-${1%.json}.scrubbed.json}"
  if [[ ! -f "${src}" ]]; then
    warn "Cannot scrub: source file missing: ${src}"; return 0
  fi
  local filter='walk(if type == "object" then with_entries(if (.key | test("(?i)password|secret|token|key|credential|private")) then .value = "***REDACTED***" else . end) else . end)'
  if secure_replace_file "${dest}" jq "${filter}" "${src}"; then
    log "Scrubbed copy: ${dest}"
  else
    warn "Failed to create scrubbed copy at ${dest}"
  fi
}

# ── Source with clear failure ────────────────────────────────────────────────
require_source() {
  local path="$1"
  if [[ ! -f "${path}" ]]; then
    err "Required script not found: ${path}"
    return 1
  fi
  # shellcheck disable=SC1090
  source "${path}"
}

# ── State file (JSON, atomic) ───────────────────────────────────────────────
# Phase scripts record what they created so cleanup knows what to tear down.
# JSON + secure_replace_file gives us: atomic writes, bounded size, proper
# escaping (values with = or special chars), and jq queryability.
_state_file() {
  echo "${PLAYWRIGHT_STATE_DIR:-.}/.playwright-executor-state.json"
}

state_set() {
  local key="$1" value="$2" file
  file="$(_state_file)"
  mkdir -p "$(dirname "${file}")"
  if [[ ! -f "${file}" ]]; then
    printf '{}\n' > "${file}"
    chmod 600 "${file}"
  fi
  secure_replace_file "${file}" \
    jq --arg k "${key}" --arg v "${value}" '.[$k] = $v' "${file}"
}

# Batch variant: state_set_many KEY1 VAL1 KEY2 VAL2 ...
# Single jq call for multiple keys — avoids N atomic writes during setup.
state_set_many() {
  local file
  file="$(_state_file)"
  mkdir -p "$(dirname "${file}")"
  if [[ ! -f "${file}" ]]; then
    printf '{}\n' > "${file}"
    chmod 600 "${file}"
  fi
  local jq_args=() jq_filter="."
  while [[ $# -ge 2 ]]; do
    local key="$1" value="$2"; shift 2
    jq_args+=(--arg "${key}" "${value}")
    jq_filter="${jq_filter} | .[\"${key}\"] = \$${key}"
  done
  secure_replace_file "${file}" jq "${jq_args[@]}" "${jq_filter}" "${file}"
}

state_get() {
  local key="$1" default="${2:-}" file
  file="$(_state_file)"
  [[ -f "${file}" ]] || { printf '%s\n' "${default}"; return 0; }
  local val
  val="$(jq -r --arg k "${key}" '.[$k] // empty' "${file}" 2>/dev/null)"
  if [[ -n "${val}" ]]; then echo "${val}"; else echo "${default}"; fi
}

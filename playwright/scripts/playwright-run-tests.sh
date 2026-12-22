#!/usr/bin/env bash
# playwright-run-tests.sh — run Playwright E2E tests and copy artifacts.

source "$(dirname "${BASH_SOURCE[0]}")/playwright-lib.sh"

ENV_DEST="${ENV_DEST:-${PLAYWRIGHT_ENV_FILE:-}}"
BROWSER="${BROWSER:-chromium}"
WORKERS="${WORKERS:-50%}"
# GREP_TAGS is a Playwright --grep regex (| = regex alternation, not a shell pipe).
GREP_TAGS="${GREP_TAGS:-@ci|@smoke|@wizard-validation}"

# Parse TEST_ARGS safely via xargs (consistent with run-e2e-in-container.sh).
# Handles quoted arguments with spaces without eval.
_parse_test_args() {
  if [[ -n "${TEST_ARGS:-}" ]]; then
    local -a parsed=()
    while IFS= read -r -d '' arg; do
      parsed+=("${arg}")
    done < <(printf '%s' "${TEST_ARGS}" | xargs printf '%s\0')
    if [[ ${#parsed[@]} -gt 0 ]]; then
      TEST_ARGS_ARRAY=("${parsed[@]}")
    else
      err "TEST_ARGS produced no arguments after parsing: '${TEST_ARGS}'"
      exit 1
    fi
  else
    TEST_ARGS_ARRAY=(playwright/e2e --grep "${GREP_TAGS}")
  fi
}
_parse_test_args

run_playwright() {
  mkdir -p "${ROOT_DIR}/playwright-artifacts/results" "${ROOT_DIR}/playwright-artifacts/reports"
  export PLAYWRIGHT_ENV_FILE="${ENV_DEST}"
  log "Running Playwright: ${TEST_ARGS_ARRAY[*]} --project=${BROWSER} --workers=${WORKERS}"
  npx playwright test "${TEST_ARGS_ARRAY[@]}" --project="${BROWSER}" --workers="${WORKERS}"
}

copy_artifacts() {
  [[ -z "${ARTIFACT_DIR:-}" ]] && return 0
  [[ ! -d "${ROOT_DIR}/playwright-artifacts" ]] && { warn "No playwright-artifacts found"; return 0; }
  mkdir -p "${ARTIFACT_DIR}"
  local art_real root_art_real
  art_real="$(cd "${ARTIFACT_DIR}" && pwd)"
  root_art_real="$(cd "${ROOT_DIR}/playwright-artifacts" && pwd)"
  if [[ "${art_real}" != "${root_art_real}" ]]; then
    log "Copying playwright-artifacts → ${ARTIFACT_DIR}"
    cp -a "${ROOT_DIR}/playwright-artifacts/." "${ARTIFACT_DIR}/" || warn "Artifact copy failed"
  fi
}

# Capture test exit code and ALWAYS copy artifacts (CI needs failure traces).
if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  set +e
  run_playwright
  test_rc=$?
  set -e
  copy_artifacts
  exit "${test_rc}"
fi

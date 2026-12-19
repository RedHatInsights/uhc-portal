#!/usr/bin/env bash
# One-time admin setup for .github/workflows/sync-security-compliance.yml
#
# Creates/updates repo Actions secrets used by the weekly security-compliance sync:
#   SYNC_SC_APP_ID
#   SYNC_SC_APP_PRIVATE_KEY
#
# Prerequisites:
#   1. Create a GitHub App (org or user) with access to RedHatInsights/uhc-portal.
#      Suggested permissions:
#        - Repository Contents: Read and write
#        - Metadata: Read-only
#   2. Install the App on RedHatInsights/uhc-portal.
#   3. In the repo ruleset / branch protection for `security-compliance`:
#        - Allow this App to force-push / bypass restrictions that would block
#          updating the branch pointer to match main
#        - Confirm required status checks do not block the App's direct push
#        - Required signed commits should be fine (no new commit is created)
#   4. gh auth login with admin rights to set Actions secrets on the repo
#
# Usage:
#   SYNC_SC_APP_ID='Iv1....' \
#   SYNC_SC_APP_PRIVATE_KEY="$(cat path/to/private-key.pem)" \
#   ./run/setup-sync-security-compliance-app.sh
#
# Optional:
#   REPO=RedHatInsights/uhc-portal

set -euo pipefail

REPO="${REPO:-RedHatInsights/uhc-portal}"

die() { echo "error: $*" >&2; exit 1; }
command -v gh >/dev/null 2>&1 || die "gh (GitHub CLI) is required"

[[ -n "${SYNC_SC_APP_ID:-}" ]] || die "set SYNC_SC_APP_ID to the GitHub App client ID"
[[ -n "${SYNC_SC_APP_PRIVATE_KEY:-}" ]] || die "set SYNC_SC_APP_PRIVATE_KEY to the App private key PEM"

echo "Setting Actions secrets on ${REPO}..."
gh secret set SYNC_SC_APP_ID --repo "$REPO" --body "$SYNC_SC_APP_ID"
gh secret set SYNC_SC_APP_PRIVATE_KEY --repo "$REPO" --body "$SYNC_SC_APP_PRIVATE_KEY"

echo "Done. Secrets SYNC_SC_APP_ID and SYNC_SC_APP_PRIVATE_KEY are set on ${REPO}."
echo
echo "Ruleset checklist (confirm in GitHub UI):"
echo "  [ ] App installed on ${REPO}"
echo "  [ ] App can force-update refs/heads/security-compliance"
echo "  [ ] Required checks do not block the App push"
echo "  [ ] Weekly Tekton SC rebuild on push is acceptable"
echo
echo "Then merge the workflow to main and run:"
echo "  gh workflow run 'Sync security-compliance from main' --repo ${REPO}"

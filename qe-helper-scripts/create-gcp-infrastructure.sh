#!/bin/bash

# GCP VPC + KMS infrastructure for OSD GCP tests (custom VPC, PSC, etcd/disk encryption)
# Creates: custom VPC, control-plane/compute/PSC subnets, Cloud NAT (optional),
#          Cloud KMS key ring + crypto key + KMS service account (optional)
# Default region: asia-south2; KMS key ring location follows that region unless overridden
# Optionally updates playwright.env.json (QE_INFRA_GCP, PSC_INFRA, QE_GCP_KEY_*)
#
# Optional --with-firewall orchestrates create-wif-and-firewall-rules.sh after VPC/KMS
# (keeps WIF/FW logic in a separate script). Infra --cleanup also deletes FW rules when
# FIREWALL_RULES_NAME keys are present in playwright.env.json.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
# Configuration file location (repo root by default; override for CI work copies)
PLAYWRIGHT_ENV_FILE="${PLAYWRIGHT_ENV_FILE:-$REPO_ROOT/playwright.env.json}"
WIF_FIREWALL_SCRIPT="${SCRIPT_DIR}/create-wif-and-firewall-rules.sh"

# Configuration (override via CLI flags or env vars)
PROJECT_ID="${PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || true)}"
REGION="${REGION:-asia-south2}"
VPC_NAME="${VPC_NAME:-playwright-osd}"

# Optional explicit names (empty => derived from VPC_NAME after CLI parse)
CONTROLPLANE_SUBNET="${CONTROLPLANE_SUBNET:-}"
COMPUTE_SUBNET="${COMPUTE_SUBNET:-}"
PSC_SUBNET="${PSC_SUBNET:-}"
ROUTER_NAME="${ROUTER_NAME:-}"
NAT_NAME="${NAT_NAME:-}"

# Every subnet CIDR must be a network address inside this OSD machine CIDR.
MACHINE_CIDR="${MACHINE_CIDR:-10.0.0.0/16}"
CONTROLPLANE_CIDR="${CONTROLPLANE_CIDR:-10.0.0.0/20}"
COMPUTE_CIDR="${COMPUTE_CIDR:-10.0.16.0/20}"
# PSC subnet must be /29 or larger (prefix length 29 or less) and dedicated to one cluster.
PSC_CIDR="${PSC_CIDR:-10.0.32.0/29}"

CREATE_CLOUD_NAT="${CREATE_CLOUD_NAT:-true}"
CREATE_PSC="${CREATE_PSC:-true}"
CREATE_KMS="${CREATE_KMS:-true}"
UPDATE_PLAYWRIGHT_ENV="${UPDATE_PLAYWRIGHT_ENV:-true}"

# Optional BYO firewall orchestration (create-wif-and-firewall-rules.sh)
WITH_FIREWALL="${WITH_FIREWALL:-false}"
WIF_PUBLIC="${WIF_PUBLIC:-}"
WIF_PRIVATE="${WIF_PRIVATE:-}"
WIF_SHARED="${WIF_SHARED:-}"
FW_PREFIX="${FW_PREFIX:-test-firewall}"
FIREWALL_MODE="${FIREWALL_MODE:-manual}"
UPDATE_WIF="${UPDATE_WIF:-false}"
FW_SKIP_PUBLIC="${FW_SKIP_PUBLIC:-false}"
FW_SKIP_PRIVATE="${FW_SKIP_PRIVATE:-false}"
FW_SKIP_SHARED="${FW_SKIP_SHARED:-false}"
SHARED_HOST_PROJECT_ID="${SHARED_HOST_PROJECT_ID:-}"
SHARED_VPC_NAME_FLAG="${SHARED_VPC_NAME_FLAG:-}"

# Cloud KMS names follow VPC_NAME unless set explicitly (default VPC: playwright-osd).
# Key ring location follows REGION unless --key-ring-location is set.
KEY_RING_LOCATION="${KEY_RING_LOCATION:-}"
KEY_RING_NAME="${KEY_RING_NAME:-}"
KEY_NAME="${KEY_NAME:-}"
# Account ID only (email: ${KMS_SA_ID}@${PROJECT_ID}.iam.gserviceaccount.com)
KMS_SA_ID="${KMS_SA_ID:-}"
# Set to full email to use an existing SA (skips SA creation; IAM binding still applied)
KMS_SERVICE_ACCOUNT="${KMS_SERVICE_ACCOUNT:-}"
CREATE_KMS_SA="${CREATE_KMS_SA:-true}"

derive_resource_names() {
  # playwright-osd -> playwright-psc-osd (insert -psc- after the first segment)
  if [[ -z "${PSC_VPC_NAME:-}" ]]; then
    if [[ "${VPC_NAME}" == *-* ]]; then
      PSC_VPC_NAME="${VPC_NAME%%-*}-psc-${VPC_NAME#*-}"
    else
      PSC_VPC_NAME="${VPC_NAME}-psc"
    fi
  fi

  CONTROLPLANE_SUBNET="${CONTROLPLANE_SUBNET:-${PSC_VPC_NAME}-controlplane}"
  COMPUTE_SUBNET="${COMPUTE_SUBNET:-${PSC_VPC_NAME}-compute}"
  PSC_SUBNET="${PSC_SUBNET:-${PSC_VPC_NAME}-psc}"
  ROUTER_NAME="${ROUTER_NAME:-${PSC_VPC_NAME}-router}"
  NAT_NAME="${NAT_NAME:-${PSC_VPC_NAME}-nat}"

  # Custom VPC without PSC uses the base name (default: playwright-osd).
  NON_PSC_VPC_NAME="${NON_PSC_VPC_NAME:-${VPC_NAME}}"
  NON_PSC_CONTROLPLANE_SUBNET="${NON_PSC_CONTROLPLANE_SUBNET:-${NON_PSC_VPC_NAME}-controlplane}"
  NON_PSC_COMPUTE_SUBNET="${NON_PSC_COMPUTE_SUBNET:-${NON_PSC_VPC_NAME}-compute}"
  NON_PSC_ROUTER_NAME="${NON_PSC_ROUTER_NAME:-${NON_PSC_VPC_NAME}-router}"
  NON_PSC_NAT_NAME="${NON_PSC_NAT_NAME:-${NON_PSC_VPC_NAME}-nat}"

  KEY_RING_LOCATION="${KEY_RING_LOCATION:-${REGION}}"

  local key_ring="${VPC_NAME}-keyring"
  local key_name="${VPC_NAME}-key"
  KEY_RING_NAME="${KEY_RING_NAME:-${key_ring:0:63}}"
  KEY_NAME="${KEY_NAME:-${key_name:0:63}}"

  if [[ -z "${KMS_SA_ID}" ]]; then
    # GCP service account IDs are 6-30 characters and cannot end with '-'
    local sa_id="${VPC_NAME}-sa"
    sa_id="${sa_id:0:30}"
    sa_id="${sa_id%-}"
    KMS_SA_ID="${sa_id}"
  fi
}

derive_kms_service_account_email() {
  if [[ -n "${KMS_SERVICE_ACCOUNT}" ]]; then
    KMS_SA_EMAIL="${KMS_SERVICE_ACCOUNT}"
    CREATE_KMS_SA="false"
    return 0
  fi
  KMS_SA_EMAIL="${KMS_SA_ID}@${PROJECT_ID}.iam.gserviceaccount.com"
}

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

print_status()  { printf "${GREEN}[INFO]${NC} %s\n" "$1"; }
print_warning() { printf "${YELLOW}[WARNING]${NC} %s\n" "$1"; }
print_error()   { printf "${RED}[ERROR]${NC} %s\n" "$1"; }
print_found()   { printf "${BLUE}[FOUND]${NC} %s\n" "$1"; }

require_cmd() {
  if ! command -v "$1" &>/dev/null; then
    print_error "'$1' is not installed or not on PATH."
    exit 1
  fi
}

check_prereqs() {
  require_cmd gcloud
  require_cmd jq

  if [[ -z "${PROJECT_ID}" || "${PROJECT_ID}" == "(unset)" ]]; then
    print_error "No GCP project set. Pass --project PROJECT_ID or run: gcloud config set project PROJECT_ID"
    exit 1
  fi

  if ! gcloud projects describe "${PROJECT_ID}" &>/dev/null; then
    print_error "Unable to access project '${PROJECT_ID}'. Check auth: gcloud auth login / gcloud auth application-default login"
    exit 1
  fi

  print_status "Using GCP project: ${PROJECT_ID}"
  print_status "Region: ${REGION}"
}

# 0 = VPC exists, 1 = confirmed absent, 2 = describe failed for another reason.
# Absence is only "was not found" / NOT_FOUND. Permission and transport errors
# are not absence; their gcloud diagnostic is printed.
network_lookup() {
  local name=${1:-${VPC_NAME}}
  local err_file
  err_file=$(mktemp)
  if gcloud compute networks describe "${name}" \
      --project="${PROJECT_ID}" \
      --format='value(name)' >/dev/null 2>"${err_file}"; then
    rm -f "${err_file}"
    return 0
  fi
  if grep -Eq 'not found|NOT_FOUND' "${err_file}"; then
    rm -f "${err_file}"
    return 1
  fi
  cat "${err_file}" >&2
  rm -f "${err_file}"
  return 2
}

network_exists() {
  local name=${1:-${VPC_NAME}}
  local result=0
  network_lookup "${name}" || result=$?
  if [[ "${result}" -eq 0 ]]; then
    return 0
  fi
  if [[ "${result}" -eq 1 ]]; then
    return 1
  fi
  print_error "Unable to describe VPC '${name}' in project '${PROJECT_ID}'"
  exit 1
}

ip_to_int() {
  local o1 o2 o3 o4
  IFS=. read -r o1 o2 o3 o4 <<< "$1"
  echo $(( (10#${o1} << 24) + (10#${o2} << 16) + (10#${o3} << 8) + 10#${o4} ))
}

prefix_mask() {
  # Force base 10 so a prefix like 08 is not parsed as octal.
  local prefix=$((10#$1))
  echo $(( (0xFFFFFFFF << (32 - prefix)) & 0xFFFFFFFF ))
}

cidr_is_valid() {
  local cidr=$1
  [[ "${cidr}" =~ ^([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})/([0-9]{1,2})$ ]] || return 1
  local o1=${BASH_REMATCH[1]} o2=${BASH_REMATCH[2]} o3=${BASH_REMATCH[3]} o4=${BASH_REMATCH[4]}
  local prefix=${BASH_REMATCH[5]}
  (( 10#${o1} <= 255 && 10#${o2} <= 255 && 10#${o3} <= 255 && 10#${o4} <= 255 && 10#${prefix} <= 32 ))
}

cidr_network_int() {
  local cidr=$1
  local ip=${cidr%/*}
  local prefix=${cidr#*/}
  echo $(( $(ip_to_int "${ip}") & $(prefix_mask "${prefix}") ))
}

cidr_broadcast_int() {
  local cidr=$1
  local raw_prefix=${cidr#*/}
  local prefix=$((10#${raw_prefix}))
  local network
  network=$(cidr_network_int "${cidr}")
  echo $(( network + (1 << (32 - prefix)) - 1 ))
}

cidr_is_aligned() {
  local cidr=$1
  local ip=${cidr%/*}
  [[ "$(ip_to_int "${ip}")" -eq "$(cidr_network_int "${cidr}")" ]]
}

cidr_is_network() {
  local cidr=$1
  cidr_is_valid "${cidr}" && cidr_is_aligned "${cidr}"
}

cidr_canonical() {
  local cidr=$1
  local raw_prefix=${cidr#*/}
  local prefix=$((10#${raw_prefix}))
  local network o1 o2 o3 o4
  network=$(cidr_network_int "${cidr}")
  o1=$(( (network >> 24) & 255 ))
  o2=$(( (network >> 16) & 255 ))
  o3=$(( (network >> 8) & 255 ))
  o4=$(( network & 255 ))
  echo "${o1}.${o2}.${o3}.${o4}/${prefix}"
}

cidr_is_within() {
  local inner=$1
  local outer=$2
  cidr_is_network "${inner}" || return 1
  cidr_is_network "${outer}" || return 1
  local inner_prefix=${inner#*/}
  local outer_prefix=${outer#*/}
  (( 10#${inner_prefix} >= 10#${outer_prefix} )) || return 1
  local outer_net inner_net outer_mask
  outer_net=$(cidr_network_int "${outer}")
  inner_net=$(cidr_network_int "${inner}")
  outer_mask=$(prefix_mask "${outer_prefix}")
  (( (inner_net & outer_mask) == outer_net ))
}

ranges_overlap() {
  local a_start a_end b_start b_end
  a_start=$(cidr_network_int "$1")
  a_end=$(cidr_broadcast_int "$1")
  b_start=$(cidr_network_int "$2")
  b_end=$(cidr_broadcast_int "$2")
  (( a_start <= b_end && b_start <= a_end ))
}

validate_one_cidr() {
  local label=$1
  local cidr=$2
  if ! cidr_is_valid "${cidr}"; then
    print_error "${label} CIDR '${cidr}' is not a valid IPv4 CIDR"
    return 1
  fi
  if ! cidr_is_aligned "${cidr}"; then
    print_error "${label} CIDR '${cidr}' is not a network address"
    return 1
  fi
  if ! cidr_is_within "${cidr}" "${MACHINE_CIDR}"; then
    print_error "${label} CIDR '${cidr}' is outside machine CIDR '${MACHINE_CIDR}'"
    return 1
  fi
  return 0
}

validate_configured_cidrs() {
  local failed=false
  local psc_prefix

  if ! cidr_is_valid "${MACHINE_CIDR}" || ! cidr_is_aligned "${MACHINE_CIDR}"; then
    print_error "Machine CIDR '${MACHINE_CIDR}' is not a valid IPv4 network address"
    exit 1
  fi

  validate_one_cidr "Control plane" "${CONTROLPLANE_CIDR}" || failed=true
  validate_one_cidr "Compute" "${COMPUTE_CIDR}" || failed=true

  if [[ "${CREATE_PSC}" == "true" ]]; then
    if ! cidr_is_valid "${PSC_CIDR}"; then
      print_error "PSC CIDR '${PSC_CIDR}' is not a valid IPv4 CIDR"
      failed=true
    elif ! cidr_is_aligned "${PSC_CIDR}"; then
      print_error "PSC CIDR '${PSC_CIDR}' is not a network address"
      failed=true
    else
      psc_prefix=${PSC_CIDR#*/}
      if (( 10#${psc_prefix} > 29 )); then
        print_error "PSC CIDR '${PSC_CIDR}' must be /29 or larger (prefix length 29 or less)"
        failed=true
      elif ! cidr_is_within "${PSC_CIDR}" "${MACHINE_CIDR}"; then
        print_error "PSC CIDR '${PSC_CIDR}' is outside machine CIDR '${MACHINE_CIDR}'"
        failed=true
      fi
    fi
  fi

  if [[ "${failed}" == "false" ]]; then
    if ranges_overlap "${CONTROLPLANE_CIDR}" "${COMPUTE_CIDR}"; then
      print_error "Control plane CIDR '${CONTROLPLANE_CIDR}' overlaps compute CIDR '${COMPUTE_CIDR}'"
      failed=true
    fi
    if [[ "${CREATE_PSC}" == "true" ]]; then
      if ranges_overlap "${CONTROLPLANE_CIDR}" "${PSC_CIDR}" || ranges_overlap "${COMPUTE_CIDR}" "${PSC_CIDR}"; then
        print_error "PSC CIDR '${PSC_CIDR}' overlaps the control plane or compute CIDR"
        failed=true
      fi
    fi
  fi

  if [[ "${failed}" == "true" ]]; then
    exit 1
  fi
}

# Prints "vpc<TAB>cidr<TAB>purpose". Fails when the subnet name is absent.
subnet_attributes() {
  local subnet_name=$1
  local json
  json=$(gcloud compute networks subnets describe "${subnet_name}" \
    --project="${PROJECT_ID}" \
    --region="${REGION}" \
    --format=json 2>/dev/null) || return 1
  jq -r '[((.network // "") | split("/") | last), (.ipCidrRange // ""), (.purpose // "")] | @tsv' <<< "${json}"
}

subnet_attrs_match() {
  local name=$1
  local attrs=$2
  local expected_vpc=$3
  local expected_cidr=$4
  local expected_purpose=${5:-}
  local network actual_cidr actual_purpose
  local failed=false

  IFS=$'\t' read -r network actual_cidr actual_purpose <<< "${attrs}"

  if [[ "${network}" != "${expected_vpc}" ]]; then
    print_error "Subnet '${name}' belongs to VPC '${network:-unknown}', expected '${expected_vpc}'"
    failed=true
  fi

  if ! cidr_is_network "${actual_cidr}"; then
    print_error "Subnet '${name}' CIDR '${actual_cidr:-unknown}' is not a valid network CIDR"
    failed=true
  elif ! cidr_is_network "${expected_cidr}"; then
    print_error "Configured CIDR '${expected_cidr}' for subnet '${name}' is not a valid network CIDR"
    failed=true
  elif [[ "$(cidr_canonical "${actual_cidr}")" != "$(cidr_canonical "${expected_cidr}")" ]]; then
    print_error "Subnet '${name}' CIDR is '${actual_cidr}', expected '${expected_cidr}'"
    failed=true
  fi

  if [[ -n "${expected_purpose}" ]]; then
    if [[ "${actual_purpose}" != "${expected_purpose}" ]]; then
      print_error "Subnet '${name}' purpose is '${actual_purpose:-unknown}', expected '${expected_purpose}'"
      failed=true
    fi
  elif [[ -n "${actual_purpose}" && "${actual_purpose}" != "PRIVATE" ]]; then
    print_error "Subnet '${name}' purpose is '${actual_purpose}'; expected a regular subnet"
    failed=true
  fi

  if [[ "${failed}" == "true" ]]; then
    return 1
  fi
  return 0
}

subnet_matches() {
  local name=$1
  local expected_vpc=$2
  local expected_cidr=$3
  local expected_purpose=${4:-}
  local attrs
  if ! attrs=$(subnet_attributes "${name}"); then
    print_error "Subnet '${name}' is missing"
    return 1
  fi
  if ! subnet_attrs_match "${name}" "${attrs}" "${expected_vpc}" "${expected_cidr}" "${expected_purpose}"; then
    return 1
  fi
  return 0
}

router_exists() {
  local name=${1:-${ROUTER_NAME}}
  gcloud compute routers describe "${name}" \
    --project="${PROJECT_ID}" \
    --region="${REGION}" \
    --format='value(name)' &>/dev/null
}

nat_exists() {
  local nat_name=${1:-${NAT_NAME}}
  local router_name=${2:-${ROUTER_NAME}}
  gcloud compute routers nats describe "${nat_name}" \
    --project="${PROJECT_ID}" \
    --router="${router_name}" \
    --region="${REGION}" \
    --format='value(name)' &>/dev/null
}

create_vpc() {
  if network_exists; then
    print_found "VPC '${VPC_NAME}' already exists"
    return 0
  fi

  print_status "Creating custom-mode VPC '${VPC_NAME}'..."
  gcloud compute networks create "${VPC_NAME}" \
    --project="${PROJECT_ID}" \
    --subnet-mode=custom \
    --bgp-routing-mode=regional
  print_status "Created VPC '${VPC_NAME}'"
}

create_subnet() {
  local name=$1
  local cidr=$2
  local purpose=${3:-}
  local attrs

  if attrs=$(subnet_attributes "${name}"); then
    if ! subnet_attrs_match "${name}" "${attrs}" "${VPC_NAME}" "${cidr}" "${purpose}"; then
      exit 1
    fi
    print_found "Subnet '${name}' already exists on VPC '${VPC_NAME}' (${cidr})"
    return 0
  fi

  print_status "Creating subnet '${name}' (${cidr}) in ${REGION}..."

  if [[ -n "${purpose}" ]]; then
    # PSC producer subnets: purpose only (no private Google access flag)
    gcloud compute networks subnets create "${name}" \
      --project="${PROJECT_ID}" \
      --network="${VPC_NAME}" \
      --region="${REGION}" \
      --range="${cidr}" \
      --purpose="${purpose}"
  else
    gcloud compute networks subnets create "${name}" \
      --project="${PROJECT_ID}" \
      --network="${VPC_NAME}" \
      --region="${REGION}" \
      --range="${cidr}" \
      --enable-private-ip-google-access
  fi

  print_status "Created subnet '${name}'"
}

create_subnets() {
  create_subnet "${CONTROLPLANE_SUBNET}" "${CONTROLPLANE_CIDR}"
  create_subnet "${COMPUTE_SUBNET}" "${COMPUTE_CIDR}"
  # Required for OSD PSC installs; purpose must be PRIVATE_SERVICE_CONNECT
  create_subnet "${PSC_SUBNET}" "${PSC_CIDR}" "PRIVATE_SERVICE_CONNECT"
}

create_non_psc_vpc() {
  local saved_vpc="${VPC_NAME}"
  local saved_cp="${CONTROLPLANE_SUBNET}"
  local saved_compute="${COMPUTE_SUBNET}"
  local saved_router="${ROUTER_NAME}"
  local saved_nat="${NAT_NAME}"

  VPC_NAME="${NON_PSC_VPC_NAME}"
  CONTROLPLANE_SUBNET="${NON_PSC_CONTROLPLANE_SUBNET}"
  COMPUTE_SUBNET="${NON_PSC_COMPUTE_SUBNET}"
  ROUTER_NAME="${NON_PSC_ROUTER_NAME}"
  NAT_NAME="${NON_PSC_NAT_NAME}"

  create_vpc
  create_subnet "${CONTROLPLANE_SUBNET}" "${CONTROLPLANE_CIDR}"
  create_subnet "${COMPUTE_SUBNET}" "${COMPUTE_CIDR}"
  create_cloud_nat

  VPC_NAME="${saved_vpc}"
  CONTROLPLANE_SUBNET="${saved_cp}"
  COMPUTE_SUBNET="${saved_compute}"
  ROUTER_NAME="${saved_router}"
  NAT_NAME="${saved_nat}"
}

create_cloud_nat() {
  if [[ "${CREATE_CLOUD_NAT}" != "true" ]]; then
    print_warning "Skipping Cloud NAT (CREATE_CLOUD_NAT=false). Ensure outbound internet access exists for OSD."
    return 0
  fi

  if ! router_exists; then
    print_status "Creating Cloud Router '${ROUTER_NAME}'..."
    gcloud compute routers create "${ROUTER_NAME}" \
      --project="${PROJECT_ID}" \
      --network="${VPC_NAME}" \
      --region="${REGION}"
  else
    print_found "Cloud Router '${ROUTER_NAME}' already exists"
  fi

  if ! nat_exists; then
    print_status "Creating Cloud NAT '${NAT_NAME}' for outbound internet access..."
    gcloud compute routers nats create "${NAT_NAME}" \
      --project="${PROJECT_ID}" \
      --router="${ROUTER_NAME}" \
      --region="${REGION}" \
      --nat-all-subnet-ip-ranges \
      --auto-allocate-nat-external-ips
  else
    print_found "Cloud NAT '${NAT_NAME}' already exists"
  fi
}

keyring_exists() {
  gcloud kms keyrings describe "${KEY_RING_NAME}" \
    --project="${PROJECT_ID}" \
    --location="${KEY_RING_LOCATION}" \
    --format='value(name)' &>/dev/null
}

kms_key_exists() {
  gcloud kms keys describe "${KEY_NAME}" \
    --project="${PROJECT_ID}" \
    --keyring="${KEY_RING_NAME}" \
    --location="${KEY_RING_LOCATION}" \
    --format='value(name)' &>/dev/null
}

kms_service_account_exists() {
  gcloud iam service-accounts describe "${KMS_SA_EMAIL}" \
    --project="${PROJECT_ID}" \
    --format='value(email)' &>/dev/null
}

create_kms_keyring() {
  if keyring_exists; then
    print_found "KMS key ring '${KEY_RING_NAME}' (${KEY_RING_LOCATION}) already exists"
    return 0
  fi

  print_status "Creating KMS key ring '${KEY_RING_NAME}' in location '${KEY_RING_LOCATION}'..."
  gcloud kms keyrings create "${KEY_RING_NAME}" \
    --project="${PROJECT_ID}" \
    --location="${KEY_RING_LOCATION}"
  print_status "Created KMS key ring '${KEY_RING_NAME}'"
}

create_kms_crypto_key() {
  if kms_key_exists; then
    print_found "KMS crypto key '${KEY_NAME}' already exists"
    return 0
  fi

  print_status "Creating KMS crypto key '${KEY_NAME}' (purpose=encryption)..."
  gcloud kms keys create "${KEY_NAME}" \
    --project="${PROJECT_ID}" \
    --keyring="${KEY_RING_NAME}" \
    --location="${KEY_RING_LOCATION}" \
    --purpose=encryption
  print_status "Created KMS crypto key '${KEY_NAME}'"
}

create_kms_service_account() {
  if [[ "${CREATE_KMS_SA}" != "true" ]]; then
    if ! kms_service_account_exists; then
      print_error "KMS service account '${KMS_SA_EMAIL}' not found; create it or omit --kms-service-account"
      exit 1
    fi
    print_found "Using existing KMS service account '${KMS_SA_EMAIL}'"
    return 0
  fi

  if kms_service_account_exists; then
    print_found "KMS service account '${KMS_SA_EMAIL}' already exists"
    return 0
  fi

  print_status "Creating KMS service account '${KMS_SA_ID}'..."
  gcloud iam service-accounts create "${KMS_SA_ID}" \
    --project="${PROJECT_ID}" \
    --display-name="OCM UI QE OSD GCP KMS (${KMS_SA_ID})"
  print_status "Created KMS service account '${KMS_SA_EMAIL}'"
}

grant_kms_role() {
  local member=$1
  print_status "Granting roles/cloudkms.cryptoKeyEncrypterDecrypter on '${KEY_NAME}' to '${member}'..."
  gcloud kms keys add-iam-policy-binding "${KEY_NAME}" \
    --project="${PROJECT_ID}" \
    --keyring="${KEY_RING_NAME}" \
    --location="${KEY_RING_LOCATION}" \
    --member="${member}" \
    --role="roles/cloudkms.cryptoKeyEncrypterDecrypter" \
    --quiet
}

grant_kms_crypto_key_access() {
  grant_kms_role "serviceAccount:${KMS_SA_EMAIL}"

  local project_number compute_sa
  project_number=$(gcloud projects describe "${PROJECT_ID}" --format='value(projectNumber)')
  compute_sa="service-${project_number}@compute-system.iam.gserviceaccount.com"
  grant_kms_role "serviceAccount:${compute_sa}"
}

create_kms() {
  if [[ "${CREATE_KMS}" != "true" ]]; then
    print_warning "Skipping Cloud KMS (CREATE_KMS=false). Set QE_GCP_KEY_* in playwright.env.json manually."
    return 0
  fi

  derive_kms_service_account_email
  print_status "KMS resources use the '${VPC_NAME}' prefix; creating only the ones that are missing"
  create_kms_keyring
  create_kms_crypto_key
  create_kms_service_account
  grant_kms_crypto_key_access
}

validate_resources() {
  print_status "=== Validating GCP infrastructure ==="
  local failed=false

  if [[ "${CREATE_PSC}" == "true" ]]; then
    if ! network_exists "${PSC_VPC_NAME}"; then
      print_error "VPC '${PSC_VPC_NAME}' is missing"
      failed=true
    fi

    if ! subnet_matches "${CONTROLPLANE_SUBNET}" "${PSC_VPC_NAME}" "${CONTROLPLANE_CIDR}"; then
      failed=true
    fi
    if ! subnet_matches "${COMPUTE_SUBNET}" "${PSC_VPC_NAME}" "${COMPUTE_CIDR}"; then
      failed=true
    fi
    if subnet_matches "${PSC_SUBNET}" "${PSC_VPC_NAME}" "${PSC_CIDR}" "PRIVATE_SERVICE_CONNECT"; then
      print_status "PSC subnet purpose OK: PRIVATE_SERVICE_CONNECT"
    else
      failed=true
    fi

    if [[ "${CREATE_CLOUD_NAT}" == "true" ]]; then
      if ! router_exists; then
        print_error "Cloud Router '${ROUTER_NAME}' is missing"
        failed=true
      fi
      if ! nat_exists; then
        print_error "Cloud NAT '${NAT_NAME}' is missing"
        failed=true
      fi
    fi
  fi

  if ! network_exists "${NON_PSC_VPC_NAME}"; then
    print_error "VPC '${NON_PSC_VPC_NAME}' is missing"
    failed=true
  fi
  if ! subnet_matches "${NON_PSC_CONTROLPLANE_SUBNET}" "${NON_PSC_VPC_NAME}" "${CONTROLPLANE_CIDR}"; then
    failed=true
  fi
  if ! subnet_matches "${NON_PSC_COMPUTE_SUBNET}" "${NON_PSC_VPC_NAME}" "${COMPUTE_CIDR}"; then
    failed=true
  fi
  if [[ "${CREATE_CLOUD_NAT}" == "true" ]]; then
    if ! router_exists "${NON_PSC_ROUTER_NAME}"; then
      print_error "Cloud Router '${NON_PSC_ROUTER_NAME}' is missing"
      failed=true
    fi
    if ! nat_exists "${NON_PSC_NAT_NAME}" "${NON_PSC_ROUTER_NAME}"; then
      print_error "Cloud NAT '${NON_PSC_NAT_NAME}' is missing"
      failed=true
    fi
  fi

  if [[ "${CREATE_KMS}" == "true" ]]; then
    derive_kms_service_account_email
    if ! keyring_exists; then
      print_error "KMS key ring '${KEY_RING_NAME}' (${KEY_RING_LOCATION}) is missing"
      failed=true
    fi
    if ! kms_key_exists; then
      print_error "KMS crypto key '${KEY_NAME}' is missing"
      failed=true
    fi
    if ! kms_service_account_exists; then
      print_error "KMS service account '${KMS_SA_EMAIL}' is missing"
      failed=true
    fi
  fi

  if [[ "${failed}" == "true" ]]; then
    return 1
  fi

  print_status "All expected resources are present"
  return 0
}

print_summary() {
  local psc_summary="PSC VPC:              skipped (--psc false)"
  if [[ "${CREATE_PSC}" == "true" ]]; then
    psc_summary=$(cat <<EOF
PSC VPC:              ${PSC_VPC_NAME}
  Control plane:      ${CONTROLPLANE_SUBNET} (${CONTROLPLANE_CIDR})
  Compute:            ${COMPUTE_SUBNET} (${COMPUTE_CIDR})
  PSC subnet:         ${PSC_SUBNET} (${PSC_CIDR}, purpose=PRIVATE_SERVICE_CONNECT)
  Router / NAT:       ${ROUTER_NAME} / ${NAT_NAME}
EOF
)
  fi

  cat <<EOF

=== GCP OSD VPC summary ===
Project:              ${PROJECT_ID}
Region:               ${REGION}
${psc_summary}
Non-PSC VPC:          ${NON_PSC_VPC_NAME}
  Control plane:      ${NON_PSC_CONTROLPLANE_SUBNET} (${CONTROLPLANE_CIDR})
  Compute:            ${NON_PSC_COMPUTE_SUBNET} (${COMPUTE_CIDR})
  Router / NAT:       ${NON_PSC_ROUTER_NAME} / ${NON_PSC_NAT_NAME}
Cloud NAT enabled:    ${CREATE_CLOUD_NAT}
Cloud KMS:            ${KEY_RING_NAME} / ${KEY_NAME} @ ${KEY_RING_LOCATION} (enabled=${CREATE_KMS})
KMS service account:  ${KMS_SA_EMAIL:-<set when CREATE_KMS=true>}

Suggested Machine CIDR for OSD wizard: ${MACHINE_CIDR}
  (must contain all three subnet ranges)

Use for:
  - OSD custom VPC: ${NON_PSC_VPC_NAME} + control-plane + compute
  - OSD PSC:        ${PSC_VPC_NAME} + control-plane + compute + PSC subnet

EOF
}

# Write command stdout to dest via a temp file. On failure, leave dest unchanged.
# Use cat (not mv): file bind mounts cannot be replaced with mv
# ("Device or resource busy").
# If cat to dest fails, keep tmp so the updated JSON is not lost and can be retried.
# Temp and dest are mode 0600 so umask 022 cannot leave credential JSON world-readable.
replace_file_from_stdout() {
  local dest=$1
  shift
  local tmp
  tmp="$(mktemp "${dest}.XXXXXX")"
  chmod 600 "${tmp}" || true
  if ! "$@" > "${tmp}"; then
    rm -f "${tmp}"
    return 1
  fi
  if ! cat "${tmp}" > "${dest}"; then
    return 1
  fi
  chmod 600 "${dest}" || true
  rm -f "${tmp}"
}

merge_playwright_env_json() {
  local input_file=$1
  local gcp_json=$2
  # KMS_SA_EMAIL is set only when KMS creation is enabled. The merge filter
  # reads $kms_sa only in that case; skip the expansion so --skip-kms does not
  # trip set -u while merging an existing env file.
  local kms_sa=""
  if [[ "${CREATE_KMS}" == "true" ]]; then
    kms_sa="${KMS_SA_EMAIL}"
  fi
  jq \
    --argjson gcp "${gcp_json}" \
    --arg kms_enabled "${CREATE_KMS}" \
    --arg key_loc "${KEY_RING_LOCATION}" \
    --arg key_ring "${KEY_RING_NAME}" \
    --arg key_name "${KEY_NAME}" \
    --arg kms_sa "${kms_sa}" \
    '
      .QE_INFRA_GCP = ((.QE_INFRA_GCP // {}) + $gcp)
      | if ($gcp | has("PSC_INFRA")) then
          .QE_INFRA_GCP.PSC_INFRA = ((.QE_INFRA_GCP.PSC_INFRA // {}) + $gcp.PSC_INFRA)
        else .
        end
      | if $kms_enabled == "true" then
          .QE_GCP_KEY_RING_LOCATION = (if (.QE_GCP_KEY_RING_LOCATION // "") == "" then $key_loc else .QE_GCP_KEY_RING_LOCATION end)
          | .QE_GCP_KEY_RING = (if (.QE_GCP_KEY_RING // "") == "" then $key_ring else .QE_GCP_KEY_RING end)
          | .QE_GCP_KEY_NAME = (if (.QE_GCP_KEY_NAME // "") == "" then $key_name else .QE_GCP_KEY_NAME end)
          | .QE_GCP_KMS_SERVICE_ACCOUNT = (if (.QE_GCP_KMS_SERVICE_ACCOUNT // "") == "" then $kms_sa else .QE_GCP_KMS_SERVICE_ACCOUNT end)
        else .
        end
    ' "${input_file}"
}

update_playwright_env() {
  if [[ "${UPDATE_PLAYWRIGHT_ENV}" != "true" ]]; then
    print_warning "Skipping playwright.env.json update (UPDATE_PLAYWRIGHT_ENV=false)"
    return 0
  fi

  if [[ "${CREATE_KMS}" == "true" ]]; then
    derive_kms_service_account_email
  fi

  local gcp_infra_json
  if [[ "${CREATE_PSC}" == "true" ]]; then
    gcp_infra_json=$(jq -n \
      --arg region "${REGION}" \
      --arg vpc "${NON_PSC_VPC_NAME}" \
      --arg cp "${NON_PSC_CONTROLPLANE_SUBNET}" \
      --arg compute "${NON_PSC_COMPUTE_SUBNET}" \
      --arg psc_vpc "${PSC_VPC_NAME}" \
      --arg psc_cp "${CONTROLPLANE_SUBNET}" \
      --arg psc_compute "${COMPUTE_SUBNET}" \
      --arg psc "${PSC_SUBNET}" \
      '{
        REGION: $region,
        VPC_NAME: $vpc,
        CONTROLPLANE_SUBNET: $cp,
        COMPUTE_SUBNET: $compute,
        PSC_INFRA: {
          REGION: $region,
          VPC_NAME: $psc_vpc,
          CONTROLPLANE_SUBNET: $psc_cp,
          COMPUTE_SUBNET: $psc_compute,
          PRIVATE_SERVICE_CONNECT_SUBNET: $psc
        }
      }')
  else
    gcp_infra_json=$(jq -n \
      --arg region "${REGION}" \
      --arg vpc "${NON_PSC_VPC_NAME}" \
      --arg cp "${NON_PSC_CONTROLPLANE_SUBNET}" \
      --arg compute "${NON_PSC_COMPUTE_SUBNET}" \
      '{
        REGION: $region,
        VPC_NAME: $vpc,
        CONTROLPLANE_SUBNET: $cp,
        COMPUTE_SUBNET: $compute
      }')
  fi

  if [[ -f "${PLAYWRIGHT_ENV_FILE}" ]]; then
    if ! jq empty "${PLAYWRIGHT_ENV_FILE}" >/dev/null 2>&1; then
      print_error "Invalid JSON in ${PLAYWRIGHT_ENV_FILE}"
      exit 1
    fi

    cp "${PLAYWRIGHT_ENV_FILE}" "${PLAYWRIGHT_ENV_FILE}.backup.$(date +%Y%m%d_%H%M%S)"
    print_status "Merging QE_INFRA_GCP into ${PLAYWRIGHT_ENV_FILE}; filling only missing QE_GCP_KEY_* values"
    if ! replace_file_from_stdout "${PLAYWRIGHT_ENV_FILE}" \
      merge_playwright_env_json "${PLAYWRIGHT_ENV_FILE}" "${gcp_infra_json}"; then
      print_error "Failed to merge QE_INFRA_GCP into ${PLAYWRIGHT_ENV_FILE}"
      exit 1
    fi
  else
    print_status "Creating ${PLAYWRIGHT_ENV_FILE}"
    if [[ "${CREATE_KMS}" == "true" ]]; then
      jq -n \
        --argjson gcp "${gcp_infra_json}" \
        --arg key_loc "${KEY_RING_LOCATION}" \
        --arg key_ring "${KEY_RING_NAME}" \
        --arg key_name "${KEY_NAME}" \
        --arg kms_sa "${KMS_SA_EMAIL}" \
        '{
          QE_INFRA_GCP: $gcp,
          QE_GCP_KEY_RING_LOCATION: $key_loc,
          QE_GCP_KEY_RING: $key_ring,
          QE_GCP_KEY_NAME: $key_name,
          QE_GCP_KMS_SERVICE_ACCOUNT: $kms_sa
        }' > "${PLAYWRIGHT_ENV_FILE}"
    else
      jq -n --argjson gcp "${gcp_infra_json}" '{ QE_INFRA_GCP: $gcp }' > "${PLAYWRIGHT_ENV_FILE}"
    fi
    chmod 600 "${PLAYWRIGHT_ENV_FILE}" || true
  fi

  print_status "Updated ${PLAYWRIGHT_ENV_FILE}"
}

cleanup_cloud_nat() {
  if nat_exists; then
    print_status "Deleting Cloud NAT '${NAT_NAME}'..."
    gcloud compute routers nats delete "${NAT_NAME}" \
      --project="${PROJECT_ID}" \
      --router="${ROUTER_NAME}" \
      --region="${REGION}" \
      --quiet
  fi

  if router_exists; then
    print_status "Deleting Cloud Router '${ROUTER_NAME}'..."
    gcloud compute routers delete "${ROUTER_NAME}" \
      --project="${PROJECT_ID}" \
      --region="${REGION}" \
      --quiet
  fi
}

# Match a network selfLink/URL to THIS project's VPC only.
# Basename-only matching would also hit a same-named Shared VPC in another project.
network_url_matches_vpc() {
  local network_url=$1
  local expected="/projects/${PROJECT_ID}/global/networks/${VPC_NAME}"
  [[ "${network_url}" == *"${expected}" ]]
}

# OSD installs leave VMs / IGs / forwarding rules that block subnet delete.
cleanup_forwarding_rules_for_vpc() {
  local name region network_url
  while IFS=$'\t' read -r name region network_url; do
    [[ -z "${name}" ]] && continue
    if ! network_url_matches_vpc "${network_url}"; then
      continue
    fi
    print_status "Deleting forwarding rule '${name}' (region=${region:-global})..."
    if [[ -n "${region}" && "${region}" != "None" ]]; then
      gcloud compute forwarding-rules delete "${name}" \
        --project="${PROJECT_ID}" \
        --region="${region}" \
        --quiet
    else
      gcloud compute forwarding-rules delete "${name}" \
        --project="${PROJECT_ID}" \
        --global \
        --quiet
    fi
  done < <(
    gcloud compute forwarding-rules list \
      --project="${PROJECT_ID}" \
      --format='value(name,region.basename(),network)' 2>/dev/null || true
  )
}

cleanup_instances_for_vpc() {
  # Snapshot the instance list once, then batch-delete per zone in parallel.
  # Scoped to this VPC only (leftover OSD masters/infra/workers that block subnet delete).
  # Bash 3.2-compatible (macOS /bin/bash): no associative arrays.
  local name zone network_url
  local entries=""
  local count=0
  local z names zones

  while IFS=$'\t' read -r name zone network_url; do
    [[ -z "${name}" || -z "${zone}" ]] && continue
    if ! network_url_matches_vpc "${network_url}"; then
      continue
    fi
    entries="${entries}${zone}"$'\t'"${name}"$'\n'
    count=$((count + 1))
  done < <(
    gcloud compute instances list \
      --project="${PROJECT_ID}" \
      --filter="networkInterfaces.network~projects/${PROJECT_ID}/global/networks/${VPC_NAME}$" \
      --format='value(name,zone,networkInterfaces[0].network)' 2>/dev/null || true
  )

  if [[ "${count}" -eq 0 ]]; then
    print_status "No instances found on VPC '${VPC_NAME}'"
    return 0
  fi

  print_status "Deleting ${count} instance(s) on VPC '${VPC_NAME}' (batched per zone, parallel)..."
  zones=$(printf '%s' "${entries}" | cut -f1 | sort -u)
  while IFS= read -r z; do
    [[ -z "${z}" ]] && continue
    names=$(printf '%s' "${entries}" | awk -F'\t' -v z="${z}" '$1 == z { print $2 }')
    # shellcheck disable=SC2086
    (
      # Word-split intentional: names are newline/space-separated instance names for this zone.
      set -- ${names}
      print_status "  zone ${z}: deleting $# instance(s): $*"
      gcloud compute instances delete "$@" \
        --project="${PROJECT_ID}" \
        --zone="${z}" \
        --delete-disks=all \
        --quiet
    ) &
  done <<< "${zones}"
  wait
  print_status "Finished deleting instances on VPC '${VPC_NAME}'"
}

cleanup_instance_groups_for_vpc() {
  local name location network_url
  # Unmanaged zonal IGs left by OpenShift (masters / k8s-ig-*).
  while IFS=$'\t' read -r name location network_url; do
    [[ -z "${name}" || -z "${location}" ]] && continue
    if ! network_url_matches_vpc "${network_url}"; then
      continue
    fi
    print_status "Deleting instance group '${name}' (zone=${location})..."
    gcloud compute instance-groups unmanaged delete "${name}" \
      --project="${PROJECT_ID}" \
      --zone="${location}" \
      --quiet 2>/dev/null \
      || gcloud compute instance-groups delete "${name}" \
        --project="${PROJECT_ID}" \
        --zone="${location}" \
        --quiet 2>/dev/null \
      || print_warning "Could not delete instance group '${name}' in ${location}"
  done < <(
    gcloud compute instance-groups list \
      --project="${PROJECT_ID}" \
      --format='value(name,zone.basename(),network)' 2>/dev/null || true
  )
}

cleanup_firewall_rules_for_vpc() {
  local name network_url
  while IFS=$'\t' read -r name network_url; do
    [[ -z "${name}" ]] && continue
    if ! network_url_matches_vpc "${network_url}"; then
      continue
    fi
    print_status "Deleting VPC firewall rule '${name}'..."
    gcloud compute firewall-rules delete "${name}" \
      --project="${PROJECT_ID}" \
      --quiet
  done < <(
    gcloud compute firewall-rules list \
      --project="${PROJECT_ID}" \
      --format='value(name,network)' 2>/dev/null || true
  )
}

# True when an address subnetwork URL belongs to one of this VPC's known subnets.
address_belongs_to_vpc_subnets() {
  local subnet_url=$1
  local subnet_basename=${subnet_url##*/}
  [[ -z "${subnet_basename}" || "${subnet_basename}" == "None" ]] && return 1

  [[ -n "${CONTROLPLANE_SUBNET}" && "${subnet_basename}" == "${CONTROLPLANE_SUBNET}" ]] && return 0
  [[ -n "${COMPUTE_SUBNET}" && "${subnet_basename}" == "${COMPUTE_SUBNET}" ]] && return 0
  [[ -n "${PSC_SUBNET}" && "${subnet_basename}" == "${PSC_SUBNET}" ]] && return 0
  return 1
}

cleanup_addresses_for_vpc() {
  # Internal/API addresses can linger after forwarding-rule delete and block
  # subnet removal. Only touch RESERVED addresses on THIS VPC's known subnets —
  # never region-wide (shared projects host many suites/clusters).
  #
  # Parse JSON (not tab-separated value()): bash IFS tab-splitting collapses
  # empty fields, so a blank users column would shift subnetwork/purpose and
  # incorrectly treat unused addresses as in-use (or mis-classify purpose).
  local name region status users subnet_url purpose row
  while IFS= read -r row; do
    [[ -z "${row}" ]] && continue
    name=$(jq -r '.name // empty' <<<"${row}")
    region=$(jq -r '(.region // "") | split("/") | last' <<<"${row}")
    status=$(jq -r '.status // empty' <<<"${row}")
    users=$(jq -r '(.users // []) | join(",")' <<<"${row}")
    subnet_url=$(jq -r '.subnetwork // empty' <<<"${row}")
    purpose=$(jq -r '.purpose // empty' <<<"${row}")

    [[ -z "${name}" || -z "${region}" ]] && continue
    if [[ "${status}" != "RESERVED" ]]; then
      continue
    fi
    # Keep exclusion for addresses that still have users attached.
    if [[ -n "${users}" ]]; then
      continue
    fi
    # Skip addresses with no subnet (global/external reserves) or other VPCs.
    if ! address_belongs_to_vpc_subnets "${subnet_url}"; then
      continue
    fi
    # Never delete Cloud NAT / DNS resolver addresses via this path.
    if [[ "${purpose}" == "NAT_AUTO" || "${purpose}" == "DNS_RESOLVER" ]]; then
      continue
    fi
    print_status "Deleting unused address '${name}' on VPC '${VPC_NAME}' subnet (region=${region})..."
    gcloud compute addresses delete "${name}" \
      --project="${PROJECT_ID}" \
      --region="${region}" \
      --quiet || print_warning "Could not delete address '${name}'"
  done < <(
    gcloud compute addresses list \
      --project="${PROJECT_ID}" \
      --filter="region:(${REGION})" \
      --format=json 2>/dev/null \
      | jq -c '.[]?' 2>/dev/null || true
  )
}

# PSC producer subnets cannot be deleted while a Service Attachment still
# references them as NAT subnets (left behind by OSD PSC cluster installs).
cleanup_service_attachments_for_subnet() {
  local subnet=$1
  local sa_name row
  # Full project/region/name identity — avoid substring hits on longer names
  # (e.g. foo vs foo-extra) or same-named subnets in other projects.
  local expected_suffix="/projects/${PROJECT_ID}/regions/${REGION}/subnetworks/${subnet}"

  [[ -z "${subnet}" ]] && return 0

  while IFS= read -r row; do
    [[ -z "${row}" ]] && continue
    sa_name=$(jq -r '.name // empty' <<<"${row}")
    [[ -z "${sa_name}" ]] && continue
    # Delete only when an individual natSubnets entry is the exact target subnet.
    if ! jq -e --arg suffix "${expected_suffix}" \
      'any(.natSubnets[]?; type == "string" and endswith($suffix))' \
      <<<"${row}" >/dev/null 2>&1; then
      continue
    fi
    print_status "Deleting Service Attachment '${sa_name}' (attached to PSC subnet '${subnet}')..."
    gcloud compute service-attachments delete "${sa_name}" \
      --project="${PROJECT_ID}" \
      --region="${REGION}" \
      --quiet
  done < <(
    gcloud compute service-attachments list \
      --project="${PROJECT_ID}" \
      --regions="${REGION}" \
      --format=json 2>/dev/null \
      | jq -c '.[]?' 2>/dev/null || true
  )
}

# Tear down OSD leftovers that hold VPC subnets before subnet/VPC delete.
cleanup_vpc_dependents() {
  local psc_attrs psc_network
  print_status "Cleaning compute dependents for VPC '${VPC_NAME}'..."
  # Producer Service Attachments reference the PSC forwarding rule + nat subnet;
  # delete them before forwarding-rule cleanup (subnet delete still retries below).
  # Resolve PSC_SUBNET and require it belongs to this VPC before deleting SAs.
  if [[ -n "${PSC_SUBNET}" ]]; then
    if psc_attrs=$(subnet_attributes "${PSC_SUBNET}"); then
      IFS=$'\t' read -r psc_network _ _ <<< "${psc_attrs}"
      if [[ "${psc_network}" == "${VPC_NAME}" ]]; then
        cleanup_service_attachments_for_subnet "${PSC_SUBNET}"
      else
        print_warning "PSC subnet '${PSC_SUBNET}' belongs to VPC '${psc_network:-unknown}', not '${VPC_NAME}'; skipping Service Attachment cleanup"
      fi
    else
      print_warning "PSC subnet '${PSC_SUBNET}' not found; skipping Service Attachment cleanup"
    fi
  fi
  cleanup_forwarding_rules_for_vpc
  cleanup_instances_for_vpc
  cleanup_instance_groups_for_vpc
  cleanup_firewall_rules_for_vpc
  cleanup_addresses_for_vpc
}

cleanup_subnets() {
  local subnet attrs network
  for subnet in "${PSC_SUBNET}" "${COMPUTE_SUBNET}" "${CONTROLPLANE_SUBNET}"; do
    [[ -z "${subnet}" ]] && continue
    if ! attrs=$(subnet_attributes "${subnet}"); then
      continue
    fi
    IFS=$'\t' read -r network _ _ <<< "${attrs}"
    if [[ "${network}" != "${VPC_NAME}" ]]; then
      print_warning "Subnet '${subnet}' belongs to VPC '${network:-unknown}', not '${VPC_NAME}'; leaving it in place"
      continue
    fi
    # Only the PRIVATE_SERVICE_CONNECT subnet is used by Service Attachments.
    if [[ "${subnet}" == "${PSC_SUBNET}" ]]; then
      cleanup_service_attachments_for_subnet "${subnet}"
    fi
    print_status "Deleting subnet '${subnet}'..."
    gcloud compute networks subnets delete "${subnet}" \
      --project="${PROJECT_ID}" \
      --region="${REGION}" \
      --quiet
  done
}

cleanup_vpc() {
  if network_exists; then
    print_status "Deleting VPC '${VPC_NAME}'..."
    gcloud compute networks delete "${VPC_NAME}" \
      --project="${PROJECT_ID}" \
      --quiet
  fi
}

cleanup_playwright_env() {
  if [[ ! -f "${PLAYWRIGHT_ENV_FILE}" ]]; then
    return 0
  fi
  if ! jq empty "${PLAYWRIGHT_ENV_FILE}" >/dev/null 2>&1; then
    print_warning "Could not parse ${PLAYWRIGHT_ENV_FILE}; skip config cleanup"
    return 0
  fi

  print_status "Clearing matching QE_INFRA_GCP / PSC_INFRA entries from ${PLAYWRIGHT_ENV_FILE}"
  if ! replace_file_from_stdout "${PLAYWRIGHT_ENV_FILE}" \
    jq --arg vpc "${NON_PSC_VPC_NAME}" \
      --arg psc_vpc "${PSC_VPC_NAME}" \
      --arg psc_enabled "${CREATE_PSC}" \
      '
      if (.QE_INFRA_GCP.VPC_NAME // "") == $vpc then
        del(.QE_INFRA_GCP.VPC_NAME, .QE_INFRA_GCP.CONTROLPLANE_SUBNET, .QE_INFRA_GCP.COMPUTE_SUBNET, .QE_INFRA_GCP.REGION)
      else . end
      | if $psc_enabled == "true" and (.QE_INFRA_GCP.PSC_INFRA.VPC_NAME // "") == $psc_vpc then
          del(.QE_INFRA_GCP.PSC_INFRA)
        else .
        end
      ' "${PLAYWRIGHT_ENV_FILE}"; then
    print_error "Failed to clear QE_INFRA_GCP entries from ${PLAYWRIGHT_ENV_FILE}"
    exit 1
  fi
}

cleanup_named_vpc() {
  local saved_vpc="${VPC_NAME}"
  local saved_router="${ROUTER_NAME}"
  local saved_nat="${NAT_NAME}"
  local saved_cp="${CONTROLPLANE_SUBNET}"
  local saved_compute="${COMPUTE_SUBNET}"
  local saved_psc="${PSC_SUBNET}"

  VPC_NAME=$1
  ROUTER_NAME=$2
  NAT_NAME=$3
  CONTROLPLANE_SUBNET=$4
  COMPUTE_SUBNET=$5
  PSC_SUBNET=$6

  if network_exists; then
    cleanup_vpc_dependents
    cleanup_cloud_nat
    cleanup_subnets
    cleanup_vpc
  else
    print_warning "VPC '${VPC_NAME}' not found; skipping VPC/NAT cleanup"
  fi

  VPC_NAME="${saved_vpc}"
  ROUTER_NAME="${saved_router}"
  NAT_NAME="${saved_nat}"
  CONTROLPLANE_SUBNET="${saved_cp}"
  COMPUTE_SUBNET="${saved_compute}"
  PSC_SUBNET="${saved_psc}"
}

# True when playwright.env.json has any nested FIREWALL_RULES_NAME.
has_firewall_names_in_env() {
  if [[ ! -f "${PLAYWRIGHT_ENV_FILE}" ]]; then
    return 1
  fi
  if ! jq empty "${PLAYWRIGHT_ENV_FILE}" >/dev/null 2>&1; then
    return 1
  fi
  local found
  found=$(jq -r '
    [
      (.QE_INFRA_GCP.FIREWALL_RULES_NAME // ""),
      (.QE_INFRA_GCP.PSC_INFRA.FIREWALL_RULES_NAME // ""),
      (.QE_INFRA_GCP.SHARED_VPC_INFRA.FIREWALL_RULES_NAME // "")
    ] | map(select(length > 0)) | length
  ' "${PLAYWRIGHT_ENV_FILE}" 2>/dev/null || echo 0)
  [[ "${found}" != "0" ]]
}

run_wif_firewall_helper() {
  local action=${1:-create}
  local -a args

  if [[ ! -f "${WIF_FIREWALL_SCRIPT}" ]]; then
    print_error "WIF/firewall helper not found: ${WIF_FIREWALL_SCRIPT}"
    exit 1
  fi

  args=(--project "${PROJECT_ID}" --fw-prefix "${FW_PREFIX}")
  if [[ "${action}" == "cleanup" ]]; then
    args+=(--cleanup)
  else
    args+=(--vpc-name "${NON_PSC_VPC_NAME}" --machine-cidr "${MACHINE_CIDR}" --mode "${FIREWALL_MODE}")
  fi

  [[ -n "${WIF_PUBLIC}" ]] && args+=(--wif-public "${WIF_PUBLIC}")
  [[ -n "${WIF_PRIVATE}" ]] && args+=(--wif-private "${WIF_PRIVATE}")
  [[ -n "${WIF_SHARED}" ]] && args+=(--wif-shared "${WIF_SHARED}")
  [[ -n "${SHARED_HOST_PROJECT_ID}" ]] && args+=(--shared-host-project "${SHARED_HOST_PROJECT_ID}")
  [[ -n "${SHARED_VPC_NAME_FLAG}" ]] && args+=(--shared-vpc-name "${SHARED_VPC_NAME_FLAG}")
  [[ "${UPDATE_WIF}" == "true" && "${action}" != "cleanup" ]] && args+=(--update-wif)
  [[ "${FW_SKIP_PUBLIC}" == "true" ]] && args+=(--skip-public)
  # Explicit --skip-private always wins. On create, also skip private/PSC FW when
  # PSC infra was not created; cleanup keeps existing FW_SKIP_PRIVATE-only behavior.
  if [[ "${FW_SKIP_PRIVATE}" == "true" ]] || \
    { [[ "${action}" != "cleanup" ]] && [[ "${CREATE_PSC}" != "true" ]]; }; then
    args+=(--skip-private)
  fi
  [[ "${FW_SKIP_SHARED}" == "true" ]] && args+=(--skip-shared)
  [[ "${UPDATE_PLAYWRIGHT_ENV}" != "true" ]] && args+=(--skip-env-update)
  # Pass the resolved env path so the child does not fall back to repo-root JSON.
  args+=(--env-file "${PLAYWRIGHT_ENV_FILE}")

  print_status "Running ${WIF_FIREWALL_SCRIPT} (${action})..."
  PLAYWRIGHT_ENV_FILE="${PLAYWRIGHT_ENV_FILE}" bash "${WIF_FIREWALL_SCRIPT}" "${args[@]}"
}

cleanup_infrastructure() {
  local targets="'${NON_PSC_VPC_NAME}'"
  if [[ "${CREATE_PSC}" == "true" ]]; then
    targets="'${NON_PSC_VPC_NAME}' and PSC VPC '${PSC_VPC_NAME}'"
  fi
  print_warning "This will DELETE VPC ${targets} (and related VMs/IGs/forwarding rules/subnets/NAT/Service Attachments) in ${REGION} (${PROJECT_ID}). KMS keys and QE_GCP_KEY_* values are left in place."
  check_prereqs

  # Delete BYO firewall rules before tearing down VPCs they reference.
  # Keep going if OCM firewall lookup fails — otherwise static FIREWALL_RULES_NAME
  # leftovers can block deletion of the ephemeral VPC itself. Still return nonzero
  # afterward so callers know shared-VPC / OCM firewall cleanup was incomplete.
  local fw_cleanup_failed=0
  if has_firewall_names_in_env || [[ "${WITH_FIREWALL}" == "true" ]]; then
    if ! run_wif_firewall_helper cleanup; then
      print_warning "Firewall cleanup failed; continuing with VPC teardown"
      fw_cleanup_failed=1
    fi
  else
    print_status "No FIREWALL_RULES_NAME keys in playwright.env.json; skipping firewall cleanup"
  fi

  if [[ "${CREATE_PSC}" == "true" ]]; then
    cleanup_named_vpc "${PSC_VPC_NAME}" "${ROUTER_NAME}" "${NAT_NAME}" \
      "${CONTROLPLANE_SUBNET}" "${COMPUTE_SUBNET}" "${PSC_SUBNET}"
  fi
  cleanup_named_vpc "${NON_PSC_VPC_NAME}" "${NON_PSC_ROUTER_NAME}" "${NON_PSC_NAT_NAME}" \
    "${NON_PSC_CONTROLPLANE_SUBNET}" "${NON_PSC_COMPUTE_SUBNET}" ""

  if [[ "${UPDATE_PLAYWRIGHT_ENV}" == "true" ]]; then
    cleanup_playwright_env
  else
    print_warning "Skipping playwright.env.json cleanup (UPDATE_PLAYWRIGHT_ENV=false)"
  fi

  if [[ "${fw_cleanup_failed}" -ne 0 ]]; then
    print_error "Cleanup finished with firewall failures (VPC teardown attempted)"
    exit 1
  fi
  print_status "Cleanup completed"
}

main() {
  print_status "Starting GCP VPC (+ optional KMS) setup for OSD GCP tests"
  validate_configured_cidrs
  check_prereqs
  if [[ "${CREATE_PSC}" == "true" ]]; then
    local saved_vpc="${VPC_NAME}"
    VPC_NAME="${PSC_VPC_NAME}"
    create_vpc
    create_subnets
    create_cloud_nat
    VPC_NAME="${saved_vpc}"
  else
    print_warning "Skipping PSC VPC and PSC_INFRA (--psc false)."
  fi
  create_non_psc_vpc
  create_kms

  if validate_resources; then
    print_summary
    update_playwright_env
    if [[ "${WITH_FIREWALL}" == "true" ]]; then
      run_wif_firewall_helper create
    fi
  else
    print_error "Validation failed"
    exit 1
  fi
}

validate_only() {
  validate_configured_cidrs
  check_prereqs
  if validate_resources; then
    print_summary
    update_playwright_env
  else
    exit 1
  fi
}

show_usage() {
  cat <<EOF
Usage: $0 [OPTIONS]

Create a Google Cloud custom VPC for OSD custom-VPC and OSD PSC installs
in asia-south2 (or another region).

Creates:
  - Non-PSC VPC (default: playwright-osd) with control plane and compute subnets
  - PSC VPC (default: playwright-psc-osd) with control plane, compute, and PSC subnets
  - Cloud Router + Cloud NAT on each VPC (outbound internet; recommended for OSD)
  - Cloud KMS key ring + crypto key + service account (for OSD custom encryption; default on)
  - Optional (--with-firewall): WIF configs + BYO firewall rule sets via create-wif-and-firewall-rules.sh

Configuration (CLI or env):
  --project PROJECT_ID          GCP project (default: gcloud config project)
  --region REGION               Region (default: asia-south2)
  --vpc-name NAME               Non-PSC VPC name (default: playwright-osd; PSC VPC: playwright-psc-osd)
  --controlplane-subnet NAME    Control plane subnet name
  --compute-subnet NAME         Compute subnet name
  --psc-subnet NAME             PSC subnet name
  --machine-cidr CIDR           OSD machine CIDR; every subnet must fit inside it (default: 10.0.0.0/16)
  --controlplane-cidr CIDR      Default: 10.0.0.0/20 (must be inside the machine CIDR)
  --compute-cidr CIDR           Default: 10.0.16.0/20 (must be inside the machine CIDR)
  --psc-cidr CIDR               Default: 10.0.32.0/29 (/29 or larger, inside the machine CIDR)
  --psc true|false              Create PSC VPC and PSC_INFRA (default: true)
  --skip-nat                    Do not create Cloud Router / NAT
  --skip-kms                    Do not create Cloud KMS / QE_GCP_KEY_* env keys
  --key-ring-location LOC       KMS key ring location (default: the --region value)
  --key-ring-name NAME          KMS key ring (default: <vpc-name>-keyring)
  --key-name NAME               KMS crypto key (default: <vpc-name>-key)
  --kms-sa-id ID                KMS service account ID (default: <vpc-name>-sa)
  --kms-service-account EMAIL   Use existing SA email (do not create another account)
  --skip-env-update             Do not update playwright.env.json

BYO firewall (optional; runs create-wif-and-firewall-rules.sh):
  --with-firewall               After VPC/KMS, ensure WIFs + create public/PSC/shared FW
  --wif-public NAME             Public WIF (or reuse QE_GCP_WIF_CONFIG from env)
  --wif-private NAME            Private WIF (or reuse QE_GCP_WIF_CONFIG_PRIVATE)
  --wif-shared NAME             Shared VPC WIF (or reuse QE_GCP_WIF_CONFIG_SHARED_VPC)
  --fw-prefix PREFIX            Firewall name prefix (default: test-firewall)
  --firewall-mode manual|auto   Firewall create mode (default: manual)
  --update-wif                  Update existing WIF configs before creating FW
  --skip-fw-public              Skip public firewall create/cleanup
  --skip-fw-private             Skip private/PSC firewall create/cleanup
  --skip-fw-shared              Skip Shared VPC firewall create/cleanup
  --shared-host-project ID      Shared VPC host project for FW helper
  --shared-vpc-name NAME        Shared VPC name for FW helper

Modes:
  --validate-only               Validate existing resources only
  --cleanup                     Delete VPC/NAT and BYO firewall rules when present (DESTRUCTIVE)
  --help                        Show this help

Examples:
  $0 --project my-gcp-project
  $0 --project my-gcp-project --vpc-name jaya-osd-psc-vpc
  $0 --project my-gcp-project --psc false
  $0 --project my-gcp-project --vpc-name test-vpc --region us-west1 --with-firewall \\
     --wif-public test-wif-1 --wif-private test-wif-1-private --wif-shared test-wif-1-shared-vpc
  $0 --project my-gcp-project --validate-only
  $0 --project my-gcp-project --vpc-name jaya-osd-psc-vpc --cleanup
EOF
}

MODE=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --project)
      PROJECT_ID="$2"
      shift 2
      ;;
    --region)
      REGION="$2"
      shift 2
      ;;
    --vpc-name)
      VPC_NAME="$2"
      shift 2
      ;;
    --controlplane-subnet)
      CONTROLPLANE_SUBNET="$2"
      shift 2
      ;;
    --compute-subnet)
      COMPUTE_SUBNET="$2"
      shift 2
      ;;
    --psc-subnet)
      PSC_SUBNET="$2"
      shift 2
      ;;
    --machine-cidr)
      MACHINE_CIDR="$2"
      shift 2
      ;;
    --controlplane-cidr)
      CONTROLPLANE_CIDR="$2"
      shift 2
      ;;
    --compute-cidr)
      COMPUTE_CIDR="$2"
      shift 2
      ;;
    --psc-cidr)
      PSC_CIDR="$2"
      shift 2
      ;;
    --psc)
      case "$2" in
        true|false) CREATE_PSC="$2" ;;
        *)
          print_error "--psc must be true or false"
          exit 1
          ;;
      esac
      shift 2
      ;;
    --skip-nat)
      CREATE_CLOUD_NAT="false"
      shift
      ;;
    --skip-kms)
      CREATE_KMS="false"
      shift
      ;;
    --key-ring-location)
      KEY_RING_LOCATION="$2"
      shift 2
      ;;
    --key-ring-name)
      KEY_RING_NAME="$2"
      shift 2
      ;;
    --key-name)
      KEY_NAME="$2"
      shift 2
      ;;
    --kms-sa-id)
      KMS_SA_ID="$2"
      shift 2
      ;;
    --kms-service-account)
      KMS_SERVICE_ACCOUNT="$2"
      shift 2
      ;;
    --skip-env-update)
      UPDATE_PLAYWRIGHT_ENV="false"
      shift
      ;;
    --with-firewall)
      WITH_FIREWALL="true"
      shift
      ;;
    --wif-public)
      WIF_PUBLIC="$2"
      shift 2
      ;;
    --wif-private)
      WIF_PRIVATE="$2"
      shift 2
      ;;
    --wif-shared)
      WIF_SHARED="$2"
      shift 2
      ;;
    --fw-prefix)
      FW_PREFIX="$2"
      shift 2
      ;;
    --firewall-mode)
      FIREWALL_MODE="$2"
      shift 2
      ;;
    --update-wif)
      UPDATE_WIF="true"
      shift
      ;;
    --skip-fw-public)
      FW_SKIP_PUBLIC="true"
      shift
      ;;
    --skip-fw-private)
      FW_SKIP_PRIVATE="true"
      shift
      ;;
    --skip-fw-shared)
      FW_SKIP_SHARED="true"
      shift
      ;;
    --shared-host-project)
      SHARED_HOST_PROJECT_ID="$2"
      shift 2
      ;;
    --shared-vpc-name)
      SHARED_VPC_NAME_FLAG="$2"
      shift 2
      ;;
    --validate-only)
      MODE="validate"
      shift
      ;;
    --cleanup)
      MODE="cleanup"
      shift
      ;;
    --help|-h)
      show_usage
      exit 0
      ;;
    *)
      print_error "Unknown option: $1"
      show_usage
      exit 1
      ;;
  esac
done

derive_resource_names

case "${MODE}" in
  validate) validate_only ;;
  cleanup)  cleanup_infrastructure ;;
  *)        main ;;
esac

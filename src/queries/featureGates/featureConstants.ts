/*
This file contains all the feature gates used in the OCMUI application.

To add a new feature gate, add an export like this:
     export const VAR_TO_BE_USED_IN_APP = 'feature-name-used-in-unleash';

Then add this constant to the default export below

NOTE:  When adding a new feature gate or changing who has the feature gate enabled/disabled,
Be sure to create/update the feature gate in Unleash:
  * Staging: https://ocm-stage.unleash.devshift.net/projects/default/features
  * Production: https://ocm.unleash.devshift.net/projects/default/features

In addition, update this spreadsheet used by QE testers:
https://docs.google.com/spreadsheets/d/16aMLmHXHGenkDQb82nhnCbCj5OEraWENK6pcaDYG7bw/edit?gid=1338784370#gid=1338784370
*/

export const HYPERSHIFT_WIZARD_FEATURE = 'hypershift-creation-wizard';
export const HCP_USE_UNMANAGED = 'hcp-use-unmanaged-policies';
export const ENABLE_MACHINE_CONFIGURATION = 'enable-machine-configuration';
export const CLI_SSO_AUTHORIZATION = 'cli-sso-authorization';
export const MULTIREGION_PREVIEW_ENABLED = 'multi-region-support';
export const CLUSTER_OWNERSHIP_TRANSFER = 'cluster-ownership-transfer';
export const AUTO_CLUSTER_TRANSFER_OWNERSHIP = 'ocmui-cluster-ownership-transfer';
export const CREATE_CLUSTER_YAML_EDITOR = 'enable-create-cluster-yaml-editor';
export const EDIT_BILLING_ACCOUNT = 'ocmui-edit-billing-account';
export const AWS_BILLING_IN_BOUNDARY = 'ocmui-require-aws-billing-in-boundary';
export const BYPASS_COMPUTE_NODE_COUNT_LIMIT_CLASSIC_OSD_GCP =
  'bypass-compute-node-count-limit-classic-osd-gcp';
export const ENHANCED_HTPASSWRD = 'ocmui-enhanced-htpasswrd';
export const HIDE_RH_MARKETPLACE = 'OCMUI-hide-rh-marketplace';
export const IMDS_SELECTION = 'ocmui-imds-selection';
export const AWS_TAGS_NEW_MP = 'ocmui-aws-tags-new-mp';
export const TABBED_MACHINE_POOL_MODAL = 'ocmui-tabbed-machine-pool-modal';
export const MP_ADDITIONAL_MAINTENANCE_VALUES = 'ocmui-mp-additional-maintenance-values';
export const WINDOWS_LICENSE_INCLUDED = 'ocmui-windows-license-included';
export const PLATFORM_LIGHTSPEED_REBRAND = 'platform.lightspeed-rebrand';
export const CAPACITY_RESERVATION_ID_FIELD = 'ocmui-capacity-reservation-id-field';
export const TABBED_CLUSTERS = 'ocmui-tabbed-clusters';
export const OSD_FOR_GOOGLE_CLOUD = 'ocmui-osd-wizard-for-google-cloud';
export const FIPS_FOR_HYPERSHIFT = 'ocmui-fips-for-hypershift';
export const GCP_DNS_ZONE = 'ocmui-gcp-dns-zone';
export const GCP_BYO_FIREWALL_RULES = 'ocmui-gcp-bring-your-own-firewall-rules';
export const GCP_EXCLUDE_NAMESPACE_SELECTORS = 'ocmui-gcp-exclude-namespace-selectors';
export const HTPASSWD_IMPORT = 'ocmui-htpasswd-import';
export const ENABLE_AUTO_NODE = 'ocmui-enable-auto-node';
export const HCP_LOG_FORWARDING = 'ocmui-hcp-log-forwarding';
export const OCM_ROLE_NO_CONSOLE = 'ocmui-ocm-role-no-console';
export const BILLING_CONTRACT_NOTIFICATION = 'ocmui-billing-contract-notification';
export const HCP_SPOT_INSTANCES = 'ocmui-hcp-spot-instance-support';
export const OCP5_SUPPORT = 'ocmui-ocp5-support';
export const ROVS_REGISTRATION = 'ocmui-rovs-registration';
export const HCP_OVN_IP4_SUBNETS = 'ocmui-hcp-ovn-ip4-subnets';
export const HCP_CUSTOM_COMPONENT_ROUTES = 'ocmui-hcp-custom-component-routes';
export const HCP_AUTOSCALER = 'ocmui-hcp-autoscaler';
export const SEAPLANE_UI = 'ocmui-seaplane';

export const ENABLE_AWS_TAGS_EDITING = false;

export default {
  AUTO_CLUSTER_TRANSFER_OWNERSHIP,
  HYPERSHIFT_WIZARD_FEATURE,
  HCP_USE_UNMANAGED,
  ENABLE_MACHINE_CONFIGURATION,
  CLI_SSO_AUTHORIZATION,
  MULTIREGION_PREVIEW_ENABLED,
  CLUSTER_OWNERSHIP_TRANSFER,
  CREATE_CLUSTER_YAML_EDITOR,
  EDIT_BILLING_ACCOUNT,
  AWS_BILLING_IN_BOUNDARY,
  BYPASS_COMPUTE_NODE_COUNT_LIMIT_CLASSIC_OSD_GCP,
  ENHANCED_HTPASSWRD,
  HIDE_RH_MARKETPLACE,
  IMDS_SELECTION,
  AWS_TAGS_NEW_MP,
  TABBED_MACHINE_POOL_MODAL,
  MP_ADDITIONAL_MAINTENANCE_VALUES,
  WINDOWS_LICENSE_INCLUDED,
  PLATFORM_LIGHTSPEED_REBRAND,
  CAPACITY_RESERVATION_ID_FIELD,
  TABBED_CLUSTERS,
  OSD_FOR_GOOGLE_CLOUD,
  FIPS_FOR_HYPERSHIFT,
  GCP_DNS_ZONE,
  GCP_BYO_FIREWALL_RULES,
  GCP_EXCLUDE_NAMESPACE_SELECTORS,
  HTPASSWD_IMPORT,
  ENABLE_AUTO_NODE,
  HCP_LOG_FORWARDING,
  OCM_ROLE_NO_CONSOLE,
  BILLING_CONTRACT_NOTIFICATION,
  HCP_SPOT_INSTANCES,
  OCP5_SUPPORT,
  ROVS_REGISTRATION,
  HCP_OVN_IP4_SUBNETS,
  HCP_CUSTOM_COMPONENT_ROUTES,
  HCP_AUTOSCALER,
  SEAPLANE_UI,
} as const;

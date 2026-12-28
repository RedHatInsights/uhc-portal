import type { AugmentedCluster } from '~/types/types';

const modals = {
  ADD_NOTIFICATION_CONTACT: 'add-notification-contact',
  ARCHIVE_CLUSTER: 'archive-cluster',
  DELETE_CLUSTER: 'delete-cluster',
  DELETE_MACHINE_POOL: 'delete-machine-pool',
  DELETE_PROTECTION: 'delete-protection',
  EDIT_APPLICATION_INGRESS: 'edit-application-ingress',
  EDIT_AUTO_NODE: 'edit-auto-node',
  EDIT_CLUSTER_AUTOSCALING_V2: 'edit-cluster-autoscaling-v2',
  EDIT_CLUSTER_INGRESS: 'edit-cluster-ingress',
  EDIT_CLUSTER_WIDE_PROXY: 'EDIT_CLUSTER_WIDE_PROXY',
  EDIT_CONSOLE_URL: 'edit-console-url',
  EDIT_DISPLAY_NAME: 'edit-display-name',
  EDIT_MACHINE_POOL: 'edit-machine-pool',
  EDIT_LOG_FORWARDING: 'edit-log-forwarding',
  EDIT_SPOT_INTERRUPTION: 'edit-spot-interruption',
  EDIT_SUBSCRIPTION_SETTINGS: 'edit-subscription-settings',
  ACCESS_REQUEST_DETAILS: 'accessRequest-details',
  HIBERNATE_CLUSTER: 'hibernate-cluster',
  OCM_ROLES: 'ocm-roles',
  REGISTER_CLUSTER_ERROR: 'register-cluster-error',
  RESUME_CLUSTER: 'resume-cluster',
  SCALE_CLUSTER: 'edit-cluster',
  TRANSFER_CLUSTER_OWNERSHIP: 'transfer-cluster-ownership',
  TRANSFER_CLUSTER_OWNERSHIP_AUTO: 'transfer-cluster-ownership-auto',
  UNARCHIVE_CLUSTER: 'unarchive-cluster',
  UPDATE_MACHINE_POOL_VERSION: 'update-machine-pool-version',
  UPGRADE_TRIAL_CLUSTER: 'upgrade-trial-cluster',
  UPGRADE_WIZARD: 'upgrade-wizard',
  ADD_HTPASSWD_USER: 'ADD_HTPASSWD_USER',
  EDIT_HTPASSWD_USER: 'EDIT_HTPASSWD_USER',
  BULK_DELETE_HTPASSWD_USER: 'BULK_DELETE_HTPASSWD_USER',
  DELETE_HTPASSWD_USER: 'DELETE_HTPASSWD_USER',
  UPLOAD_HTPASSWD_FILE: 'UPLOAD_HTPASSWD_FILE',
  OVERVIEW_BILLING_ACCOUNT: 'overview-billing-account',
} as const;

export default modals;

export type ModalName = (typeof modals)[keyof typeof modals];

/** Fill in per modal as each one migrates off Redux */
export type ModalDataMap = {
  [modals.ADD_NOTIFICATION_CONTACT]: unknown;
  [modals.ARCHIVE_CLUSTER]: unknown;
  [modals.DELETE_CLUSTER]: unknown;
  [modals.DELETE_MACHINE_POOL]: unknown;
  [modals.DELETE_PROTECTION]: unknown;
  [modals.EDIT_APPLICATION_INGRESS]: unknown;
  [modals.EDIT_AUTO_NODE]: unknown;
  [modals.EDIT_CLUSTER_AUTOSCALING_V2]: unknown;
  [modals.EDIT_CLUSTER_INGRESS]: unknown;
  [modals.EDIT_CLUSTER_WIDE_PROXY]: unknown;
  [modals.EDIT_CONSOLE_URL]: unknown;
  [modals.EDIT_DISPLAY_NAME]: unknown;
  [modals.EDIT_MACHINE_POOL]: unknown;
  [modals.EDIT_LOG_FORWARDING]: unknown;
  [modals.EDIT_SPOT_INTERRUPTION]: unknown;
  [modals.EDIT_SUBSCRIPTION_SETTINGS]: unknown;
  [modals.ACCESS_REQUEST_DETAILS]: unknown;
  [modals.HIBERNATE_CLUSTER]: unknown;
  [modals.OCM_ROLES]: unknown;
  [modals.REGISTER_CLUSTER_ERROR]: unknown;
  [modals.RESUME_CLUSTER]: unknown;
  [modals.SCALE_CLUSTER]: unknown;
  [modals.TRANSFER_CLUSTER_OWNERSHIP]: unknown;
  [modals.TRANSFER_CLUSTER_OWNERSHIP_AUTO]: unknown;
  [modals.UNARCHIVE_CLUSTER]: unknown;
  [modals.UPDATE_MACHINE_POOL_VERSION]: unknown;
  [modals.UPGRADE_TRIAL_CLUSTER]: unknown;
  [modals.UPGRADE_WIZARD]: unknown;
  [modals.ADD_HTPASSWD_USER]: unknown;
  [modals.EDIT_HTPASSWD_USER]: unknown;
  [modals.BULK_DELETE_HTPASSWD_USER]: unknown;
  [modals.DELETE_HTPASSWD_USER]: unknown;
  [modals.UPLOAD_HTPASSWD_FILE]: unknown;
  [modals.OVERVIEW_BILLING_ACCOUNT]: {
    billingAccount: string;
    cluster: AugmentedCluster | undefined;
  };
};

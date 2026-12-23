import type {
  AugmentedCluster,
  ClusterFromSubscription,
  ClusterWithPermissions,
} from '~/types/types';

export const ADD_NOTIFICATION_CONTACT = 'add-notification-contact';
export const ARCHIVE_CLUSTER = 'archive-cluster';
export const DELETE_CLUSTER = 'delete-cluster';
export const DELETE_MACHINE_POOL = 'delete-machine-pool';
export const DELETE_PROTECTION = 'delete-protection';
export const EDIT_APPLICATION_INGRESS = 'edit-application-ingress';
export const EDIT_AUTO_NODE = 'edit-auto-node';
export const EDIT_CLUSTER_AUTOSCALING_V2 = 'edit-cluster-autoscaling-v2';
export const EDIT_CLUSTER_INGRESS = 'edit-cluster-ingress';
export const EDIT_CLUSTER_WIDE_PROXY = 'EDIT_CLUSTER_WIDE_PROXY';
export const EDIT_CONSOLE_URL = 'edit-console-url';
export const EDIT_DISPLAY_NAME = 'edit-display-name';
export const EDIT_MACHINE_POOL = 'edit-machine-pool';
export const EDIT_LOG_FORWARDING = 'edit-log-forwarding';
export const EDIT_SPOT_INTERRUPTION = 'edit-spot-interruption';
export const EDIT_SUBSCRIPTION_SETTINGS = 'edit-subscription-settings';
export const ACCESS_REQUEST_DETAILS = 'accessRequest-details';
export const HIBERNATE_CLUSTER = 'hibernate-cluster';
export const OCM_ROLES = 'ocm-roles';
export const OVERVIEW_BILLING_ACCOUNT = 'overview-billing-account';
export const REGISTER_CLUSTER_ERROR = 'register-cluster-error';
export const RESUME_CLUSTER = 'resume-cluster';
export const SCALE_CLUSTER = 'edit-cluster';
export const TRANSFER_CLUSTER_OWNERSHIP = 'transfer-cluster-ownership';
export const TRANSFER_CLUSTER_OWNERSHIP_AUTO = 'transfer-cluster-ownership-auto';
export const UNARCHIVE_CLUSTER = 'unarchive-cluster';
export const UPDATE_MACHINE_POOL_VERSION = 'update-machine-pool-version';
export const UPGRADE_TRIAL_CLUSTER = 'upgrade-trial-cluster';
export const UPGRADE_WIZARD = 'upgrade-wizard';
export const ADD_HTPASSWD_USER = 'ADD_HTPASSWD_USER';
export const EDIT_HTPASSWD_USER = 'EDIT_HTPASSWD_USER';
export const BULK_DELETE_HTPASSWD_USER = 'BULK_DELETE_HTPASSWD_USER';
export const DELETE_HTPASSWD_USER = 'DELETE_HTPASSWD_USER';
export const UPLOAD_HTPASSWD_FILE = 'UPLOAD_HTPASSWD_FILE';

export type EditDisplayNameModalData = ClusterFromSubscription & {
  shouldDisplayClusterName?: boolean;
};

export type EditConsoleURLModalData = ClusterWithPermissions & {
  shouldDisplayClusterName?: boolean;
  /** Some list/detail payloads flatten console URL onto the cluster object. */
  console_url?: string;
};

export type ModalDataMap = {
  [ADD_NOTIFICATION_CONTACT]: unknown;
  [ARCHIVE_CLUSTER]: unknown;
  [DELETE_CLUSTER]: unknown;
  [DELETE_MACHINE_POOL]: unknown;
  [DELETE_PROTECTION]: unknown;
  [EDIT_APPLICATION_INGRESS]: unknown;
  [EDIT_AUTO_NODE]: unknown;
  [EDIT_CLUSTER_AUTOSCALING_V2]: unknown;
  [EDIT_CLUSTER_INGRESS]: unknown;
  [EDIT_CLUSTER_WIDE_PROXY]: unknown;
  [EDIT_CONSOLE_URL]: EditConsoleURLModalData;
  [EDIT_DISPLAY_NAME]: EditDisplayNameModalData;
  [EDIT_MACHINE_POOL]: unknown;
  [EDIT_LOG_FORWARDING]: unknown;
  [EDIT_SPOT_INTERRUPTION]: undefined;
  [EDIT_SUBSCRIPTION_SETTINGS]: unknown;
  [ACCESS_REQUEST_DETAILS]: unknown;
  [HIBERNATE_CLUSTER]: unknown;
  [OCM_ROLES]: unknown;
  [OVERVIEW_BILLING_ACCOUNT]: { billingAccount: string; cluster: AugmentedCluster | undefined };
  [REGISTER_CLUSTER_ERROR]: unknown;
  [RESUME_CLUSTER]: unknown;
  [SCALE_CLUSTER]: unknown;
  [TRANSFER_CLUSTER_OWNERSHIP]: unknown;
  [TRANSFER_CLUSTER_OWNERSHIP_AUTO]: unknown;
  [UNARCHIVE_CLUSTER]: unknown;
  [UPDATE_MACHINE_POOL_VERSION]: unknown;
  [UPGRADE_TRIAL_CLUSTER]: unknown;
  [UPGRADE_WIZARD]: unknown;
  [ADD_HTPASSWD_USER]: unknown;
  [EDIT_HTPASSWD_USER]: unknown;
  [BULK_DELETE_HTPASSWD_USER]: unknown;
  [DELETE_HTPASSWD_USER]: unknown;
  [UPLOAD_HTPASSWD_FILE]: unknown;
};

export type ModalName = keyof ModalDataMap;

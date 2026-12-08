import { normalizedProducts } from '~/common/subscriptionTypes';
import { getAPIRequest } from '~/services/apiRequest';
import { getClusterServiceForRegion } from '~/services/clusterService';
import { getSsoClusterListApiConfig } from '~/services/ssoClusterListApi';
import { SubscriptionCommonFieldsStatus, type Subscription } from '~/types/accounts_mgmt.v1';
import type { ClusterWithPermissions } from '~/types/types';

import { assistedService } from '../../../services';

import { buildSearchClusterQuery } from './useFetchClustersHelpers';

type SeaplaneCluster = {
  metadata?: {
    creationTimestamp?: string;
    name?: string;
    uid?: string;
  };
  spec?: {
    platform?: { aws?: { region?: string } };
    release?: { image?: string };
  };
  status?: {
    conditions?: Array<{
      message?: string;
      reason?: string;
      status?: string;
      type?: string;
    }>;
    phase?: string;
    version?: string | { history?: Array<{ state?: string; version?: string }> };
  };
};

type SeaplaneClusterList = {
  items?: SeaplaneCluster[];
  total?: number;
};

const getOpenShiftVersion = (cluster: SeaplaneCluster) => {
  const versionStatus = cluster.status?.version;
  const statusVersion =
    typeof versionStatus === 'string'
      ? versionStatus
      : versionStatus?.history?.find((entry) => entry.state === 'Completed')?.version ||
        versionStatus?.history?.[0]?.version;

  return statusVersion || cluster.spec?.release?.image?.match(/:(\d+\.\d+\.\d+)/)?.[1];
};

const getOcmState = (cluster: SeaplaneCluster) => {
  const conditions = cluster.status?.conditions || [];
  const available = conditions.find((condition) => condition.type === 'Available');
  const degraded = conditions.find((condition) => condition.type === 'Degraded');
  const progressing = conditions.find((condition) => condition.type === 'Progressing');

  if (degraded?.status === 'True') {
    return {
      state: 'error',
      description: degraded.message || degraded.reason || 'Degraded',
    };
  }
  if (available?.status === 'True') {
    return { state: 'ready', description: available.message || 'Ready' };
  }

  if (progressing?.status === 'True') {
    return {
      state: 'installing',
      description: progressing.message || progressing.reason || 'Provisioning',
    };
  }

  switch (cluster.status?.phase) {
    case 'Ready':
      return { state: 'ready', description: 'Ready' };
    case 'Deleting':
      return { state: 'uninstalling', description: 'Deleting' };
    case 'WaitingForPlacement':
      return { state: 'waiting', description: 'Waiting for placement' };
    case 'Provisioning':
      return { state: 'installing', description: 'Provisioning' };
    default:
      return { state: 'unknown', description: 'Unknown' };
  }
};

const toClusterListRow = (cluster: SeaplaneCluster): ClusterWithPermissions => {
  const name = cluster.metadata?.name || cluster.metadata?.uid || 'Unknown cluster';
  // Seaplane Cluster metadata.name is the resource identifier accepted by its detail API.
  const id = name;
  const { state, description } = getOcmState(cluster);
  const openshiftVersion = getOpenShiftVersion(cluster);
  const subscription = {
    id,
    cluster_id: id,
    display_name: name,
    managed: true,
    plan: { id: normalizedProducts.ROSA_HyperShift, type: normalizedProducts.ROSA },
    status: SubscriptionCommonFieldsStatus.Active,
  } as Subscription;

  return {
    id,
    name,
    external_id: cluster.metadata?.uid,
    creation_timestamp: cluster.metadata?.creationTimestamp,
    cloud_provider: { id: 'aws' },
    region: { id: cluster.spec?.platform?.aws?.region },
    product: { id: normalizedProducts.ROSA_HyperShift, type: normalizedProducts.ROSA },
    managed: true,
    hypershift: { enabled: true },
    openshift_version: openshiftVersion,
    version: { raw_id: openshiftVersion, available_upgrades: [] },
    state,
    status: {
      state,
      description,
      limited_support_reason_count: 0,
    },
    metrics: { upgrade: { state: undefined, version: undefined } },
    subscription,
  } as unknown as ClusterWithPermissions;
};

export const fetchSeaplaneClusters = async (limit: number, offset: number) => {
  const config = getSsoClusterListApiConfig();
  if (!config) {
    return { seaplaneClusters: [], total: 0 };
  }

  const response = await getAPIRequest(config.apiBaseUrl).get<SeaplaneClusterList>(
    'v0/renderedhostedclusters',
    {
      params: { limit: Math.min(limit, 100), offset },
      headers: { 'X-Amz-Caller-Arn': config.callerArn },
    },
  );

  return {
    seaplaneClusters: (response.data.items || []).map(toClusterListRow),
    total: response.data.total || 0,
  };
};

export const fetchManagedClusters = async (
  managedSubscriptions: Subscription[],
  region?: string,
) => {
  if (!managedSubscriptions || managedSubscriptions.length === 0) {
    return { managedClusters: [] };
  }
  const clusterService = getClusterServiceForRegion(
    region === 'global' || !region ? undefined : region,
  );

  const clustersSearchQuery = buildSearchClusterQuery(managedSubscriptions, 'cluster_id');

  const response = await clusterService.searchClusters(clustersSearchQuery);
  return { managedClusters: response.data?.items };
};

export const fetchAIClusters = async (subscriptionIds: string[]) => {
  if (!subscriptionIds || subscriptionIds.length === 0) {
    return { aiClusters: [] };
  }

  const response = await assistedService.getAIClustersBySubscription(subscriptionIds);
  return { aiClusters: response.data };
};

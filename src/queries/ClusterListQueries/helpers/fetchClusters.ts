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
    hostedCluster?: {
      platform?: { aws?: { region?: string } };
      release?: { image?: string };
    };
  };
  status?: {
    phase?: string;
    version?: string;
  };
};

type SeaplaneClusterList = {
  items?: SeaplaneCluster[];
  total?: number;
};

const getOpenShiftVersion = (cluster: SeaplaneCluster) =>
  cluster.status?.version ||
  cluster.spec?.hostedCluster?.release?.image?.match(/:(\d+\.\d+\.\d+)/)?.[1];

const getOcmState = (phase?: string) => {
  switch (phase) {
    case 'Ready':
      return 'ready';
    case 'Deleting':
      return 'uninstalling';
    case 'WaitingForPlacement':
      return 'waiting';
    case 'Provisioning':
      return 'installing';
    default:
      return 'unknown';
  }
};

const toClusterListRow = (cluster: SeaplaneCluster): ClusterWithPermissions => {
  const name = cluster.metadata?.name || cluster.metadata?.uid || 'Unknown cluster';
  // Seaplane Cluster metadata.name is the resource identifier accepted by its detail API.
  const id = name;
  const state = getOcmState(cluster.status?.phase);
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
    region: { id: cluster.spec?.hostedCluster?.platform?.aws?.region },
    product: { id: normalizedProducts.ROSA_HyperShift, type: normalizedProducts.ROSA },
    managed: true,
    hypershift: { enabled: true },
    openshift_version: openshiftVersion,
    version: { raw_id: openshiftVersion, available_upgrades: [] },
    state,
    status: {
      state,
      description: cluster.status?.phase,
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

  const response = await getAPIRequest(config.apiBaseUrl).get<SeaplaneClusterList>('v0/clusters', {
    params: { limit: Math.min(limit, 100), offset },
    headers: { 'X-Amz-Caller-Arn': config.callerArn },
  });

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

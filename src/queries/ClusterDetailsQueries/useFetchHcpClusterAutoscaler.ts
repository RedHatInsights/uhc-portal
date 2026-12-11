import { useQuery } from '@tanstack/react-query';

import { formatErrorData } from '~/queries/helpers';
import { queryConstants } from '~/queries/queriesConstants';
import clusterService, { getClusterServiceForRegion } from '~/services/clusterService';

export const useFetchHcpClusterAutoscaler = (clusterId: string, region?: string) => {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: [
      queryConstants.FETCH_CLUSTER_DETAILS_QUERY_KEY,
      'hcpClusterAutoscaler',
      clusterId,
      region,
    ],
    queryFn: async () => {
      const service = region ? getClusterServiceForRegion(region) : clusterService;
      const response = await service.getClusterAutoscaler(clusterId);
      return response.data;
    },
    enabled: !!clusterId,
    retry: false,
  });

  return {
    autoscaler: data,
    isLoading,
    isError,
    error: isError ? formatErrorData(isLoading, isError, error).error : null,
  };
};

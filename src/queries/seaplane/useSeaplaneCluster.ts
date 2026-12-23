import { useQuery } from '@tanstack/react-query';

import { getAPIRequest } from '~/services/apiRequest';
import type { SeaplaneCluster } from '~/components/clusters/SeaplaneClusterDetails/types';

const SEAPLANE_API_BASE = '/prod/sso/api/';

// TODO: replace with ARN fetched from the Platform API once ARN association endpoint is available
const SEAPLANE_CALLER_ARN = 'arn:aws:iam::TODO:user/TODO';

export const useSeaplaneCluster = (id: string) =>
  useQuery({
    queryKey: ['seaplaneCluster', id],
    queryFn: async () => {
      const response = await getAPIRequest(SEAPLANE_API_BASE).get<SeaplaneCluster>(
        `v0/clusters/${id}`,
        { headers: { 'X-Amz-Caller-Arn': SEAPLANE_CALLER_ARN } },
      );
      return response.data;
    },
    enabled: Boolean(id),
  });

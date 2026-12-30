import axios from 'axios';
import { useQuery } from '@tanstack/react-query';

import config from '~/config';
import type { SeaplaneCluster } from '~/components/clusters/SeaplaneClusterDetails/types';

// Use a plain axios instance — Seaplane auth is handled via cs_jwt cookie + X-Amz-Caller-Arn header,
// not OCM's authInterceptor (which would double the URL by prepending apiGateway on top of baseURL).
const seaplaneClient = axios.create();

const getSeaplaneBase = () =>
  config.envOverride === 'mockdata' ? '/mockdata/prod/sso/api/' : '/prod/sso/api/';

// TODO: replace with ARN fetched from the Platform API once ARN association endpoint is available
const SEAPLANE_CALLER_ARN = 'arn:aws:iam::767438687542:user/egilman-ocm';

export const useSeaplaneCluster = (id: string) =>
  useQuery({
    queryKey: ['seaplaneCluster', id],
    queryFn: async () => {
      const response = await seaplaneClient.get<SeaplaneCluster>(
        `${getSeaplaneBase()}v0/clusters/${id}`,
        { headers: { 'X-Amz-Caller-Arn': SEAPLANE_CALLER_ARN } },
      );
      return response.data;
    },
    enabled: Boolean(id),
  });

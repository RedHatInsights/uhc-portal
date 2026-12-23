import React from 'react';

import * as Sentry from '@sentry/browser';
import { useQuery } from '@tanstack/react-query';

import { AugmentedDemoExperience } from '~/components/RosaHandsOn/augmentedModelTypes';
import demoExperienceService from '~/components/RosaHandsOn/demoExperienceService';

import {
  DEMO_EXPERIENCE_QUERY_KEY,
  getDemoExperienceRefetchInterval,
} from './demoExperiencePolling';

export const useFetchDemoExperience = () => {
  const hasReportedError = React.useRef(false);

  const { data, isPending, isError, isLoadingError, isRefetchError, error, isFetching, refetch } =
    useQuery({
      queryKey: DEMO_EXPERIENCE_QUERY_KEY,
      queryFn: async (): Promise<AugmentedDemoExperience> => {
        const response = await demoExperienceService.getDemoExperience();
        return response.data;
      },
      retry: false,
      refetchInterval: (query) => getDemoExperienceRefetchInterval(query.state.data),
    });

  // Report the first load or refetch failure once; later poll failures stay quiet.
  React.useEffect(() => {
    if ((isLoadingError || isRefetchError) && error && !hasReportedError.current) {
      hasReportedError.current = true;
      Sentry.captureException(error);
    }
  }, [isLoadingError, isRefetchError, error]);

  return {
    data,
    isPending,
    isFetching,
    isError,
    isLoadingError,
    // Exposed for tests that need to trigger a refetch failure with cached data.
    refetch,
    // Full-page error only for the initial failure (isLoadingError). Refetch errors keep data.
    error: isLoadingError ? error : null,
  };
};

import { useMutation } from '@tanstack/react-query';

import { queryClient } from '~/components/App/queryClient';
import { AugmentedDemoExperience } from '~/components/RosaHandsOn/augmentedModelTypes';
import demoExperienceService from '~/components/RosaHandsOn/demoExperienceService';

import { DEMO_EXPERIENCE_QUERY_KEY } from './demoExperiencePolling';

export const useRequestDemoExperience = () => {
  const { data, isPending, isError, error, mutateAsync, reset, isSuccess } = useMutation({
    mutationKey: ['requestRosaHandsOnDemo'],
    mutationFn: async (): Promise<AugmentedDemoExperience> => {
      const response = await demoExperienceService.requestExperience();
      return response.data;
    },
    onSuccess: async (demoExperience) => {
      // Cancel first so a late GET cannot overwrite the POST seed (and stop polling).
      // revert: false — do not restore pre-fetch cache after abort; we replace it next.
      await queryClient.cancelQueries({
        queryKey: DEMO_EXPERIENCE_QUERY_KEY,
        revert: false,
      });
      queryClient.setQueryData(DEMO_EXPERIENCE_QUERY_KEY, demoExperience);
    },
  });

  return {
    data,
    isPending,
    isError,
    error,
    mutateAsync,
    reset,
    isSuccess,
  };
};

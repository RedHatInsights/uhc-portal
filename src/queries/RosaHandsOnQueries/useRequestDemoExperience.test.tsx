import React from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { queryClient as appQueryClient } from '~/components/App/queryClient';
import { DemoExperienceStatusEnum } from '~/components/RosaHandsOn/DemoExperienceModels';
import demoExperienceService from '~/components/RosaHandsOn/demoExperienceService';
import { renderHook, waitFor } from '~/testUtils';

import { DEMO_EXPERIENCE_QUERY_KEY } from './demoExperiencePolling';
import { useRequestDemoExperience } from './useRequestDemoExperience';

jest.mock('~/components/RosaHandsOn/demoExperienceService', () => ({
  __esModule: true,
  default: {
    getDemoExperience: jest.fn(),
    requestExperience: jest.fn(),
  },
}));

const createWrapper = (queryClient: QueryClient) =>
  function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };

describe('useRequestDemoExperience', () => {
  const availableExperience = {
    status: DemoExperienceStatusEnum.Available,
    quota: { current: 0, limit: 3 },
  };
  const deployingExperience = {
    status: DemoExperienceStatusEnum.Deploying,
    quota: { current: 1, limit: 3 },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    appQueryClient.clear();
  });

  it('requests an experience and seeds the demo experience query cache', async () => {
    (demoExperienceService.requestExperience as jest.Mock).mockResolvedValue({
      data: deployingExperience,
    });

    const { result } = renderHook(() => useRequestDemoExperience(), {
      wrapper: createWrapper(appQueryClient),
    });

    await result.current.mutateAsync();

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(demoExperienceService.requestExperience).toHaveBeenCalledTimes(1);
    expect(appQueryClient.getQueryData(DEMO_EXPERIENCE_QUERY_KEY)).toEqual(deployingExperience);
  });

  it('cancels in-flight fetches before seeding so a late GET cannot overwrite the POST body', async () => {
    let resolveStaleGet: (value: typeof availableExperience) => void = () => undefined;
    const staleGetPromise = new Promise<typeof availableExperience>((resolve) => {
      resolveStaleGet = resolve;
    });

    appQueryClient.setQueryData(DEMO_EXPERIENCE_QUERY_KEY, availableExperience);

    const fetchPromise = appQueryClient.fetchQuery({
      queryKey: DEMO_EXPERIENCE_QUERY_KEY,
      queryFn: async () => staleGetPromise,
    });

    (demoExperienceService.requestExperience as jest.Mock).mockResolvedValue({
      data: deployingExperience,
    });

    const { result } = renderHook(() => useRequestDemoExperience(), {
      wrapper: createWrapper(appQueryClient),
    });

    await result.current.mutateAsync();

    await waitFor(() => {
      expect(appQueryClient.getQueryData(DEMO_EXPERIENCE_QUERY_KEY)).toEqual(deployingExperience);
    });

    resolveStaleGet(availableExperience);
    await fetchPromise.catch(() => undefined);

    expect(appQueryClient.getQueryData(DEMO_EXPERIENCE_QUERY_KEY)).toEqual(deployingExperience);
  });

  it('exposes the error when the request fails', async () => {
    const mockError = new Error('request failed');
    (demoExperienceService.requestExperience as jest.Mock).mockRejectedValue(mockError);

    const { result } = renderHook(() => useRequestDemoExperience(), {
      wrapper: createWrapper(appQueryClient),
    });

    await expect(result.current.mutateAsync()).rejects.toThrow('request failed');

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });

    expect(result.current.error).toEqual(mockError);
  });
});

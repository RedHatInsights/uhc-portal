import React from 'react';

import * as Sentry from '@sentry/browser';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { DemoExperienceStatusEnum } from '~/components/RosaHandsOn/DemoExperienceModels';
import demoExperienceService from '~/components/RosaHandsOn/demoExperienceService';
import { renderHook, waitFor } from '~/testUtils';

import { useFetchDemoExperience } from './useFetchDemoExperience';

jest.mock('~/components/RosaHandsOn/demoExperienceService', () => ({
  __esModule: true,
  default: {
    getDemoExperience: jest.fn(),
  },
}));

jest.mock('@sentry/browser', () => ({
  captureException: jest.fn(),
}));

const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

const createWrapper = (queryClient: QueryClient) =>
  function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };

describe('useFetchDemoExperience', () => {
  const mockDemoExperience = {
    status: DemoExperienceStatusEnum.Available,
    quota: { current: 0, limit: 3 },
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns the demo experience from the service', async () => {
    (demoExperienceService.getDemoExperience as jest.Mock).mockResolvedValue({
      data: mockDemoExperience,
    });
    const queryClient = createQueryClient();

    const { result } = renderHook(() => useFetchDemoExperience(), {
      wrapper: createWrapper(queryClient),
    });

    await waitFor(() => {
      expect(result.current.isPending).toBe(false);
    });

    expect(result.current.data).toEqual(mockDemoExperience);
    expect(result.current.isLoadingError).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('surfaces an error when the initial fetch fails and reports it to Sentry once', async () => {
    const mockError = new Error('failed to load');
    (demoExperienceService.getDemoExperience as jest.Mock).mockRejectedValue(mockError);
    const queryClient = createQueryClient();

    const { result } = renderHook(() => useFetchDemoExperience(), {
      wrapper: createWrapper(queryClient),
    });

    await waitFor(() => {
      expect(result.current.isLoadingError).toBe(true);
    });

    expect(result.current.data).toBeUndefined();
    expect(result.current.error).toEqual(mockError);
    expect(Sentry.captureException).toHaveBeenCalledTimes(1);
    expect(Sentry.captureException).toHaveBeenCalledWith(mockError);
  });

  it('keeps cached data and does not surface a page error when a refetch fails', async () => {
    const refetchError = new Error('refetch failed');
    let callCount = 0;
    (demoExperienceService.getDemoExperience as jest.Mock).mockImplementation(() => {
      callCount += 1;
      if (callCount === 1) {
        return Promise.resolve({ data: mockDemoExperience });
      }
      return Promise.reject(refetchError);
    });
    const queryClient = createQueryClient();

    const { result } = renderHook(() => useFetchDemoExperience(), {
      wrapper: createWrapper(queryClient),
    });

    await waitFor(() => {
      expect(result.current.data).toEqual(mockDemoExperience);
    });

    await result.current.refetch();

    await waitFor(() => {
      expect(Sentry.captureException).toHaveBeenCalledWith(refetchError);
    });

    expect(result.current.data).toEqual(mockDemoExperience);
    expect(result.current.isLoadingError).toBe(false);
    expect(result.current.error).toBeNull();
    expect(Sentry.captureException).toHaveBeenCalledTimes(1);
  });
});

import clusterService, { getClusterServiceForRegion } from '~/services/clusterService';
import { renderHook, waitFor } from '~/testUtils';

import { useFetchClusterAutoscaler } from './useFetchClusterAutoscaler';

jest.mock('~/services/clusterService', () => ({
  __esModule: true,
  default: {
    getClusterAutoscaler: jest.fn(),
  },
  getClusterServiceForRegion: jest.fn(),
}));

jest.mock('~/components/clusters/common/clusterAutoScalingValues', () => ({
  getCompleteFormClusterAutoscaling: jest.fn((data) => data),
}));

const mockGetClusterAutoscaler = clusterService.getClusterAutoscaler as jest.Mock;
const mockGetClusterServiceForRegion = getClusterServiceForRegion as jest.Mock;

describe('useFetchClusterAutoscaler', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('does not fetch when the user cannot view the cluster autoscaler', async () => {
    const { result } = renderHook(() =>
      useFetchClusterAutoscaler('cluster-id', undefined, false, false),
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(mockGetClusterAutoscaler).not.toHaveBeenCalled();
    expect(mockGetClusterServiceForRegion).not.toHaveBeenCalled();
  });

  it('fetches the autoscaler when the user can view it', async () => {
    mockGetClusterAutoscaler.mockResolvedValue({
      data: { max_node_provision_time: '15m' },
    });

    const { result } = renderHook(() =>
      useFetchClusterAutoscaler('cluster-id', undefined, false, true),
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(mockGetClusterAutoscaler).toHaveBeenCalledWith('cluster-id');
    expect(result.current.hasClusterAutoscaler).toBe(true);
  });
});

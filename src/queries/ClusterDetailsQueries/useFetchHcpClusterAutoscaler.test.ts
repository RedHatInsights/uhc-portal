import clusterService, { getClusterServiceForRegion } from '~/services/clusterService';
import { renderHook, waitFor } from '~/testUtils';
import { ClusterAutoscaler } from '~/types/clusters_mgmt.v1';

import { useFetchHcpClusterAutoscaler } from './useFetchHcpClusterAutoscaler';

jest.mock('~/services/clusterService', () => ({
  __esModule: true,
  default: {
    getClusterAutoscaler: jest.fn(),
  },
  getClusterServiceForRegion: jest.fn(),
}));

const mockGetClusterAutoscaler = clusterService.getClusterAutoscaler as jest.Mock;
const mockGetClusterServiceForRegion = getClusterServiceForRegion as jest.Mock;

const autoscaler: ClusterAutoscaler = {
  max_node_provision_time: '15m',
  resource_limits: { max_nodes_total: 100 },
};

describe('useFetchHcpClusterAutoscaler', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('returns the autoscaler when no region is provided', async () => {
    mockGetClusterAutoscaler.mockResolvedValue({ data: autoscaler });

    const { result } = renderHook(() => useFetchHcpClusterAutoscaler('cluster-id'));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(mockGetClusterServiceForRegion).not.toHaveBeenCalled();
    expect(mockGetClusterAutoscaler).toHaveBeenCalledWith('cluster-id');
    expect(result.current.autoscaler).toEqual(autoscaler);
    expect(result.current.isError).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('fetches the autoscaler from the regional service when a region is provided', async () => {
    const regionalGetClusterAutoscaler = jest.fn().mockResolvedValue({ data: autoscaler });
    mockGetClusterServiceForRegion.mockReturnValue({
      getClusterAutoscaler: regionalGetClusterAutoscaler,
    });

    const { result } = renderHook(() => useFetchHcpClusterAutoscaler('cluster-id', 'us-west-2'));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(mockGetClusterServiceForRegion).toHaveBeenCalledWith('us-west-2');
    expect(regionalGetClusterAutoscaler).toHaveBeenCalledWith('cluster-id');
    expect(mockGetClusterAutoscaler).not.toHaveBeenCalled();
    expect(result.current.autoscaler).toEqual(autoscaler);
  });

  it('exposes an error when the autoscaler request fails', async () => {
    mockGetClusterAutoscaler.mockRejectedValue(new Error('network error'));

    const { result } = renderHook(() => useFetchHcpClusterAutoscaler('cluster-id'));

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });

    expect(result.current.autoscaler).toBeUndefined();
    expect(result.current.error).toBeTruthy();
  });
});

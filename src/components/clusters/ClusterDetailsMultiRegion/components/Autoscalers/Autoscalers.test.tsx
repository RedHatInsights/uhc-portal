import React from 'react';

import { useFetchHcpClusterAutoscaler } from '~/queries/ClusterDetailsQueries/useFetchHcpClusterAutoscaler';
import { checkAccessibility, render, screen } from '~/testUtils';
import { ClusterAutoscaler } from '~/types/clusters_mgmt.v1';

import { Autoscalers } from './Autoscalers';

jest.mock('~/queries/ClusterDetailsQueries/useFetchHcpClusterAutoscaler', () => ({
  useFetchHcpClusterAutoscaler: jest.fn(),
}));

const mockUseFetchHcpClusterAutoscaler = useFetchHcpClusterAutoscaler as jest.Mock;

const enabledAutoscaler: ClusterAutoscaler = {
  max_node_provision_time: '15m',
  max_pod_grace_period: 600,
  pod_priority_threshold: -10,
  balancing_ignored_labels: ['custom.label/zone', 'custom.label/name'],
  expanders: ['Priority', 'LeastWaste'],
  max_free_difference_ratio: '0.1',
  kube_client_qps: 200,
  kube_client_burst: 300,
  resource_limits: { max_nodes_total: 100 },
  scale_down: {
    enabled: true,
    unneeded_time: '10m',
    utilization_threshold: '0.5',
    delay_after_add: '10m',
    delay_after_delete: '0s',
    delay_after_failure: '3m',
  },
};

const renderAutoscalers = () => render(<Autoscalers clusterId="cluster-id" region="us-east-1" />);

describe('<Autoscalers />', () => {
  it('displays the API values when scale down is enabled', () => {
    mockUseFetchHcpClusterAutoscaler.mockReturnValue({
      autoscaler: enabledAutoscaler,
      isLoading: false,
      isError: false,
      error: null,
    });

    renderAutoscalers();

    expect(screen.getByRole('heading', { name: 'Cluster autoscaler' })).toBeInTheDocument();
    expect(screen.getByText('Priority, LeastWaste')).toBeInTheDocument();
    expect(screen.getByText('Enabled')).toBeInTheDocument();
    expect(screen.getByText('Node unneeded time')).toBeInTheDocument();
    expect(screen.getByText('Node utilization threshold')).toBeInTheDocument();
    expect(screen.getByText('Delay after node added')).toBeInTheDocument();
    expect(screen.getByText('Delay after node deleted')).toBeInTheDocument();
    expect(screen.getByText('Delay after node deletion failure')).toBeInTheDocument();
  });

  it('shows N/A when a value is missing or a list is empty', () => {
    mockUseFetchHcpClusterAutoscaler.mockReturnValue({
      autoscaler: {
        max_pod_grace_period: 0,
        pod_priority_threshold: -10,
        balancing_ignored_labels: [],
        resource_limits: { max_nodes_total: 0 },
      },
      isLoading: false,
      isError: false,
      error: null,
    });

    renderAutoscalers();

    expect(screen.getByText('Labels ignored for node balancing')).toBeInTheDocument();
    expect(screen.getByText('Expanders')).toBeInTheDocument();
    expect(screen.getAllByText('N/A')).toHaveLength(6);
    expect(screen.getByText('-10')).toBeInTheDocument();
    expect(screen.getAllByText('0')).toHaveLength(2);
  });

  it('omits the scale-down rows when scale down is disabled', () => {
    mockUseFetchHcpClusterAutoscaler.mockReturnValue({
      autoscaler: {
        ...enabledAutoscaler,
        scale_down: { enabled: false },
      },
      isLoading: false,
      isError: false,
      error: null,
    });

    renderAutoscalers();

    expect(screen.getByText('Scale down configuration')).toBeInTheDocument();
    expect(screen.getByText('Disabled')).toBeInTheDocument();
    expect(screen.queryByText('Node unneeded time')).not.toBeInTheDocument();
    expect(screen.queryByText('Node utilization threshold')).not.toBeInTheDocument();
    expect(screen.queryByText('Delay after node added')).not.toBeInTheDocument();
    expect(screen.queryByText('Delay after node deleted')).not.toBeInTheDocument();
    expect(screen.queryByText('Delay after node deletion failure')).not.toBeInTheDocument();
  });

  it('shows an empty state when no cluster autoscaler is configured', () => {
    mockUseFetchHcpClusterAutoscaler.mockReturnValue({
      autoscaler: undefined,
      isLoading: false,
      isError: false,
      error: null,
    });

    renderAutoscalers();

    expect(
      screen.getByText('No cluster autoscaler is configured for this cluster.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Cluster autoscaler' })).not.toBeInTheDocument();
  });

  it('shows an alert when the cluster autoscaler request fails', () => {
    mockUseFetchHcpClusterAutoscaler.mockReturnValue({
      autoscaler: undefined,
      isLoading: false,
      isError: true,
      error: { errorMessage: 'The autoscaler could not be loaded' },
    });

    renderAutoscalers();

    expect(screen.getByText('Error retrieving cluster autoscaler')).toBeInTheDocument();
  });

  it('shows a loading spinner when the cluster autoscaler request is in progress', () => {
    mockUseFetchHcpClusterAutoscaler.mockReturnValue({
      autoscaler: undefined,
      isLoading: true,
      isError: false,
      error: null,
    });

    renderAutoscalers();

    expect(screen.getByLabelText('Loading...')).toBeInTheDocument();
  });

  it('is accessible when the configuration is shown', async () => {
    mockUseFetchHcpClusterAutoscaler.mockReturnValue({
      autoscaler: enabledAutoscaler,
      isLoading: false,
      isError: false,
      error: null,
    });

    const { container } = renderAutoscalers();

    await checkAccessibility(container);
  });
});

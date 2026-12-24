import React from 'react';

import type { Meta, StoryObj } from '@storybook/react-webpack5';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { queryConstants } from '~/queries/queriesConstants';
import type { ClusterAutoscaler } from '~/types/clusters_mgmt.v1';

import { Autoscalers } from './Autoscalers';

const STORY_CLUSTER_ID = 'storybook-hcp-cluster';
const STORY_REGION = 'us-west-2';

const baseAutoscaler: ClusterAutoscaler = {
  max_node_provision_time: '15m',
  max_pod_grace_period: 600,
  pod_priority_threshold: -10,
  balancing_ignored_labels: [],
  expanders: ['Priority', 'LeastWaste'],
  max_free_difference_ratio: '0.1',
  kube_client_qps: 200,
  kube_client_burst: 300,
  resource_limits: { max_nodes_total: 100 },
};

const scaleDownEnabledAutoscaler: ClusterAutoscaler = {
  ...baseAutoscaler,
  scale_down: {
    enabled: true,
    unneeded_time: '10m',
    utilization_threshold: '0.5',
    delay_after_add: '10m',
    delay_after_delete: '0s',
    delay_after_failure: '3m',
  },
};

const scaleDownDisabledAutoscaler: ClusterAutoscaler = {
  ...baseAutoscaler,
  scale_down: { enabled: false },
};

function buildQueryClient(autoscaler: ClusterAutoscaler) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnMount: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
      },
    },
  });
  queryClient.setQueryData(
    [
      queryConstants.FETCH_CLUSTER_DETAILS_QUERY_KEY,
      'hcpClusterAutoscaler',
      STORY_CLUSTER_ID,
      STORY_REGION,
    ],
    autoscaler,
  );
  return queryClient;
}

type StoryShellProps = {
  autoscaler?: ClusterAutoscaler;
};

/**
 * Renders {@link Autoscalers} with a seeded react-query cache so the tab content
 * does not call the network.
 */
function AutoscalersStoryShell({ autoscaler = scaleDownEnabledAutoscaler }: StoryShellProps) {
  const queryClient = React.useMemo(() => buildQueryClient(autoscaler), [autoscaler]);

  return (
    <QueryClientProvider client={queryClient}>
      <Autoscalers clusterId={STORY_CLUSTER_ID} region={STORY_REGION} />
    </QueryClientProvider>
  );
}

const meta = {
  title: 'ClusterDetails/Autoscalers',
  component: AutoscalersStoryShell,
  parameters: {
    docs: {
      description: {
        component:
          'Read-only HCP cluster Autoscalers tab. Scale-down Enabled shows the extra scale-down rows; Disabled omits them. `Labels ignored for node balancing` uses an empty list so N/A is visible.',
      },
    },
  },
  decorators: [
    (Story) => (
      <div style={{ margin: '0 .5em 2em', maxWidth: '56rem' }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof AutoscalersStoryShell>;

export default meta;

type Story = StoryObj<typeof AutoscalersStoryShell>;

export const ScaleDownEnabled: Story = {
  name: 'Scale down enabled',
  args: {
    autoscaler: scaleDownEnabledAutoscaler,
  },
};

export const ScaleDownDisabled: Story = {
  name: 'Scale down disabled',
  args: {
    autoscaler: scaleDownDisabledAutoscaler,
  },
};

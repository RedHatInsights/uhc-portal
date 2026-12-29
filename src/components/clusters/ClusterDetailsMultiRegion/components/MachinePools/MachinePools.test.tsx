import React from 'react';

import { normalizedProducts } from '~/common/subscriptionTypes';
import fixtures from '~/components/clusters/ClusterDetailsMultiRegion/__tests__/ClusterDetails.fixtures';
import { useFetchClusterAutoscaler } from '~/queries/ClusterDetailsQueries/MachinePoolTab/ClusterAutoscaler/useFetchClusterAutoscaler';
import { screen, withState } from '~/testUtils';

import MachinePools from './MachinePools';

// --- Module mocks ---

jest.mock('~/redux/actions/userActions', () => ({
  getOrganizationAndQuota: jest.fn(() => ({ type: 'GET_ORG_AND_QUOTA_MOCK' })),
}));

jest.mock('./machinePoolsSelectors', () => ({
  hasMachinePoolsQuotaSelector: jest.fn(() => true),
  hasOrgLevelBypassPIDsLimitCapability: jest.fn(() => false),
}));

jest.mock(
  '~/queries/ClusterDetailsQueries/MachinePoolTab/MachineTypes/useFetchMachineTypes',
  () => ({
    useFetchMachineTypes: jest.fn(() => ({
      data: { types: {}, typesByID: {} },
      isLoading: false,
      isError: false,
      error: null,
      refetch: jest.fn(),
    })),
  }),
);

jest.mock('~/queries/ClusterDetailsQueries/MachinePoolTab/useFetchMachineOrNodePools', () => ({
  useFetchMachineOrNodePools: jest.fn(() => ({
    data: [],
    isLoading: false,
    isError: false,
    error: null,
    refetch: jest.fn(),
  })),
}));

jest.mock(
  '~/queries/ClusterDetailsQueries/MachinePoolTab/ClusterAutoscaler/useFetchClusterAutoscaler',
  () => ({
    useFetchClusterAutoscaler: jest.fn(() => ({
      data: null,
      isLoading: false,
      hasClusterAutoscaler: false,
      isStale: false,
      isRefetching: false,
    })),
    refetchClusterAutoscalerData: jest.fn(),
  }),
);

jest.mock('~/queries/ClusterDetailsQueries/MachinePoolTab/useDeleteMachinePool', () => ({
  useDeleteMachinePool: jest.fn(() => ({
    mutate: jest.fn(),
    isPending: false,
    isError: false,
    isSuccess: false,
    error: null,
  })),
}));

jest.mock('./UpdateMachinePools', () => ({
  UpdateAllMachinePools: () => null,
  UpdateMachinePoolModal: () => null,
}));

jest.mock('./components/EditMachinePoolModal/EditMachinePoolModal', () => ({
  __esModule: true,
  default: ({ onClose }: { onClose: () => void }) => (
    <button type="button" onClick={onClose}>
      Close modal
    </button>
  ),
}));

// --- Fixtures ---

const cluster = {
  ...fixtures.clusterDetails.cluster,
  machinePoolsActions: { update: true },
};

const useFetchClusterAutoscalerMock = useFetchClusterAutoscaler as jest.Mock;

const viewPermissionMessage = 'You do not have permission to view the cluster autoscaler.';

// --- Tests ---

describe('<MachinePools />', () => {
  describe('auto-refresh guard — Redux modal sync', () => {
    it('opens EDIT_MACHINE_POOL in Redux when Add machine pool is clicked', async () => {
      const testState = withState({});
      const { user } = testState.render(<MachinePools cluster={cluster} />);

      await user.click(screen.getByRole('button', { name: 'Add machine pool' }));

      expect(testState.getState().modal.modalName).toBe('edit-machine-pool');
    });

    it('clears Redux modal when the modal is closed', async () => {
      const testState = withState({});
      const { user } = testState.render(<MachinePools cluster={cluster} />);

      await user.click(screen.getByRole('button', { name: 'Add machine pool' }));
      expect(testState.getState().modal.modalName).toBe('edit-machine-pool');

      await user.click(screen.getByRole('button', { name: 'Close modal' }));
      expect(testState.getState().modal.modalName).toBeNull();
    });
  });

  describe('cluster autoscaler permissions', () => {
    const rosaClassicCluster = {
      ...cluster,
      product: { id: normalizedProducts.ROSA },
      hypershift: { enabled: false },
    };

    const renderMachinePools = (clusterOverrides: Record<string, boolean>) =>
      withState({}).render(
        <MachinePools cluster={{ ...rosaClassicCluster, ...clusterOverrides }} />,
      );

    it('enables Cluster autoscaling settings on ROSA classic when the user can view the autoscaler', async () => {
      renderMachinePools({
        canViewClusterAutoscaler: true,
        canEditClusterAutoscaler: false,
      });

      const editButton = await screen.findByRole('button', {
        name: 'Cluster autoscaling settings',
      });
      expect(editButton).not.toHaveAttribute('aria-disabled');
      expect(useFetchClusterAutoscalerMock).toHaveBeenCalledWith(
        cluster.id,
        undefined,
        false,
        true,
      );
    });

    it('disables Cluster autoscaling settings with a tooltip on ROSA classic when the user cannot view the autoscaler', async () => {
      const { user } = renderMachinePools({
        canViewClusterAutoscaler: false,
        canEditClusterAutoscaler: false,
      });

      const editButton = await screen.findByRole('button', {
        name: 'Cluster autoscaling settings',
      });
      expect(editButton).toHaveAttribute('aria-disabled', 'true');
      expect(useFetchClusterAutoscalerMock).toHaveBeenCalledWith(
        cluster.id,
        undefined,
        false,
        false,
      );

      await user.hover(editButton);
      expect(await screen.findByRole('tooltip')).toHaveTextContent(viewPermissionMessage);
    });

    it('hides Cluster autoscaling settings on ROSA HCP', () => {
      withState({}).render(
        <MachinePools
          cluster={{
            ...cluster,
            product: { id: normalizedProducts.ROSA },
            hypershift: { enabled: true },
            canViewClusterAutoscaler: true,
            canEditClusterAutoscaler: true,
          }}
        />,
      );

      expect(
        screen.queryByRole('button', { name: 'Cluster autoscaling settings' }),
      ).not.toBeInTheDocument();
    });
  });
});

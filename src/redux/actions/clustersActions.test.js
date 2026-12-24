import { accountsService, clusterService } from '../../services';
import * as clusterServiceModule from '../../services/clusterService';
import { clustersConstants } from '../constants';
import { INVALIDATE_ACTION } from '../reduxHelpers';

import { clustersActions } from './clustersActions';

jest.mock('../../services/accountsService');
jest.mock('../../services/authorizationsService');
jest.mock('../../services/clusterService', () => {
  const mockClusterService = {
    postNewCluster: jest.fn(),
    getInstallableVersions: jest.fn(),
    postUpgradeSchedule: jest.fn().mockResolvedValue('response'),
    postControlPlaneUpgradeSchedule: jest.fn().mockResolvedValue('response'),
    getUpgradeSchedules: jest.fn().mockResolvedValue({ data: { items: [] } }),
    getControlPlaneUpgradeSchedules: jest.fn().mockResolvedValue({ data: { items: [] } }),
    getUpgradeScheduleState: jest.fn().mockResolvedValue({ data: 'ready' }),
  };
  return {
    __esModule: true,
    default: mockClusterService,
    getClusterServiceForRegion: jest.fn(() => mockClusterService),
  };
});

describe('clustersActions', () => {
  let mockDispatch;
  beforeEach(() => {
    mockDispatch = jest.fn();
  });

  describe('invalidateClusters', () => {
    it('dispatches successfully', () => {
      const result = clustersActions.invalidateClusters();
      expect(result).toEqual(
        expect.objectContaining({
          type: INVALIDATE_ACTION(clustersConstants.GET_CLUSTERS),
        }),
      );
    });
  });

  describe('createCluster', () => {
    it('dispatches successfully', () => {
      const fakeParams = { fake: 'params' };
      clustersActions.createCluster(fakeParams)(mockDispatch);
      expect(mockDispatch).toHaveBeenCalledWith({
        payload: expect.anything(),
        type: clustersConstants.CREATE_CLUSTER,
      });
    });

    it('calls clusterService.postNewCluster', () => {
      const fakeParams = { fake: 'params' };
      clustersActions.createCluster(fakeParams)(mockDispatch);
      expect(clusterService.postNewCluster).toHaveBeenCalledWith(fakeParams);
    });

    it('calls regionalClusterService.postNewCluster when regionalId exists', async () => {
      const fakeCluster = { fake: 'params' };
      const fakeUpgradeSchedule = { fake: 'params' };
      const fakeRegionalId = 'aws.ap-southeast-1.stage';
      const mockedPostNewCluster = jest.fn();
      const mockGetClusterServiceForRegion = jest.spyOn(
        clusterServiceModule,
        'getClusterServiceForRegion',
      );
      mockGetClusterServiceForRegion.mockReturnValue({
        postNewCluster: mockedPostNewCluster,
        postUpgradeSchedule: jest.fn().mockResolvedValue('response'),
        postControlPlaneUpgradeSchedule: jest.fn().mockResolvedValue('response'),
        getUpgradeSchedules: jest.fn().mockResolvedValue({ data: { items: [] } }),
        getControlPlaneUpgradeSchedules: jest.fn().mockResolvedValue({ data: { items: [] } }),
        getUpgradeScheduleState: jest.fn().mockResolvedValue({ data: 'ready' }),
      });
      mockedPostNewCluster.mockResolvedValue({ data: { id: 'cluster-id' } });

      clustersActions.createCluster(fakeCluster, fakeUpgradeSchedule, fakeRegionalId)(mockDispatch);
      const createAction = mockDispatch.mock.calls.find(
        (call) => call[0].type === clustersConstants.CREATE_CLUSTER,
      );
      await createAction?.[0].payload;

      expect(mockGetClusterServiceForRegion).toHaveBeenCalledWith(fakeRegionalId);
      expect(mockedPostNewCluster).toHaveBeenCalledWith(fakeCluster);
    });
  });

  describe('fetchClusterDetails', () => {
    beforeEach(() => {
      accountsService.getSubscription.mockResolvedValue({ data: { status: 'Deprovisioned' } });
    });

    it('dispatches successfully', async () => {
      const result = clustersActions.fetchClusterDetails();
      await result.payload;
      expect(result).toEqual({
        type: clustersConstants.GET_CLUSTER_DETAILS,
        payload: expect.anything(),
      });
    });

    it('calls clusterService.getClusterDetails', async () => {
      const fakeParams = { fake: 'params' };
      const result = clustersActions.fetchClusterDetails(fakeParams);
      await result.payload;
      expect(accountsService.getSubscription).toHaveBeenCalledWith(fakeParams);
    });
  });

  describe('resetCreatedClusterResponse', () => {
    it('dispatches successfully', () => {
      const result = clustersActions.resetCreatedClusterResponse();
      expect(result).toEqual({
        type: clustersConstants.RESET_CREATED_CLUSTER_RESPONSE,
      });
    });
  });

  describe('getInstallableVersions', () => {
    it('calls cluster service getInstallableVersions action with HCP', () => {
      const isRosa = true;
      const isMarketplaceGcp = true;
      const isHCP = true;
      clustersActions.getInstallableVersions({ isRosa, isMarketplaceGcp, isHCP });
      expect(clusterService.getInstallableVersions).toHaveBeenCalledWith({
        isRosa,
        isMarketplaceGcp,
        isHCP,
      });
    });
  });
});

import { clusterService } from '../../services';

import { groupByCloudProvider, machineTypesActions } from './machineTypesActions';

jest.mock('../../services/clusterService');

describe('machineTypesActions', () => {
  describe('getMachineTypes', () => {
    it('calls clusterService.getMachineTypes', async () => {
      clusterService.getMachineTypes.mockResolvedValue({ data: { items: [] } });
      await machineTypesActions.getMachineTypes().payload;
      expect(clusterService.getMachineTypes).toHaveBeenCalled();
    });
  });

  describe('groupByCloudProvider', () => {
    it('groups machine types by cloud provider id', () => {
      const machineTypes = [
        {
          id: 'foo',
          cloud_provider: { id: 'aws' },
          size: 'small',
          category: 'general_purpose',
          generic_name: 'standard-4',
        },
        {
          id: 'bar',
          cloud_provider: { id: 'aws' },
          size: 'small',
          category: 'general_purpose',
          generic_name: 'standard-4',
        },
        {
          id: 'baz',
          cloud_provider: { id: 'gcp' },
          size: 'small',
          category: 'general_purpose',
          generic_name: 'standard-4',
        },
      ];
      const byProvider = groupByCloudProvider(machineTypes);
      expect(byProvider).toEqual({
        aws: [
          {
            id: 'foo',
            cloud_provider: { id: 'aws' },
            size: 'small',
            category: 'general_purpose',
            generic_name: 'standard-4',
          },
          {
            id: 'bar',
            cloud_provider: { id: 'aws' },
            size: 'small',
            category: 'general_purpose',
            generic_name: 'standard-4',
          },
        ],
        gcp: [
          {
            id: 'baz',
            cloud_provider: { id: 'gcp' },
            size: 'small',
            category: 'general_purpose',
            generic_name: 'standard-4',
          },
        ],
      });
    });
  });
});

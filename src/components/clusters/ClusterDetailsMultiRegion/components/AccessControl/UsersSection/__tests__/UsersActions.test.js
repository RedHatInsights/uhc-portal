import { clusterService } from '../../../../../../../services';
import UsersActions from '../UsersActions';
import UsersConstants from '../UsersConstants';

jest.mock('../../../../../../../services/clusterService');

describe('ClusterDetails UserActions', () => {
  let mockDispatch;
  beforeEach(() => {
    mockDispatch = jest.fn();
    clusterService.getClusterGroupUsers.mockResolvedValue({ data: { items: [] } });
    clusterService.addClusterGroupUser.mockResolvedValue({ data: {} });
    clusterService.deleteClusterGroupUser.mockResolvedValue({ data: {} });
  });

  describe('getUsers', () => {
    it('dispatches successfully', async () => {
      UsersActions.getUsers('fake id')(mockDispatch);
      await mockDispatch.mock.calls[0][0].payload;
      expect(mockDispatch).toHaveBeenCalledWith({
        payload: expect.anything(),
        type: UsersConstants.GET_USERS,
      });
    });

    it('calls clusterService.getUsers', async () => {
      UsersActions.getUsers('fake id')(mockDispatch);
      await mockDispatch.mock.calls[0][0].payload;
      expect(clusterService.getClusterGroupUsers).toHaveBeenCalledWith('fake id');
    });
  });

  describe('addUser', () => {
    it('dispatches successfully', async () => {
      UsersActions.addUser('fake id', 'fake-group', 'fake-user')(mockDispatch);
      await mockDispatch.mock.calls[0][0].payload;
      expect(mockDispatch).toHaveBeenCalledWith({
        payload: expect.anything(),
        type: UsersConstants.ADD_USER,
      });
    });

    it('calls clusterService.addClusterGroupUser', async () => {
      UsersActions.addUser('fake id', 'fake-group', 'fake-user')(mockDispatch);
      await mockDispatch.mock.calls[0][0].payload;
      expect(clusterService.addClusterGroupUser).toHaveBeenCalledWith(
        'fake id',
        'fake-group',
        'fake-user',
      );
    });
  });

  describe('deleteUser', () => {
    it('dispatches successfully', async () => {
      UsersActions.deleteUser('fake id', 'fake-group', 'fake-user')(mockDispatch);
      await mockDispatch.mock.calls[0][0].payload;
      expect(mockDispatch).toHaveBeenCalledWith({
        payload: expect.anything(),
        type: UsersConstants.DELETE_USER,
      });
    });

    it('calls clusterService.getClusterGroupUsers', async () => {
      UsersActions.deleteUser('fake id', 'fake-group', 'fake-user')(mockDispatch);
      await mockDispatch.mock.calls[0][0].payload;
      expect(clusterService.deleteClusterGroupUser).toHaveBeenCalledWith(
        'fake id',
        'fake-group',
        'fake-user',
      );
    });
  });
});

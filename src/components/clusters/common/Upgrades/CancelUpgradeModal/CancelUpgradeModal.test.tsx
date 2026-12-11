import React from 'react';
import * as reactRedux from 'react-redux';

import { useDeleteSchedule } from '~/queries/ClusterDetailsQueries/ClusterSettingsTab/useDeleteSchedule';
import { refetchSchedules } from '~/queries/ClusterDetailsQueries/ClusterSettingsTab/useGetSchedules';
import { invalidateClusterDetailsQueries } from '~/queries/ClusterDetailsQueries/useFetchClusterDetails';
import { checkAccessibility, render, screen } from '~/testUtils';

import { useGlobalState } from '../../../../../redux/hooks/useGlobalState';

import CancelUpgradeModal from './CancelUpgradeModal';

jest.mock('react-redux', () => ({
  ...jest.requireActual('react-redux'),
  useDispatch: jest.fn(),
}));

// Mock the useDeleteSchedule hook
jest.mock('~/queries/ClusterDetailsQueries/ClusterSettingsTab/useDeleteSchedule');

jest.mock('~/queries/ClusterDetailsQueries/ClusterSettingsTab/useGetSchedules', () => ({
  refetchSchedules: jest.fn(),
}));

jest.mock('~/queries/ClusterDetailsQueries/useFetchClusterDetails', () => ({
  invalidateClusterDetailsQueries: jest.fn(),
}));

jest.mock('../../../../../redux/hooks/useGlobalState', () => ({
  useGlobalState: jest.fn(),
}));

jest.mock('../clusterUpgradeActions', () => ({
  clearDeleteScheduleResponse: jest.fn(),
  closeModal: jest.fn(),
  deleteSchedule: jest.fn(),
}));

// Type the mocked modules
const mockUseDeleteSchedule = useDeleteSchedule as jest.Mock;
const mockUseGlobalState = useGlobalState as jest.Mock;
const mockInvalidateClusterDetailsQueries = invalidateClusterDetailsQueries as jest.Mock;
const mockRefetchSchedules = refetchSchedules as jest.Mock;

describe('<CancelUpgradeModal />', () => {
  let mockedDispatch: jest.Mock;
  const useDispatchMock = jest.spyOn(reactRedux, 'useDispatch');

  const scheduleMock = {
    clusterID: 'myClusterId',
    region: 'us-east-1',
    schedule: {
      id: 'myScheduleId',
      version: 'v1.2.3',
      next_run: new Date('2020-11-02').toISOString(),
    },
  };
  const shouldShowModal = true;

  const defaultProps = {
    isHypershift: false,
    clusterID: 'mockedID',
  };

  const mockMutate = jest.fn();
  const mockReset = jest.fn();

  beforeEach(() => {
    mockedDispatch = jest.fn();
    useDispatchMock.mockReturnValue(mockedDispatch);

    mockUseDeleteSchedule.mockReturnValue({
      isPending: false,
      isError: false,
      error: null,
      data: undefined,
      mutate: mockMutate,
      reset: mockReset,
      isSuccess: false,
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('is accessible', async () => {
    mockUseGlobalState.mockReturnValueOnce(shouldShowModal).mockReturnValueOnce(scheduleMock);

    const { container } = render(<CancelUpgradeModal {...defaultProps} />);
    await checkAccessibility(container);
  });

  it('does not render the modal when it is closed', () => {
    mockUseGlobalState
      .mockReturnValueOnce(false) // isOpen
      .mockReturnValueOnce(scheduleMock);

    render(<CancelUpgradeModal {...defaultProps} />);

    expect(screen.queryByText('Cancel update')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel this update' })).not.toBeInTheDocument();
  });

  it('shows the scheduled version and cancel button when the modal is open', () => {
    mockUseGlobalState.mockReturnValueOnce(shouldShowModal).mockReturnValueOnce(scheduleMock);

    render(<CancelUpgradeModal {...defaultProps} />);

    expect(screen.getByText(/This update to version v1.2.3 is scheduled for/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel this update' })).toBeInTheDocument();
    expect(screen.getByTestId('btn-secondary')).toHaveTextContent('Close');
  });

  it('calls deleteSchedule when button is clicked', async () => {
    mockUseGlobalState.mockReturnValue(scheduleMock);
    const { user } = await render(<CancelUpgradeModal {...defaultProps} />);
    expect(mockMutate).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Cancel this update' }));
    expect(mockMutate).toHaveBeenCalledTimes(1);
    expect(mockMutate).toHaveBeenCalledWith('myScheduleId', {
      onSuccess: expect.any(Function),
    });
  });

  it('refetches cluster details and schedules when cancel succeeds', async () => {
    mockUseGlobalState.mockReturnValueOnce(shouldShowModal).mockReturnValueOnce(scheduleMock);
    mockMutate.mockImplementation((_scheduleId, { onSuccess }) => {
      onSuccess();
    });

    const { user } = render(<CancelUpgradeModal {...defaultProps} />);

    await user.click(screen.getByRole('button', { name: 'Cancel this update' }));

    expect(mockInvalidateClusterDetailsQueries).toHaveBeenCalledTimes(1);
    expect(mockRefetchSchedules).toHaveBeenCalledTimes(1);
  });

  it('does not call deleteSchedule when the schedule has no id', async () => {
    const scheduleWithoutId = {
      ...scheduleMock,
      schedule: {
        version: 'v1.2.3',
        next_run: new Date('2020-11-02').toISOString(),
      },
    };
    mockUseGlobalState.mockReturnValueOnce(shouldShowModal).mockReturnValueOnce(scheduleWithoutId);

    const { user } = render(<CancelUpgradeModal {...defaultProps} />);

    await user.click(screen.getByRole('button', { name: 'Cancel this update' }));

    expect(mockMutate).not.toHaveBeenCalled();
  });

  it('renders the schedule details when next_run is missing', () => {
    const scheduleWithoutNextRun = {
      ...scheduleMock,
      schedule: {
        id: 'myScheduleId',
        version: 'v4.15.0',
      },
    };
    mockUseGlobalState
      .mockReturnValueOnce(shouldShowModal)
      .mockReturnValueOnce(scheduleWithoutNextRun);

    render(<CancelUpgradeModal {...defaultProps} />);

    expect(screen.getByText(/This update to version v4.15.0 is scheduled for/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel this update' })).toBeInTheDocument();
  });

  it('hides the cancel button when cancelling the update fails', () => {
    mockUseGlobalState
      .mockReturnValueOnce(true) // isOpen
      .mockReturnValueOnce(scheduleMock); // modal data
    mockUseDeleteSchedule.mockReturnValue({
      isPending: false,
      isError: true,
      error: { message: 'Cannot cancel: upgrade already started' },
      data: undefined,
      mutate: mockMutate,
      reset: mockReset,
      isSuccess: false,
    });

    render(<CancelUpgradeModal {...defaultProps} />);

    expect(screen.getByText('Error cancelling update')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel this update' })).not.toBeInTheDocument();
    expect(screen.getByTestId('btn-secondary')).toHaveTextContent('Close');
  });

  it('closes the modal when the Close button is clicked', async () => {
    mockUseGlobalState.mockReturnValueOnce(shouldShowModal).mockReturnValueOnce(scheduleMock);

    const { user } = render(<CancelUpgradeModal {...defaultProps} />);

    await user.click(screen.getByTestId('btn-secondary'));

    expect(mockReset).toHaveBeenCalledTimes(1);
    expect(mockedDispatch).toHaveBeenCalledWith({ type: 'CLOSE_MODAL' });
  });

  it('clears request state when fulfilled and closes modal', () => {
    mockUseGlobalState
      .mockReturnValueOnce(true) // isOpen: shouldShowModal returns true
      .mockReturnValueOnce(scheduleMock); // schedule
    mockUseDeleteSchedule.mockReturnValueOnce({
      isPending: false,
      isError: false,
      error: null,
      data: undefined,
      mutate: mockMutate,
      reset: mockReset,
      isSuccess: true,
    });

    render(<CancelUpgradeModal isHypershift={false} />);

    // Assert that the dispatch functions are called when fulfilled
    expect(mockReset).toHaveBeenCalled();
    expect(mockedDispatch).toHaveBeenCalledWith({ type: 'CLOSE_MODAL' });
  });
});

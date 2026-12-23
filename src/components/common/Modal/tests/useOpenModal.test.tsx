import React from 'react';
import { useDispatch } from 'react-redux';

import { act, renderHook } from '@testing-library/react';

import { openModal as openReduxModal } from '../ModalActions';
import { ModalProvider, useModal } from '../ModalContext';
import { ARCHIVE_CLUSTER, EDIT_CONSOLE_URL, EDIT_DISPLAY_NAME } from '../modalTypes';
import { useOpenModal } from '../useOpenModal';

jest.mock('react-redux', () => ({
  ...jest.requireActual('react-redux'),
  useDispatch: jest.fn(),
}));

jest.mock('../ModalActions', () => ({
  openModal: jest.fn((name: string, data?: unknown) => ({
    type: 'OPEN_MODAL',
    payload: { name, data },
  })),
}));

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <ModalProvider>{children}</ModalProvider>
);

describe('useOpenModal', () => {
  const dispatch = jest.fn();

  beforeEach(() => {
    (useDispatch as unknown as jest.Mock).mockReturnValue(dispatch);
    jest.clearAllMocks();
  });

  it('opens EditDisplayName via Context and does not dispatch Redux', () => {
    const data = {
      subscription: { id: 'sub-1', display_name: 'cluster' },
    };
    const { result } = renderHook(
      () => ({
        openModal: useOpenModal(),
        modal: useModal(),
      }),
      { wrapper },
    );

    act(() => {
      result.current.openModal(EDIT_DISPLAY_NAME, data);
    });

    expect(result.current.modal.isModalOpen(EDIT_DISPLAY_NAME)).toBe(true);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('opens EditConsoleURL via Context and does not dispatch Redux', () => {
    const data = {
      id: 'cluster-1',
      subscription: { id: 'sub-1' },
    };
    const { result } = renderHook(
      () => ({
        openModal: useOpenModal(),
        modal: useModal(),
      }),
      { wrapper },
    );

    act(() => {
      result.current.openModal(EDIT_CONSOLE_URL, data);
    });

    expect(result.current.modal.isModalOpen(EDIT_CONSOLE_URL)).toBe(true);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('dispatches Redux openModal for unmigrated modal names', () => {
    const data = { subscriptionID: 'sub-1' };
    const { result } = renderHook(() => useOpenModal(), { wrapper });

    act(() => {
      result.current(ARCHIVE_CLUSTER, data);
    });

    expect(openReduxModal).toHaveBeenCalledWith(ARCHIVE_CLUSTER, data);
    expect(dispatch).toHaveBeenCalled();
  });
});

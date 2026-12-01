import React from 'react';

import { act, renderHook } from '@testing-library/react';

import { withState } from '~/testUtils';

import { ModalProvider, useModal } from '../ModalContext';
import { ARCHIVE_CLUSTER, DELETE_CLUSTER } from '../modalTypes';
import { useAnyModalOpen } from '../useAnyModalOpen';

const createWrapper = (reduxState?: object) => {
  const { Wrapper } = withState(reduxState);
  return ({ children }: { children: React.ReactNode }) => (
    <Wrapper>
      <ModalProvider>{children}</ModalProvider>
    </Wrapper>
  );
};

describe('useAnyModalOpen', () => {
  it('returns false when no modal is open in either Redux or Context', () => {
    const { result } = renderHook(() => useAnyModalOpen(), {
      wrapper: createWrapper(),
    });

    expect(result.current).toBe(false);
  });

  it('returns true when a Redux-managed modal is open', () => {
    const { result } = renderHook(() => useAnyModalOpen(), {
      wrapper: createWrapper({ modal: { modalName: ARCHIVE_CLUSTER, data: {} } }),
    });

    expect(result.current).toBe(true);
  });

  it('returns true when a Context-managed modal is open', () => {
    const { result } = renderHook(
      () => ({
        anyModalOpen: useAnyModalOpen(),
        modal: useModal(),
      }),
      { wrapper: createWrapper() },
    );

    act(() => {
      result.current.modal.openModal(ARCHIVE_CLUSTER, undefined);
    });

    expect(result.current.anyModalOpen).toBe(true);
  });

  it('returns true when both a Redux-managed and a Context-managed modal are open', () => {
    const { result } = renderHook(
      () => ({
        anyModalOpen: useAnyModalOpen(),
        modal: useModal(),
      }),
      { wrapper: createWrapper({ modal: { modalName: ARCHIVE_CLUSTER, data: {} } }) },
    );

    act(() => {
      result.current.modal.openModal(DELETE_CLUSTER, undefined);
    });

    expect(result.current.anyModalOpen).toBe(true);
  });

  it('returns false after a Context-managed modal is closed', () => {
    const { result } = renderHook(
      () => ({
        anyModalOpen: useAnyModalOpen(),
        modal: useModal(),
      }),
      { wrapper: createWrapper() },
    );

    act(() => {
      result.current.modal.openModal(ARCHIVE_CLUSTER, undefined);
    });
    act(() => {
      result.current.modal.closeModal();
    });

    expect(result.current.anyModalOpen).toBe(false);
  });
});

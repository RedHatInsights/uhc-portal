import React from 'react';

import { act, renderHook } from '@testing-library/react';

import { ModalProvider, useModal, useModalData } from './ModalContext';
import modals from './modals';

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <ModalProvider>{children}</ModalProvider>
);

describe('ModalContext', () => {
  describe('useModal', () => {
    it('reports isModalOpen as false for all names on initial render', () => {
      const { result } = renderHook(() => useModal(), { wrapper });

      expect(result.current.isModalOpen(modals.ARCHIVE_CLUSTER)).toBe(false);
      expect(result.current.isModalOpen(modals.DELETE_CLUSTER)).toBe(false);
    });

    it('reports isAnyOpen as false on initial render', () => {
      const { result } = renderHook(() => useModal(), { wrapper });

      expect(result.current.isAnyOpen).toBe(false);
    });

    it('reports isModalOpen as true for the opened modal name', () => {
      const { result } = renderHook(() => useModal(), { wrapper });

      act(() => {
        result.current.openModal(modals.ARCHIVE_CLUSTER, undefined);
      });

      expect(result.current.isModalOpen(modals.ARCHIVE_CLUSTER)).toBe(true);
    });

    it('reports isAnyOpen as true after a modal is opened', () => {
      const { result } = renderHook(() => useModal(), { wrapper });

      act(() => {
        result.current.openModal(modals.ARCHIVE_CLUSTER, undefined);
      });

      expect(result.current.isAnyOpen).toBe(true);
    });

    it('reports isModalOpen as false for other names when one modal is open', () => {
      const { result } = renderHook(() => useModal(), { wrapper });

      act(() => {
        result.current.openModal(modals.ARCHIVE_CLUSTER, undefined);
      });

      expect(result.current.isModalOpen(modals.DELETE_CLUSTER)).toBe(false);
    });

    it('reports isModalOpen as false after closeModal is called', () => {
      const { result } = renderHook(() => useModal(), { wrapper });

      act(() => {
        result.current.openModal(modals.ARCHIVE_CLUSTER, undefined);
      });
      act(() => {
        result.current.closeModal();
      });

      expect(result.current.isModalOpen(modals.ARCHIVE_CLUSTER)).toBe(false);
    });

    it('reports isAnyOpen as false after closeModal is called', () => {
      const { result } = renderHook(() => useModal(), { wrapper });

      act(() => {
        result.current.openModal(modals.ARCHIVE_CLUSTER, undefined);
      });
      act(() => {
        result.current.closeModal();
      });

      expect(result.current.isAnyOpen).toBe(false);
    });

    it('switches to the new modal when openModal is called while one is already open', () => {
      const { result } = renderHook(() => useModal(), { wrapper });

      act(() => {
        result.current.openModal(modals.ARCHIVE_CLUSTER, undefined);
      });
      act(() => {
        result.current.openModal(modals.DELETE_CLUSTER, undefined);
      });

      expect(result.current.isModalOpen(modals.ARCHIVE_CLUSTER)).toBe(false);
      expect(result.current.isModalOpen(modals.DELETE_CLUSTER)).toBe(true);
    });
  });

  describe('outside ModalProvider', () => {
    it('returns a no-op fallback from useModal', () => {
      const { result } = renderHook(() => useModal());

      expect(result.current.isAnyOpen).toBe(false);
      expect(result.current.isModalOpen(modals.ARCHIVE_CLUSTER)).toBe(false);
      expect(() => result.current.openModal(modals.ARCHIVE_CLUSTER, undefined)).not.toThrow();
      expect(() => result.current.closeModal()).not.toThrow();
    });

    it('returns null from useModalData', () => {
      const { result } = renderHook(() => useModalData(modals.ARCHIVE_CLUSTER));

      expect(result.current).toBeNull();
    });
  });

  describe('useModalData', () => {
    it('returns the data passed to openModal', () => {
      const data = { clusterId: 'abc-123' };
      const { result } = renderHook(
        () => ({
          modal: useModal(),
          data: useModalData(modals.ARCHIVE_CLUSTER),
        }),
        { wrapper },
      );

      act(() => {
        result.current.modal.openModal(modals.ARCHIVE_CLUSTER, data);
      });

      expect(result.current.data).toEqual(data);
    });

    it('returns null when no modal is open', () => {
      const { result } = renderHook(() => useModalData(modals.ARCHIVE_CLUSTER), { wrapper });

      expect(result.current).toBeNull();
    });

    it('returns null when a different modal is open', () => {
      const { result } = renderHook(
        () => ({
          modal: useModal(),
          data: useModalData(modals.ARCHIVE_CLUSTER),
        }),
        { wrapper },
      );

      act(() => {
        result.current.modal.openModal(modals.DELETE_CLUSTER, undefined);
      });

      expect(result.current.data).toBeNull();
    });

    it('returns null after closeModal is called', () => {
      const { result } = renderHook(
        () => ({
          modal: useModal(),
          data: useModalData(modals.ARCHIVE_CLUSTER),
        }),
        { wrapper },
      );

      act(() => {
        result.current.modal.openModal(modals.ARCHIVE_CLUSTER, { clusterId: 'abc-123' });
      });
      act(() => {
        result.current.modal.closeModal();
      });

      expect(result.current.data).toBeNull();
    });
  });
});

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

import { ModalDataMap, ModalName } from './modalTypes';

type ModalState = { name: null; data: null } | { name: ModalName; data: unknown };

type ModalContextValue = {
  activeModal: ModalState;
  openModal: <K extends ModalName>(name: K, data: ModalDataMap[K]) => void;
  closeModal: () => void;
};

export type UseModalReturn = {
  openModal: <K extends ModalName>(name: K, data: ModalDataMap[K]) => void;
  closeModal: () => void;
  isModalOpen: (name: ModalName) => boolean;
  isAnyOpen: boolean;
};

const defaultState: { name: null; data: null } = { name: null, data: null };

const ModalContext = createContext<ModalContextValue | null>(null);
ModalContext.displayName = 'ModalContext';

export const ModalProvider = ({ children }: { children: React.ReactNode }) => {
  const [activeModal, setActiveModal] = useState<ModalState>(defaultState);

  const openModal = useCallback(<K extends ModalName>(name: K, data: ModalDataMap[K]) => {
    setActiveModal({ name, data });
  }, []);

  const closeModal = useCallback(() => {
    setActiveModal(defaultState);
  }, []);

  // useMemo stabilizes the context value reference so consumers don't re-render
  // when an ancestor of ModalProvider re-renders without changing modal state.
  const value = useMemo(
    () => ({ activeModal, openModal, closeModal }),
    [activeModal, openModal, closeModal],
  );

  return <ModalContext.Provider value={value}>{children}</ModalContext.Provider>;
};

const noProviderFallback: UseModalReturn = {
  openModal: () => {},
  closeModal: () => {},
  isModalOpen: () => false,
  isAnyOpen: false,
};

export const useModal = (): UseModalReturn => {
  const ctx = useContext(ModalContext);
  const isModalOpen = useCallback(
    (name: ModalName) => ctx !== null && ctx.activeModal.name === name,
    [ctx],
  );
  if (!ctx) {
    return noProviderFallback;
  }
  return {
    openModal: ctx.openModal,
    closeModal: ctx.closeModal,
    isModalOpen,
    isAnyOpen: ctx.activeModal.name !== null,
  };
};

// Type predicate that narrows ModalState to the specific modal variant K.
// openModal<K> enforces ModalDataMap[K] at the write side, so name and data
// are always consistent — this predicate makes that invariant explicit to TypeScript.
function isActiveModal<K extends ModalName>(
  state: ModalState,
  name: K,
): state is { name: K; data: ModalDataMap[K] } {
  return state.name === name;
}

export const useModalData = <K extends ModalName>(name: K): ModalDataMap[K] | null => {
  const ctx = useContext(ModalContext);
  if (!ctx) return null;
  if (!isActiveModal(ctx.activeModal, name)) return null;
  return ctx.activeModal.data;
};

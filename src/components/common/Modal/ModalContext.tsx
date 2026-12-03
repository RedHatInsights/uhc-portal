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

const ModalContext = createContext<ModalContextValue>({
  activeModal: defaultState,
  openModal: () => {},
  closeModal: () => {},
});

export const ModalProvider = ({ children }: { children: React.ReactNode }) => {
  const [activeModal, setActiveModal] = useState<ModalState>(defaultState);

  const openModal = useCallback(<K extends ModalName>(name: K, data: ModalDataMap[K]) => {
    setActiveModal({ name, data: data ?? null });
  }, []);

  const closeModal = useCallback(() => {
    setActiveModal(defaultState);
  }, []);

  const value = useMemo(
    () => ({ activeModal, openModal, closeModal }),
    [activeModal, openModal, closeModal],
  );

  return <ModalContext.Provider value={value}>{children}</ModalContext.Provider>;
};

export const useModal = (): UseModalReturn => {
  const { activeModal, openModal, closeModal } = useContext(ModalContext);
  const isModalOpen = useCallback(
    (name: ModalName) => activeModal.name === name,
    [activeModal.name],
  );
  return {
    openModal,
    closeModal,
    isModalOpen,
    isAnyOpen: activeModal.name !== null,
  };
};

export const useModalData = <K extends ModalName>(name: K): ModalDataMap[K] | null => {
  const { activeModal } = useContext(ModalContext);
  if (activeModal.name !== name) return null;
  return activeModal.data;
};

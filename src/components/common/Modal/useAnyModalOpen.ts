import { useGlobalState } from '~/redux/hooks/useGlobalState';

import { useModal } from './ModalContext';

export const useAnyModalOpen = (): boolean => {
  const reduxModalOpen = useGlobalState((state) => !!state.modal.modalName);
  const { isAnyOpen: contextModalOpen } = useModal();
  return reduxModalOpen || contextModalOpen;
};

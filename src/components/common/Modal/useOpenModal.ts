import { useCallback } from 'react';
import { useDispatch } from 'react-redux';

import { openModal as openReduxModal } from './ModalActions';
import { useModal } from './ModalContext';
import { EDIT_CONSOLE_URL, EDIT_DISPLAY_NAME, ModalDataMap, ModalName } from './modalTypes';

/**
 * Modal names that have been migrated off Redux onto Context.
 * Expand this set as each Phase 3 migration PR lands.
 */
export const CONTEXT_MANAGED_MODALS = new Set<ModalName>([EDIT_DISPLAY_NAME, EDIT_CONSOLE_URL]);

/**
 * Temporary bridge during the Redux → Context modal migration.
 * Routes migrated modal names to Context; everything else still goes through Redux.
 */
export const useOpenModal = () => {
  const dispatch = useDispatch();
  const { openModal: openContextModal } = useModal();

  return useCallback(
    (name: string, data?: unknown) => {
      if (name === EDIT_DISPLAY_NAME) {
        openContextModal(EDIT_DISPLAY_NAME, data as ModalDataMap[typeof EDIT_DISPLAY_NAME]);
        return;
      }
      if (name === EDIT_CONSOLE_URL) {
        openContextModal(EDIT_CONSOLE_URL, data as ModalDataMap[typeof EDIT_CONSOLE_URL]);
        return;
      }
      dispatch(openReduxModal(name, data));
    },
    [dispatch, openContextModal],
  );
};

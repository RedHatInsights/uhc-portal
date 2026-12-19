import React from 'react';

import { Form, FormGroup, TextInput } from '@patternfly/react-core';

import getClusterName from '~/common/getClusterName';
import { FormGroupHelperText } from '~/components/common/FormGroupHelperText';
import Modal from '~/components/common/Modal/Modal';
import { useModal, useModalData } from '~/components/common/Modal/ModalContext';
import { EDIT_DISPLAY_NAME } from '~/components/common/Modal/modalTypes';
import { useEditClusterName } from '~/queries/ClusterActionsQueries/useEditClusterName';

import { checkClusterDisplayName } from '../../../../common/validators';
import ErrorBox from '../../../common/ErrorBox';

type EditDisplayNameDialogProps = {
  onClose: () => void;
};

const EditDisplayNameDialog = ({ onClose }: EditDisplayNameDialogProps) => {
  const { closeModal } = useModal();
  const modalData = useModalData(EDIT_DISPLAY_NAME);

  const {
    isSuccess,
    error,
    isError,
    isPending,
    mutate,
    reset: resetResponse,
  } = useEditClusterName();

  const subscriptionID = modalData?.subscription?.id || '';
  const displayName = modalData ? getClusterName(modalData) : '';
  const shouldDisplayClusterName = modalData?.shouldDisplayClusterName || false;

  const [currentDisplayName, setCurrentDisplayName] = React.useState(displayName);

  if (!modalData) {
    return null;
  }

  if (isSuccess) {
    resetResponse();
    closeModal();
    onClose();
  }

  const cancelEdit = () => {
    resetResponse();
    closeModal();
  };

  const validationMessage = checkClusterDisplayName(currentDisplayName);
  const handleSubmit = () => {
    if (!validationMessage) {
      if (currentDisplayName === '') {
        mutate({ subscriptionID, displayName });
      } else {
        mutate({ subscriptionID, displayName: currentDisplayName });
      }
    }
  };

  return (
    <Modal
      title="Edit display name"
      secondaryTitle={shouldDisplayClusterName ? displayName : undefined}
      data-testid="edit-displayname-modal"
      onClose={cancelEdit}
      primaryText="Edit"
      secondaryText="Cancel"
      onPrimaryClick={handleSubmit}
      onSecondaryClick={cancelEdit}
      isPrimaryDisabled={!!validationMessage || currentDisplayName === displayName}
      isPending={isPending}
    >
      <>
        {isError ? <ErrorBox message="Error changing display name" response={error || {}} /> : null}

        <Form
          onSubmit={(e) => {
            handleSubmit();
            e.preventDefault();
          }}
        >
          <FormGroup fieldId="edit-display-name-input">
            <TextInput
              type="text"
              validated={!validationMessage ? 'default' : 'error'}
              value={currentDisplayName}
              placeholder="Enter display name"
              onChange={(_event, newValue) =>
                currentDisplayName === ''
                  ? setCurrentDisplayName(newValue.trim())
                  : setCurrentDisplayName(newValue)
              }
              aria-label="Edit display name"
              id="edit-display-name-input"
            />

            <FormGroupHelperText touched error={validationMessage} />
          </FormGroup>
        </Form>
      </>
    </Modal>
  );
};

export default EditDisplayNameDialog;

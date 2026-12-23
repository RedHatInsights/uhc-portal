import React from 'react';
import PropTypes from 'prop-types';

import { useModal } from '~/components/common/Modal/ModalContext';
import { EDIT_DISPLAY_NAME } from '~/components/common/Modal/modalTypes';
import * as useEditClusterName from '~/queries/ClusterActionsQueries/useEditClusterName';
import { checkAccessibility, render, screen } from '~/testUtils';

import EditDisplayNameDialog from './EditDisplayNameDialog';

const mockedUseEditClusterName = jest.spyOn(useEditClusterName, 'useEditClusterName');

const defaultModalData = {
  subscription: {
    id: 'my-subscription-id',
    display_name: 'my-cluster-name',
  },
  shouldDisplayClusterName: false,
};

// testUtils already wraps ModalProvider — open context data before mounting the dialog.
const OpenModal = ({ name, data, children }) => {
  const { openModal, isModalOpen } = useModal();
  React.useLayoutEffect(() => {
    openModal(name, data);
  }, [openModal, name, data]);
  return isModalOpen(name) ? children : null;
};
OpenModal.propTypes = {
  name: PropTypes.string.isRequired,
  data: PropTypes.object.isRequired,
  children: PropTypes.node.isRequired,
};

const renderDialog = (ui, modalData = defaultModalData) =>
  render(
    <OpenModal name={EDIT_DISPLAY_NAME} data={modalData}>
      {ui}
    </OpenModal>,
  );

describe('<EditDisplayNameDialog />', () => {
  const onClose = jest.fn();
  const resetResponse = jest.fn();
  const mutate = jest.fn();

  const defaultProps = {
    onClose,
  };

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('is accessible when first opened', async () => {
    const { container } = renderDialog(<EditDisplayNameDialog {...defaultProps} />);
    await checkAccessibility(container);
  });

  it('is accessible when an error occurs', async () => {
    mockedUseEditClusterName.mockReturnValue({
      isError: true,
      error: 'I am an error',
    });
    const { container } = renderDialog(<EditDisplayNameDialog {...defaultProps} />);

    expect(screen.getByTestId('alert-error')).toBeInTheDocument();

    await checkAccessibility(container);
  });

  it('is accessible when pending', async () => {
    mockedUseEditClusterName.mockReturnValue({
      isError: false,
      isPending: true,
    });
    const { container } = renderDialog(<EditDisplayNameDialog {...defaultProps} />);

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getByLabelText('Loading...')).toBeInTheDocument();
    await checkAccessibility(container);
  });

  it('when cancelled, closes the modal but does not call onClose', async () => {
    mockedUseEditClusterName.mockReturnValue({
      reset: resetResponse,
      isPending: false,
      isError: false,
    });

    const { user } = renderDialog(<EditDisplayNameDialog {...defaultProps} />);
    expect(resetResponse).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(resetResponse).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByTestId('edit-displayname-modal')).not.toBeInTheDocument();
  });

  it('calls submit when Edit button is clicked', async () => {
    mockedUseEditClusterName.mockReturnValue({
      isError: false,
      isPending: false,
      mutate,
    });

    const { user } = renderDialog(<EditDisplayNameDialog {...defaultProps} />);

    expect(screen.getByRole('button', { name: 'Edit' })).not.toBeEnabled();

    await user.clear(screen.getByRole('textbox'));
    await user.type(screen.getByRole('textbox'), 'my-new-name');

    expect(screen.getByRole('button', { name: 'Edit' })).not.toHaveAttribute('aria-disabled');
    expect(mutate).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Edit' }));
    expect(mutate).toHaveBeenCalledWith({
      displayName: 'my-new-name',
      subscriptionID: 'my-subscription-id',
    });
  });

  it('does not allow blank whitespace to be entered when field is empty', async () => {
    mockedUseEditClusterName.mockReturnValue({
      isError: false,
      isPending: false,
      mutate,
    });

    const { user } = renderDialog(<EditDisplayNameDialog {...defaultProps} />);

    expect(screen.getByRole('button', { name: 'Edit' })).not.toBeEnabled();

    await user.clear(screen.getByRole('textbox'));
    await user.type(screen.getByRole('textbox'), '    ');

    expect(screen.getByRole('button', { name: 'Edit' })).not.toHaveAttribute('aria-disabled');
    expect(mutate).not.toHaveBeenCalled();

    await user.type(screen.getByRole('textbox'), '   my-new-name');
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    expect(mutate).toHaveBeenCalledWith({
      displayName: 'my-new-name',
      subscriptionID: 'my-subscription-id',
    });
  });

  it('once fulfilled calls closeModal, resetResponse, and onClose', () => {
    expect(resetResponse).not.toHaveBeenCalled();

    mockedUseEditClusterName.mockReturnValue({
      reset: resetResponse,
      isError: false,
      isPending: false,
      isSuccess: true,
      mutate,
    });

    renderDialog(<EditDisplayNameDialog {...defaultProps} />);

    expect(resetResponse).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });
});

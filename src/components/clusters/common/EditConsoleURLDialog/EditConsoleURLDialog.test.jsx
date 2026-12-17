import React from 'react';
import PropTypes from 'prop-types';

import { useModal } from '~/components/common/Modal/ModalContext';
import { EDIT_CONSOLE_URL } from '~/components/common/Modal/modalTypes';
import * as useEditConsoleURL from '~/queries/ClusterActionsQueries/useEditConsoleURL';
import { checkAccessibility, render, screen } from '~/testUtils';

import EditConsoleURLDialog from './EditConsoleURLDialog';

const mockedUseEditConsoleURL = jest.spyOn(useEditConsoleURL, 'useEditConsoleURL');

const defaultModalData = {
  id: 'my-cluster-id',
  console_url: 'http://www.consoleURL.com',
  subscription: {
    id: 'my-subscription-id',
    display_name: 'my-cluster-name',
  },
  shouldDisplayClusterName: true,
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
    <OpenModal name={EDIT_CONSOLE_URL} data={modalData}>
      {ui}
    </OpenModal>,
  );

describe('<EditConsoleURLDialog />', () => {
  const onClose = jest.fn();
  const mutate = jest.fn();
  const resetResponse = jest.fn();

  const defaultProps = {
    onClose,
  };

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('is accessible', async () => {
    const { container } = renderDialog(<EditConsoleURLDialog {...defaultProps} />);
    await checkAccessibility(container);
  });

  it('when cancelled, closes the modal but does not call onClose', async () => {
    mockedUseEditConsoleURL.mockReturnValue({
      reset: resetResponse,
      isPending: false,
      isError: false,
    });

    const { user } = renderDialog(<EditConsoleURLDialog {...defaultProps} />);
    expect(resetResponse).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(resetResponse).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByTestId('edit-console-url-dialog')).not.toBeInTheDocument();
  });

  it('submits when user clicks on Save button', async () => {
    mockedUseEditConsoleURL.mockReturnValue({
      reset: resetResponse,
      isPending: false,
      isError: false,
      mutate,
    });

    const { user } = renderDialog(<EditConsoleURLDialog {...defaultProps} />);

    expect(screen.getByRole('button', { name: 'Save' })).not.toBeEnabled();

    await user.clear(screen.getByRole('textbox'));
    await user.type(screen.getByRole('textbox'), 'http://www.my-new-console-url.com');

    expect(screen.getByRole('button', { name: 'Save' })).not.toHaveAttribute('aria-disabled');

    expect(mutate).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(mutate).toHaveBeenCalledWith({
      clusterID: 'my-cluster-id',
      consoleUrl: 'http://www.my-new-console-url.com',
      region: undefined,
      subscriptionID: 'my-subscription-id',
    });
  });

  it('submits with region when user clicks on Save button', async () => {
    mockedUseEditConsoleURL.mockReturnValue({
      reset: resetResponse,
      isPending: false,
      isError: false,
      mutate,
    });

    const modalData = {
      ...defaultModalData,
      subscription: {
        ...defaultModalData.subscription,
        rh_region_id: 'myRegion',
      },
    };

    const { user } = renderDialog(<EditConsoleURLDialog {...defaultProps} />, modalData);

    expect(screen.getByRole('button', { name: 'Save' })).not.toBeEnabled();

    await user.clear(screen.getByRole('textbox'));
    await user.type(screen.getByRole('textbox'), 'http://www.my-new-console-url.com');

    expect(screen.getByRole('button', { name: 'Save' })).not.toHaveAttribute('aria-disabled');

    expect(mutate).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(mutate).toHaveBeenCalledWith({
      clusterID: 'my-cluster-id',
      consoleUrl: 'http://www.my-new-console-url.com',
      region: 'myRegion',
      subscriptionID: 'my-subscription-id',
    });
  });

  it('shows error box when an error occurs', () => {
    mockedUseEditConsoleURL.mockReturnValue({
      reset: resetResponse,
      isPending: false,
      isError: true,
      mutate,
      error: 'I am an error',
    });

    renderDialog(<EditConsoleURLDialog {...defaultProps} />);
    expect(screen.getByTestId('alert-error')).toBeInTheDocument();
  });
});

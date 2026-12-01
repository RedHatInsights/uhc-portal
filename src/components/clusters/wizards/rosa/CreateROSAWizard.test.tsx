import React from 'react';
import { Formik } from 'formik';

import { trackEvents } from '~/common/analytics';
import { SpotInterruptionMode } from '~/components/clusters/common/SpotInterruptionHandling/spotInterruptionHandlingConstants';
import { mockUseChrome, render, screen } from '~/testUtils';

import * as useClusterWizardResetStepsHook from '../hooks/useClusterWizardResetStepsHook';

import { FieldId, initialValues } from './constants';
import CreateROSAWizard, { CreateROSAWizardInternal } from './CreateROSAWizard';
import { stepId } from './rosaWizardConstants';

type CreateROSAWizardInternalProps = React.ComponentProps<typeof CreateROSAWizardInternal>;

jest.mock('~/common/routing', () => ({
  ...jest.requireActual('~/common/routing'),
  Navigate: jest.fn(({ to }: { to: string }) => `Redirected to "${to}"`),
}));

const isWizardParentStepSpy = jest.spyOn(
  useClusterWizardResetStepsHook,
  'useClusterWizardResetStepsHook',
);

jest.mock('./CreateRosaWizardFooter', () => ({
  __esModule: true,
  default: jest.fn((props) => {
    const ActualFooter = jest.requireActual('./CreateRosaWizardFooter').default;
    return <ActualFooter {...props} />;
  }),
}));

jest.mock('./CreateClusterErrorModal', () => ({
  __esModule: true,
  default: () => <div data-testid="create-cluster-error-modal" />,
}));

const MockCreateRosaWizardFooter: jest.Mock = require('./CreateRosaWizardFooter').default;

const baseInternalProps = {
  onActiveStepIdChange: jest.fn(),
  isHypershiftEnabled: true,
  isHcpLogForwardingEnabled: false,
  isHypershiftSelected: true,
  getOrganizationAndQuota: jest.fn(),
  organization: { fulfilled: true, pending: false, error: false },
  machineTypes: { fulfilled: true, pending: false, error: false },
  cloudProviders: { fulfilled: true, pending: false, error: false },
  getMachineTypes: jest.fn(),
  getCloudProviders: jest.fn(),
  getInstallableVersionsResponse: { fulfilled: false, pending: false, error: false },
  clearInstallableVersions: jest.fn(),
  getUserRoleResponse: { fulfilled: true, pending: false, error: false, data: [] },
  createClusterResponse: {
    fulfilled: false,
    pending: false,
    error: false,
    cluster: {},
  },
  getUserRole: jest.fn(),
  privateLinkSelected: false,
  installToVPCSelected: false,
  configureProxySelected: false,
  resetResponse: jest.fn(),
  isErrorModalOpen: false,
  openModal: jest.fn(),
  selectedAWSAccountID: '',
  createCluster: jest.fn(),
} as unknown as CreateROSAWizardInternalProps;

const renderInternal = (
  props: Partial<CreateROSAWizardInternalProps> = {},
  formValues: Record<string, unknown> = {},
) =>
  render(
    <Formik initialValues={{ ...initialValues(true), ...formValues }} onSubmit={jest.fn()}>
      <CreateROSAWizardInternal {...baseInternalProps} {...props} />
    </Formik>,
  );

describe('CreateROSAWizard', () => {
  it('is useClusterWizardResetStepsHook called', () => {
    // Act — Redux-connected props come from index.js in production; this test only asserts hook wiring
    render(<CreateROSAWizard {...({} as React.ComponentProps<typeof CreateROSAWizard>)} />);

    // Assert
    expect(isWizardParentStepSpy).toHaveBeenCalledWith({
      additionalCondition: true,
      additionalStepIndex: 5,
      currentStep: undefined,
      values: expect.any(Object),
      wizardContextRef: { current: undefined },
    });
  });
});

describe('CreateROSAWizardInternal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    MockCreateRosaWizardFooter.mockImplementation((props) => {
      const ActualFooter = jest.requireActual('./CreateRosaWizardFooter').default;
      return <ActualFooter {...props} />;
    });
  });

  it('shows a loading spinner when required data is pending', () => {
    // Act
    renderInternal({
      machineTypes: { fulfilled: false, pending: true, error: false },
    } as Partial<CreateROSAWizardInternalProps>);

    // Assert
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('shows Unavailable when required data fails to load', () => {
    // Act
    renderInternal({
      organization: {
        fulfilled: false,
        pending: false,
        error: true,
        errorMessage: 'org failed',
      },
    } as Partial<CreateROSAWizardInternalProps>);

    // Assert
    expect(
      screen.getByText('Error while loading required form data (Organization & Quota)'),
    ).toBeInTheDocument();
  });

  it('redirects to cluster details when create succeeds', () => {
    // Act
    renderInternal({
      createClusterResponse: {
        fulfilled: true,
        pending: false,
        error: false,
        cluster: { subscription: { id: 'sub-123' } },
      },
    } as Partial<CreateROSAWizardInternalProps>);

    // Assert
    expect(screen.getByText('Redirected to "/details/s/sub-123"')).toBeInTheDocument();
  });

  it('opens the create error modal when create fails', () => {
    // Arrange
    const openModal = jest.fn();

    // Act
    renderInternal({
      openModal,
      isErrorModalOpen: false,
      createClusterResponse: { fulfilled: false, pending: false, error: true, cluster: {} },
    } as Partial<CreateROSAWizardInternalProps>);

    // Assert
    expect(openModal).toHaveBeenCalledWith('osd-create-error');
  });

  it('renders the create error modal when it is open', () => {
    // Act
    renderInternal({
      isErrorModalOpen: true,
    });

    // Assert
    expect(screen.getByTestId('create-cluster-error-modal')).toBeInTheDocument();
  });

  it('fetches cloud providers and machine types on mount when not loaded', () => {
    // Arrange
    const getCloudProviders = jest.fn();
    const getMachineTypes = jest.fn();

    // Act
    renderInternal({
      cloudProviders: { fulfilled: false, pending: false, error: false },
      machineTypes: { fulfilled: false, pending: false, error: false },
      getCloudProviders,
      getMachineTypes,
    } as Partial<CreateROSAWizardInternalProps>);

    // Assert
    expect(getCloudProviders).toHaveBeenCalled();
    expect(getMachineTypes).toHaveBeenCalled();
  });

  it('clears installable versions on mount when they are already fulfilled', () => {
    // Arrange
    const clearInstallableVersions = jest.fn();

    // Act
    renderInternal({
      getInstallableVersionsResponse: { fulfilled: true, pending: false, error: false },
      clearInstallableVersions,
    } as Partial<CreateROSAWizardInternalProps>);

    // Assert
    expect(clearInstallableVersions).toHaveBeenCalled();
  });

  it('refetches organization quota on mount when quota should be refreshed', () => {
    // Arrange
    const getOrganizationAndQuota = jest.fn();

    // Act
    renderInternal({
      organization: { fulfilled: false, pending: false, error: false },
      getOrganizationAndQuota,
    } as Partial<CreateROSAWizardInternalProps>);

    // Assert
    expect(getOrganizationAndQuota).toHaveBeenCalled();
  });
});

describe('CreateROSAWizardInternal analytics', () => {
  const trackMock = jest.fn();
  const sqsQueueUrl = 'https://sqs.us-east-1.amazonaws.com/123456789012/rosa-cluster-spot';

  beforeEach(() => {
    mockUseChrome({ analytics: { track: trackMock } });
    MockCreateRosaWizardFooter.mockImplementation(({ onValidNextStep }) => (
      <button
        type="button"
        data-testid="trigger-valid-next-step"
        onClick={() => onValidNextStep(stepId.CLUSTER_SETTINGS__MACHINE_POOL)}
      >
        Trigger valid next step
      </button>
    ));
  });

  afterEach(() => {
    trackMock.mockClear();
    MockCreateRosaWizardFooter.mockImplementation((props) => {
      const ActualFooter = jest.requireActual('./CreateRosaWizardFooter').default;
      return <ActualFooter {...props} />;
    });
  });

  it('tracks SqsQueueUrlConfigured when leaving the machine pool step with an enhanced SQS queue URL', async () => {
    const { user } = renderInternal(
      {},
      {
        [FieldId.SpotInterruptionHandling]: SpotInterruptionMode.Enhanced,
        [FieldId.SpotTerminationHandlerQueueUrl]: sqsQueueUrl,
      },
    );

    await user.click(screen.getByTestId('trigger-valid-next-step'));

    expect(trackMock).toHaveBeenCalledWith(
      trackEvents.SqsQueueUrlConfigured.event,
      expect.objectContaining({
        context: 'cluster_creation',
        sqs_queue_url: 'https://sqs.us-east-1.amazonaws.com/xxxxxxxxxxxx/rosa-cluster-spot',
        link_name: trackEvents.SqsQueueUrlConfigured.link_name,
      }),
    );
  });

  it('does not track SqsQueueUrlConfigured when spot interruption handling is simple', async () => {
    const { user } = renderInternal(
      {},
      {
        [FieldId.SpotInterruptionHandling]: SpotInterruptionMode.Simple,
        [FieldId.SpotTerminationHandlerQueueUrl]: '',
      },
    );

    await user.click(screen.getByTestId('trigger-valid-next-step'));

    expect(trackMock).not.toHaveBeenCalledWith(
      trackEvents.SqsQueueUrlConfigured.event,
      expect.anything(),
    );
  });

  it('tracks Log Forwarding Configured when leaving that step with forwarding enabled', async () => {
    MockCreateRosaWizardFooter.mockImplementation(({ onValidNextStep }) => (
      <button
        type="button"
        data-testid="trigger-valid-next-step"
        onClick={() => onValidNextStep(stepId.CLUSTER_ADDITIONAL_SETTINGS__LOG_FORWARDING)}
      >
        Trigger valid next step
      </button>
    ));

    const { user } = renderInternal(
      {
        isHcpLogForwardingEnabled: true,
        isHypershiftSelected: true,
      },
      {
        [FieldId.LogForwardingS3Enabled]: true,
      },
    );

    await user.click(screen.getByTestId('trigger-valid-next-step'));

    expect(trackMock).toHaveBeenCalledWith('Log Forwarding Configured', {
      context: 'cluster_creation',
    });
  });
});

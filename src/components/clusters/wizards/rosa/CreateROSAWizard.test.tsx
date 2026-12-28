import React from 'react';
import { Formik } from 'formik';

import { trackEvents } from '~/common/analytics';
import { SpotInterruptionMode } from '~/components/clusters/common/SpotInterruptionHandling/spotInterruptionHandlingConstants';
import { useFormState } from '~/components/clusters/wizards/hooks';
import { mockUseChrome, render, screen } from '~/testUtils';

import * as useClusterWizardResetStepsHook from '../hooks/useClusterWizardResetStepsHook';

import { FieldId, initialValues } from './constants';
import CreateROSAWizard, { CreateROSAWizardInternal } from './CreateROSAWizard';
import { stepId } from './rosaWizardConstants';

type CreateROSAWizardInternalProps = React.ComponentProps<typeof CreateROSAWizardInternal>;

const mockNavigate = jest.fn();

jest.mock('~/common/routing', () => ({
  ...jest.requireActual('~/common/routing'),
  Navigate: jest.fn(({ to }: { to: string }) => `Redirected to "${to}"`),
  useNavigate: () => mockNavigate,
}));

jest.mock('./formValidators', () => ({
  rosaWizardFormValidator: jest.fn(() => ({})),
}));

jest.mock('@patternfly/react-core', () => {
  const actual = jest.requireActual('@patternfly/react-core');
  const { stepId: rosaStepId } = jest.requireActual('./rosaWizardConstants');

  return {
    ...actual,
    useWizardContext: jest.fn(() => ({
      goToNextStep: jest.fn(),
      goToPrevStep: jest.fn(),
      close: jest.fn(),
      activeStep: { id: 'mockStepId' },
      steps: [],
      setStep: jest.fn(),
      goToStepById: jest.fn(),
    })),
    // Avoid mounting heavy step screens; only expose navigation callbacks + footer.
    Wizard: ({
      onStepChange,
      onClose,
      footer,
    }: {
      onStepChange: (
        event: unknown,
        currentStep: { id: number },
        prevStep: { id: number },
        scope: unknown,
      ) => void;
      onClose: () => void;
      footer: React.ReactNode;
    }) => (
      <div>
        <button
          type="button"
          data-testid="mock-wizard-next"
          onClick={() =>
            onStepChange(
              {},
              { id: rosaStepId.CLUSTER_SETTINGS__DETAILS },
              { id: rosaStepId.CONTROL_PLANE },
              actual.WizardStepChangeScope.Next,
            )
          }
        >
          next
        </button>
        <button
          type="button"
          data-testid="mock-wizard-back"
          onClick={() =>
            onStepChange(
              {},
              { id: rosaStepId.CONTROL_PLANE },
              { id: rosaStepId.CLUSTER_SETTINGS__DETAILS },
              actual.WizardStepChangeScope.Back,
            )
          }
        >
          back
        </button>
        <button
          type="button"
          data-testid="mock-wizard-link"
          onClick={() =>
            onStepChange(
              {},
              { id: rosaStepId.REVIEW_AND_CREATE },
              { id: rosaStepId.CONTROL_PLANE },
              'link-nav',
            )
          }
        >
          link
        </button>
        <button type="button" data-testid="mock-wizard-close" onClick={onClose}>
          close
        </button>
        {footer}
      </div>
    ),
  };
});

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

const baseInternalProps: Partial<CreateROSAWizardInternalProps> = {
  onActiveStepIdChange: jest.fn(),
  isHypershiftEnabled: true,
  isHcpLogForwardingEnabled: false,
  isHypershiftSelected: true,
  getOrganizationAndQuota: jest.fn(),
  organization: {
    fulfilled: true,
    pending: false,
    error: false,
    details: { id: 'test-org' },
    quotaList: undefined,
    timestamp: 0,
  },
  machineTypes: { fulfilled: true, pending: false, error: false },
  cloudProviders: { fulfilled: true, pending: false, error: false },
  getMachineTypes: jest.fn(),
  getCloudProviders: jest.fn(),
  getInstallableVersionsResponse: { fulfilled: false, pending: false, error: false },
  clearInstallableVersions: jest.fn(),
  getUserRoleResponse: { fulfilled: true, pending: false, error: false },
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
};

const renderInternal = (
  props: Partial<CreateROSAWizardInternalProps> = {},
  formValues: Record<string, unknown> = {},
) =>
  render(
    <Formik initialValues={{ ...initialValues(true), ...formValues }} onSubmit={jest.fn()}>
      <CreateROSAWizardInternal
        {...({ ...baseInternalProps, ...props } as CreateROSAWizardInternalProps)}
      />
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
    });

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
    });

    // Assert
    expect(
      screen.getByText('Error while loading required form data (Organization & Quota)'),
    ).toBeInTheDocument();
  });

  it('shows Unavailable when organization loaded without an ID', () => {
    // Act
    renderInternal({
      organization: {
        fulfilled: true,
        pending: false,
        error: false,
        details: {},
        quotaList: undefined,
        timestamp: 0,
      },
    });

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
    });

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
    });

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
    });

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
    });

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
    });

    // Assert
    expect(getOrganizationAndQuota).toHaveBeenCalled();
  });

  it('tracks wizard next navigation when the step changes forward', async () => {
    // Arrange
    const trackMock = jest.fn();
    const onActiveStepIdChange = jest.fn();
    mockUseChrome({ analytics: { track: trackMock } });

    // Act
    const { user } = renderInternal({ onActiveStepIdChange });
    await user.click(screen.getByTestId('mock-wizard-next'));

    // Assert
    expect(onActiveStepIdChange).toHaveBeenCalledWith(stepId.CLUSTER_SETTINGS__DETAILS);
    expect(trackMock).toHaveBeenCalledWith(
      trackEvents.WizardNext.event,
      expect.objectContaining({
        link_name: trackEvents.WizardNext.link_name,
        step_name: 'Details',
      }),
    );
  });

  it('tracks wizard back navigation when the step changes backward', async () => {
    // Arrange
    const trackMock = jest.fn();
    mockUseChrome({ analytics: { track: trackMock } });

    // Act
    const { user } = renderInternal();
    await user.click(screen.getByTestId('mock-wizard-back'));

    // Assert
    expect(trackMock).toHaveBeenCalledWith(
      trackEvents.WizardBack.event,
      expect.objectContaining({
        link_name: trackEvents.WizardBack.link_name,
        step_name: 'Control plane',
      }),
    );
  });

  it('tracks wizard link navigation for non next/back step changes', async () => {
    // Arrange
    const trackMock = jest.fn();
    mockUseChrome({ analytics: { track: trackMock } });

    // Act
    const { user } = renderInternal();
    await user.click(screen.getByTestId('mock-wizard-link'));

    // Assert
    expect(trackMock).toHaveBeenCalledWith(
      trackEvents.WizardLinkNav.event,
      expect.objectContaining({
        link_name: trackEvents.WizardLinkNav.link_name,
        step_name: 'Review and create',
      }),
    );
  });

  it('navigates to the create cloud page when the wizard is closed', async () => {
    // Act
    const { user } = renderInternal();
    await user.click(screen.getByTestId('mock-wizard-close'));

    // Assert
    expect(mockNavigate).toHaveBeenCalledWith('/create/cloud');
  });

  it('requests the user role when the footer asks for it', async () => {
    // Arrange
    const getUserRole = jest.fn();
    MockCreateRosaWizardFooter.mockImplementation(({ getUserRoleInfo }) => (
      <button type="button" data-testid="get-user-role" onClick={() => getUserRoleInfo()}>
        Get user role
      </button>
    ));

    // Act
    const { user } = renderInternal({ getUserRole });
    await user.click(screen.getByTestId('get-user-role'));

    // Assert
    expect(getUserRole).toHaveBeenCalled();
  });
});

describe('CreateROSAWizard form submit', () => {
  it('tracks wizard submit and calls onSubmit', async () => {
    // Arrange
    const trackMock = jest.fn();
    const onSubmit = jest.fn();
    mockUseChrome({ analytics: { track: trackMock } });
    MockCreateRosaWizardFooter.mockImplementation(() => {
      const SubmitButton = () => {
        const { submitForm } = useFormState();
        return (
          <button type="button" data-testid="submit-wizard" onClick={() => submitForm()}>
            Submit
          </button>
        );
      };
      return <SubmitButton />;
    });

    // Act
    const { user } = render(
      <CreateROSAWizard
        {...({
          ...baseInternalProps,
          onSubmit,
        } as React.ComponentProps<typeof CreateROSAWizard>)}
      />,
    );
    await user.click(screen.getByTestId('mock-wizard-next'));
    await user.click(screen.getByTestId('submit-wizard'));

    // Assert
    expect(trackMock).toHaveBeenCalledWith(
      trackEvents.WizardSubmit.event,
      expect.objectContaining({
        link_name: trackEvents.WizardSubmit.link_name,
      }),
    );
    expect(onSubmit).toHaveBeenCalled();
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

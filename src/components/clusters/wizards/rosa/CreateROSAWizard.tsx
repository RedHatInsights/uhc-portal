import React from 'react';
import { Formik, FormikValues } from 'formik';

import {
  Banner,
  PageSection,
  Spinner,
  Wizard,
  WizardStep,
  WizardStepChangeScope,
  WizardStepType,
} from '@patternfly/react-core';
import { WizardContextProps } from '@patternfly/react-core/dist/esm/components/Wizard/WizardContext';

import { ocmResourceType, TrackEvent, trackEvents } from '~/common/analytics';
import { BREADCRUMB_PATHS, buildBreadcrumbs } from '~/common/breadcrumbPaths';
import { shouldRefetchQuota } from '~/common/helpers';
import { Navigate, useNavigate } from '~/common/routing';
import { AppPage } from '~/components/App/AppPage';
import {
  redactSqsQueueUrlAccountId,
  SpotInterruptionMode,
} from '~/components/clusters/common/SpotInterruptionHandling/spotInterruptionHandlingConstants';
import { useFormState } from '~/components/clusters/wizards/hooks';
import { rosaWizardFormValidator } from '~/components/clusters/wizards/rosa/formValidators';
import { LogForwardingScreen } from '~/components/clusters/wizards/rosa/LogForwarding/LogForwardingScreen';
import {
  getAccountAndRolesStepId,
  stepId,
  stepNameById,
} from '~/components/clusters/wizards/rosa/rosaWizardConstants';
import config from '~/config';
import withAnalytics, { WithAnalyticsProps } from '~/hoc/withAnalytics';
import useAnalytics, { Track } from '~/hooks/useAnalytics';
import usePreventBrowserNav from '~/hooks/usePreventBrowserNav';
import {
  HCP_LOG_FORWARDING,
  HYPERSHIFT_WIZARD_FEATURE,
} from '~/queries/featureGates/featureConstants';
import { useFeatureGate } from '~/queries/featureGates/useFetchFeatureGate';
import { useIsNoConsoleRole } from '~/queries/RosaWizardQueries/useIsNoConsoleRole';
import { OrganizationState } from '~/redux/reducers/userReducer';
import { PromiseReducerState } from '~/redux/stateTypes';
import { isRestrictedEnv } from '~/restrictedEnv';
import { Cluster, UpgradePolicy } from '~/types/clusters_mgmt.v1';
import { ErrorState } from '~/types/types';

import ErrorBoundary from '../../../App/ErrorBoundary';
import Breadcrumbs from '../../../common/Breadcrumbs';
import PageTitle from '../../../common/PageTitle';
import Unavailable from '../../../common/Unavailable';
import { useClusterWizardResetStepsHook } from '../hooks/useClusterWizardResetStepsHook';

import { useAccountsAndRolesDrawer } from './AccountsRolesScreen/AccountsAndRolesDrawer/useAccountsAndRolesDrawer';
import { CIDRScreen } from './CIDRScreen/CIDRScreen';
import ClusterRolesScreen from './ClusterRolesScreen/ClusterRolesScreen';
import Details from './ClusterSettings/Details/Details';
import ControlPlaneScreen from './ControlPlaneScreen/ControlPlaneScreen';
import NetworkScreen from './NetworkScreen/NetworkScreen';
import UpdatesScreen from './UpdatesScreen/UpdatesScreen';
import { VPCScreen } from './VPCScreen/VPCScreen';
import AccountsRolesScreen from './AccountsRolesScreen';
import ClusterProxyScreen from './ClusterProxyScreen';
import { FieldId, initialTouched, initialValues, initialValuesRestrictedEnv } from './constants';
import CreateClusterErrorModal from './CreateClusterErrorModal';
import CreateRosaWizardFooter from './CreateRosaWizardFooter';
import MachinePoolScreen from './MachinePoolScreen';
import ReviewClusterScreen from './ReviewClusterScreen';
import { ValuesPanel } from './ValuesPanel';

import './createROSAWizard.scss';

type CreatedClusterState = PromiseReducerState & {
  cluster: Cluster;
};

type CreateROSAWizardConnectedProps = {
  isErrorModalOpen: boolean;
  createClusterResponse: CreatedClusterState;
  machineTypes: PromiseReducerState;
  organization: PromiseReducerState<OrganizationState>;
  cloudProviders: PromiseReducerState;
  getUserRoleResponse: PromiseReducerState;
  getInstallableVersionsResponse: PromiseReducerState;
  resetResponse: () => void;
  openModal: (modalName: string) => void;
  getOrganizationAndQuota: () => void;
  getUserRole: () => void;
  getMachineTypes: () => void;
  getCloudProviders: () => void;
  clearInstallableVersions: () => void;
  createCluster: (clusterRequest: Cluster, upgradeSchedule: UpgradePolicy) => void;
};

type CreateROSAWizardInternalProps = {
  onActiveStepIdChange: (id: string | number) => void;
  isHypershiftEnabled: boolean;
  isHcpLogForwardingEnabled: boolean;
  isHypershiftSelected: boolean;
  installToVPCSelected: boolean;
  privateLinkSelected: boolean;
  configureProxySelected: boolean;
  selectedAWSAccountID: string;
  getOrganizationAndQuota: () => void;
  organization: PromiseReducerState<OrganizationState>;
  machineTypes: PromiseReducerState;
  cloudProviders: PromiseReducerState;
  getMachineTypes: () => void;
  getCloudProviders: () => void;
  getInstallableVersionsResponse: PromiseReducerState;
  clearInstallableVersions: () => void;
  getUserRoleResponse: PromiseReducerState;
  createClusterResponse: CreatedClusterState;
  getUserRole: () => void;
  resetResponse: () => void;
  isErrorModalOpen: boolean;
  openModal: (modalName: string) => void;
  createCluster: (clusterRequest: Cluster, upgradeSchedule: UpgradePolicy) => void;
};

type CreateROSAWizardProps = CreateROSAWizardConnectedProps & {
  onActiveStepIdChange: (id: string | number) => void;
};

type CreateROSAWizardFormikProps = WithAnalyticsProps &
  CreateROSAWizardConnectedProps & {
    track: Track;
    onSubmit: (formikValues: FormikValues) => void;
  };

const breadcrumbs = buildBreadcrumbs(
  BREADCRUMB_PATHS.CLUSTER_LIST,
  BREADCRUMB_PATHS.CLUSTER_TYPE,
  BREADCRUMB_PATHS.ROSA_SETUP,
  { label: 'Create a ROSA Cluster' },
);

const title = (
  <PageTitle title="Create a ROSA Cluster" breadcrumbs={<Breadcrumbs path={breadcrumbs} />} />
);

const trackWizardNavigation = (
  track: Track,
  event: TrackEvent,
  currentStepId: string | number = '',
) => {
  track(event, {
    resourceType: ocmResourceType.MOA,
    customProperties: {
      step_name: stepNameById[currentStepId as keyof typeof stepNameById],
    },
  });
};

const CreateROSAWizardInternal = ({
  onActiveStepIdChange,
  isHypershiftEnabled,
  isHcpLogForwardingEnabled,
  isHypershiftSelected,
  getOrganizationAndQuota,
  organization,
  machineTypes,
  cloudProviders,
  getMachineTypes,
  getCloudProviders,
  getInstallableVersionsResponse,
  clearInstallableVersions,
  getUserRoleResponse,
  createClusterResponse,
  getUserRole,
  privateLinkSelected,
  installToVPCSelected,
  configureProxySelected,
  resetResponse,
  isErrorModalOpen,
  openModal,
  selectedAWSAccountID,
  createCluster,
}: CreateROSAWizardInternalProps) => {
  const navigate = useNavigate();
  const { openDrawer, closeDrawer } = useAccountsAndRolesDrawer(isHypershiftSelected);
  const track = useAnalytics();
  const { resetForm, values } = useFormState();

  const accountAndRolesStepId = getAccountAndRolesStepId(isHypershiftEnabled);
  const firstStepId = isHypershiftEnabled ? stepId.CONTROL_PLANE : accountAndRolesStepId;

  const { isNoConsoleRole } = useIsNoConsoleRole(selectedAWSAccountID);

  const [currentStepId, setCurrentStepId] = React.useState<string | number>(firstStepId);
  const [currentStep, setCurrentStep] = React.useState<WizardStepType>();

  const wizardContextRef = React.useRef<Partial<WizardContextProps>>();

  const onWizardContextChange = ({ steps, setStep, goToStepById }: Partial<WizardContextProps>) => {
    wizardContextRef.current = {
      steps,
      setStep,
      goToStepById,
    };
  };

  const handleValidNextStep = (fromStepId: string | number) => {
    const logForwardingConfigured =
      values[FieldId.LogForwardingS3Enabled] || values[FieldId.LogForwardingCloudWatchEnabled];
    if (
      fromStepId === stepId.CLUSTER_ADDITIONAL_SETTINGS__LOG_FORWARDING &&
      isHcpLogForwardingEnabled &&
      isHypershiftSelected &&
      logForwardingConfigured
    ) {
      track('Log Forwarding Configured', { context: 'cluster_creation' });
    }

    const spotTerminationQueueConfigured =
      values[FieldId.SpotInterruptionHandling] === SpotInterruptionMode.Enhanced &&
      values[FieldId.SpotTerminationHandlerQueueUrl];
    if (
      fromStepId === stepId.CLUSTER_SETTINGS__MACHINE_POOL &&
      isHypershiftSelected &&
      spotTerminationQueueConfigured
    ) {
      track(trackEvents.SqsQueueUrlConfigured, {
        customProperties: {
          context: 'cluster_creation',
          sqs_queue_url: redactSqsQueueUrlAccountId(values[FieldId.SpotTerminationHandlerQueueUrl]),
        },
      });
    }
  };

  useClusterWizardResetStepsHook({
    currentStep,
    wizardContextRef,
    values,
    additionalStepIndex: accountAndRolesStepId,
    additionalCondition: !selectedAWSAccountID,
  });

  React.useEffect(() => {
    // On component mount
    if (shouldRefetchQuota(organization, false)) {
      getOrganizationAndQuota();
    }
    if (!cloudProviders.fulfilled && !cloudProviders.pending) {
      getCloudProviders();
    }
    if (!machineTypes.fulfilled && !machineTypes.pending) {
      getMachineTypes();
    }
    if (getInstallableVersionsResponse.fulfilled) {
      clearInstallableVersions();
    }
    return () => {
      // onUnmount
      resetResponse();
      resetForm();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (createClusterResponse.error && !isErrorModalOpen) {
      openModal('osd-create-error');
    }
  }, [createClusterResponse, isErrorModalOpen, openModal]);

  const ariaTitle = 'Create ROSA cluster wizard';
  const onClose = () => navigate('/create/cloud');

  const trackStepChange = (event: TrackEvent, stepIdForTrack: string | number = '') =>
    track(event, {
      resourceType: ocmResourceType.MOA,
      customProperties: {
        step_name: stepNameById[stepIdForTrack as keyof typeof stepNameById],
      },
    });

  const onStepChange = (
    _event: React.MouseEvent<HTMLButtonElement>,
    nextStep: WizardStepType,
    _prevStep: WizardStepType,
    scope: WizardStepChangeScope,
  ) => {
    setCurrentStep(nextStep);
    setCurrentStepId(nextStep.id);
    onActiveStepIdChange(nextStep.id);

    let trackEvent: TrackEvent;

    switch (scope) {
      case WizardStepChangeScope.Next:
        trackEvent = trackEvents.WizardNext;
        break;
      case WizardStepChangeScope.Back:
        trackEvent = trackEvents.WizardBack;
        break;
      default:
        trackEvent = trackEvents.WizardLinkNav;
    }

    trackStepChange(trackEvent, nextStep.id);

    closeDrawer({ skipOnClose: true });
  };

  // Needed data requests are pending
  const requests: { data: PromiseReducerState; name: string }[] = [
    {
      data: machineTypes,
      name: 'Machine types',
    },
    {
      data: organization,
      name: 'Organization & Quota',
    },
  ];
  const anyRequestPending = requests.some((request) => request.data.pending);
  if (anyRequestPending || (!organization.fulfilled && !organization.error)) {
    return (
      <>
        {title}
        <PageSection hasBodyWrapper={false}>
          <div className="pf-v6-u-text-align-center">
            <Spinner size="lg" arial-label="Loading..." />
          </div>
        </PageSection>
      </>
    );
  }

  // Any errors
  const requestErrors = requests.reduce<{ key: string; message: string; response: ErrorState }[]>(
    (acc, request) => {
      if (request.data.error) {
        acc.push({
          key: request.name,
          message: `Error while loading required form data (${request.name})`,
          response: request.data,
        });
      }
      return acc;
    },
    [],
  );

  if (requestErrors.length > 0) {
    return (
      <PageSection hasBodyWrapper={false}>
        <Unavailable errors={requestErrors} />
      </PageSection>
    );
  }

  // Create cluster request has completed
  if (createClusterResponse.fulfilled) {
    return <Navigate replace to={`/details/s/${createClusterResponse.cluster.subscription?.id}`} />;
  }

  // Show wizard
  return (
    <>
      {title}
      <PageSection hasBodyWrapper={false}>
        {config.fakeOSD && ( // TODO Is ?fake=true supported for ROSA clusters?
          <Banner color="yellow">On submit, a fake ROSA cluster will be created.</Banner>
        )}
        <div className="ocm-page pf-v6-u-display-flex">
          <Wizard
            id="rosa-wizard"
            className="rosa-wizard pf-v6-u-flex-1"
            onClose={onClose}
            onStepChange={onStepChange}
            footer={
              <>
                {isErrorModalOpen && <CreateClusterErrorModal />}
                <CreateRosaWizardFooter
                  isHypershiftSelected={isHypershiftSelected}
                  currentStepId={currentStepId}
                  accountAndRolesStepId={accountAndRolesStepId}
                  getUserRoleResponse={getUserRoleResponse}
                  getUserRoleInfo={() => getUserRole()}
                  isSubmitting={createClusterResponse.pending}
                  onWizardContextChange={onWizardContextChange}
                  onValidNextStep={handleValidNextStep}
                />
              </>
            }
            nav={{ 'aria-label': `${ariaTitle} steps` }}
            isVisitRequired
          >
            {isHypershiftEnabled ? (
              <WizardStep id={stepId.CONTROL_PLANE} name={stepNameById[stepId.CONTROL_PLANE]}>
                <ErrorBoundary>
                  <ControlPlaneScreen />
                </ErrorBoundary>
              </WizardStep>
            ) : null}

            <WizardStep id={accountAndRolesStepId} name={stepNameById[accountAndRolesStepId]}>
              <ErrorBoundary>
                <AccountsRolesScreen
                  organizationID={organization.details?.id ?? ''}
                  isHypershiftEnabled={isHypershiftEnabled}
                  isHypershiftSelected={isHypershiftSelected}
                  openDrawer={openDrawer}
                />
              </ErrorBoundary>
            </WizardStep>

            <WizardStep
              id={stepId.CLUSTER_SETTINGS}
              name={stepNameById[stepId.CLUSTER_SETTINGS]}
              isExpandable
              isDisabled={isNoConsoleRole}
              steps={[
                <WizardStep
                  id={stepId.CLUSTER_SETTINGS__DETAILS}
                  name={stepNameById[stepId.CLUSTER_SETTINGS__DETAILS]}
                >
                  <ErrorBoundary>
                    <Details />
                  </ErrorBoundary>
                </WizardStep>,

                <WizardStep
                  id={stepId.CLUSTER_SETTINGS__MACHINE_POOL}
                  name={stepNameById[stepId.CLUSTER_SETTINGS__MACHINE_POOL]}
                >
                  <ErrorBoundary>
                    <MachinePoolScreen />
                  </ErrorBoundary>
                </WizardStep>,
              ]}
            />

            <WizardStep
              id={stepId.NETWORKING}
              name={stepNameById[stepId.NETWORKING]}
              isExpandable
              isDisabled={isNoConsoleRole}
              steps={[
                <WizardStep
                  id={stepId.NETWORKING__CONFIGURATION}
                  name={stepNameById[stepId.NETWORKING__CONFIGURATION]}
                >
                  <ErrorBoundary>
                    <NetworkScreen
                      showClusterPrivacy
                      showVPCCheckbox
                      showClusterWideProxyCheckbox
                      privateLinkSelected={privateLinkSelected}
                      forcePrivateLink
                    />
                  </ErrorBoundary>
                </WizardStep>,

                <WizardStep
                  id={stepId.NETWORKING__VPC_SETTINGS}
                  name={stepNameById[stepId.NETWORKING__VPC_SETTINGS]}
                  isHidden={!installToVPCSelected || isHypershiftSelected}
                >
                  <ErrorBoundary>
                    <VPCScreen privateLinkSelected={privateLinkSelected} />
                  </ErrorBoundary>
                </WizardStep>,

                <WizardStep
                  id={stepId.NETWORKING__CLUSTER_WIDE_PROXY}
                  name={stepNameById[stepId.NETWORKING__CLUSTER_WIDE_PROXY]}
                  isHidden={!configureProxySelected}
                >
                  <ErrorBoundary>
                    <ClusterProxyScreen isHypershiftSelected={isHypershiftSelected} />
                  </ErrorBoundary>
                </WizardStep>,

                <WizardStep
                  id={stepId.NETWORKING__CIDR_RANGES}
                  name={stepNameById[stepId.NETWORKING__CIDR_RANGES]}
                >
                  <ErrorBoundary>
                    <CIDRScreen />
                  </ErrorBoundary>
                </WizardStep>,
              ]}
            />

            <WizardStep
              id={stepId.CLUSTER_ROLES_AND_POLICIES}
              name={stepNameById[stepId.CLUSTER_ROLES_AND_POLICIES]}
              isDisabled={isNoConsoleRole}
            >
              <ErrorBoundary>
                <ClusterRolesScreen />
              </ErrorBoundary>
            </WizardStep>

            <WizardStep
              id={stepId.CLUSTER_ADDITIONAL_SETTINGS}
              name={stepNameById[stepId.CLUSTER_ADDITIONAL_SETTINGS]}
              isExpandable
              isDisabled={isNoConsoleRole}
              steps={[
                <WizardStep
                  id={stepId.CLUSTER_ADDITIONAL_SETTINGS__UPDATES}
                  name={stepNameById[stepId.CLUSTER_ADDITIONAL_SETTINGS__UPDATES]}
                >
                  <ErrorBoundary>
                    <UpdatesScreen />
                  </ErrorBoundary>
                </WizardStep>,

                <WizardStep
                  id={stepId.CLUSTER_ADDITIONAL_SETTINGS__LOG_FORWARDING}
                  name={stepNameById[stepId.CLUSTER_ADDITIONAL_SETTINGS__LOG_FORWARDING]}
                  isHidden={!isHypershiftSelected || !isHcpLogForwardingEnabled}
                >
                  <ErrorBoundary>
                    <LogForwardingScreen />
                  </ErrorBoundary>
                </WizardStep>,
              ]}
            />

            <WizardStep
              id={stepId.REVIEW_AND_CREATE}
              name={stepNameById[stepId.REVIEW_AND_CREATE]}
              isDisabled={isNoConsoleRole}
            >
              <ReviewClusterScreen
                createCluster={createCluster}
                isSubmitPending={createClusterResponse.pending}
              />
            </WizardStep>
          </Wizard>
          {config.fakeOSD && <ValuesPanel />}
        </div>
      </PageSection>
    </>
  );
};

function CreateROSAWizard({
  onActiveStepIdChange,
  getOrganizationAndQuota,
  organization,
  machineTypes,
  cloudProviders,
  getMachineTypes,
  getCloudProviders,
  getInstallableVersionsResponse,
  clearInstallableVersions,
  getUserRoleResponse,
  createClusterResponse,
  getUserRole,
  resetResponse,
  isErrorModalOpen,
  openModal,
  createCluster,
}: CreateROSAWizardProps) {
  usePreventBrowserNav();
  const {
    values: {
      [FieldId.InstallToVpc]: installToVPCSelected,
      [FieldId.UsePrivateLink]: privateLinkSelected,
      [FieldId.ConfigureProxy]: configureProxySelected,
      [FieldId.AssociatedAwsId]: selectedAWSAccountID,
      [FieldId.Hypershift]: hypershiftValue,
    },
  } = useFormState();
  const isHypershiftSelected = hypershiftValue === 'true';
  const isHypershiftEnabled = useFeatureGate(HYPERSHIFT_WIZARD_FEATURE);
  const isHcpLogForwardingEnabled = useFeatureGate(HCP_LOG_FORWARDING);

  return (
    <AppPage title="Create OpenShift ROSA Cluster">
      <CreateROSAWizardInternal
        onActiveStepIdChange={onActiveStepIdChange}
        isHypershiftEnabled={isHypershiftEnabled}
        isHcpLogForwardingEnabled={isHcpLogForwardingEnabled}
        isHypershiftSelected={isHypershiftSelected}
        installToVPCSelected={!!installToVPCSelected}
        privateLinkSelected={!!privateLinkSelected}
        configureProxySelected={!!configureProxySelected}
        selectedAWSAccountID={(selectedAWSAccountID as string) ?? ''}
        getOrganizationAndQuota={getOrganizationAndQuota}
        organization={organization}
        machineTypes={machineTypes}
        cloudProviders={cloudProviders}
        getMachineTypes={getMachineTypes}
        getCloudProviders={getCloudProviders}
        getInstallableVersionsResponse={getInstallableVersionsResponse}
        clearInstallableVersions={clearInstallableVersions}
        getUserRoleResponse={getUserRoleResponse}
        createClusterResponse={createClusterResponse}
        getUserRole={getUserRole}
        resetResponse={resetResponse}
        isErrorModalOpen={isErrorModalOpen}
        openModal={openModal}
        createCluster={createCluster}
      />
    </AppPage>
  );
}

const CreateROSAWizardFormik = (props: CreateROSAWizardFormikProps) => {
  const { onSubmit, track } = props;
  const activeStepIdRef = React.useRef<string | number>();
  const onActiveStepIdChange = React.useCallback((id: string | number) => {
    activeStepIdRef.current = id;
  }, []);
  return (
    <Formik
      initialValues={isRestrictedEnv() ? initialValuesRestrictedEnv : initialValues()}
      initialTouched={initialTouched}
      validate={(values) => rosaWizardFormValidator(values, activeStepIdRef.current)}
      validateOnChange
      onSubmit={(formikValues) => {
        trackWizardNavigation(track, trackEvents.WizardSubmit);
        onSubmit(formikValues);
      }}
    >
      <CreateROSAWizard {...props} onActiveStepIdChange={onActiveStepIdChange} />
    </Formik>
  );
};

export { CreateROSAWizardInternal };
export default withAnalytics(CreateROSAWizardFormik);

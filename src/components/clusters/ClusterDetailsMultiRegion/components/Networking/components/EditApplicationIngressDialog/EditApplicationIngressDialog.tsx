import React from 'react';
import { Formik, setNestedObjectValues } from 'formik';
import { useDispatch } from 'react-redux';

import {
  Button,
  Form,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalVariant,
} from '@patternfly/react-core';

import { trackEvents } from '~/common/analytics';
import { getRandomID } from '~/common/helpers';
import { hasConfiguredExcludeNamespaceSelectors } from '~/components/clusters/wizards/common/excludeNamespaceSelectorsForm';
import { DefaultIngressFieldsFormik } from '~/components/clusters/wizards/common/NetworkingSection/DefaultIngressFieldsFormik';
import ErrorBox from '~/components/common/ErrorBox';
import { modalActions } from '~/components/common/Modal/ModalActions';
import modals from '~/components/common/Modal/modals';
import shouldShowModal from '~/components/common/Modal/ModalSelectors';
import useAnalytics from '~/hooks/useAnalytics';
import { useEditClusterIngressMutation } from '~/queries/ClusterDetailsQueries/NetworkingTab/useEditClusterIngress';
import { HCP_CUSTOM_COMPONENT_ROUTES } from '~/queries/featureGates/featureConstants';
import { useFeatureGate } from '~/queries/featureGates/useFetchFeatureGate';
import { useGlobalState } from '~/redux/hooks';
import { LoadBalancerFlavor } from '~/types/clusters_mgmt.v1/enums';
import { ErrorState } from '~/types/types';

import {
  canSaveHcpComponentRouteValues,
  clearClearedConsoleHostname,
  setClearedConsoleHostname,
} from '../../NetworkingHelpers';
import {
  apiSelectorsToFormRows,
  ClusterRouters,
  excludedNamespacesAsString,
  routeSelectorsAsString,
} from '../../NetworkingSelector';

type EditApplicationIngressDialogProps = {
  hasSufficientIngressEditVersion?: boolean;
  canEditLoadBalancer?: boolean;
  canShowLoadBalancer?: boolean;
  isHypershiftCluster?: boolean;
  clusterRouters: ClusterRouters;
  clusterID?: string;
  region?: string;
  provider?: string;
  refreshCluster: () => void;
};

const EditApplicationIngressDialog: React.FC<EditApplicationIngressDialogProps> = ({
  refreshCluster,
  canShowLoadBalancer,
  hasSufficientIngressEditVersion,
  canEditLoadBalancer,
  isHypershiftCluster,
  clusterRouters,
  clusterID,
  region,
  provider,
}) => {
  const {
    isPending,
    isError,
    error,
    mutate: editClusterIngress,
  } = useEditClusterIngressMutation(clusterID, region);
  const dispatch = useDispatch();
  const track = useAnalytics();
  const isHcpCustomComponentRoutesEnabled = useFeatureGate(HCP_CUSTOM_COMPONENT_ROUTES);
  const isOpen = useGlobalState((state) => shouldShowModal(state, modals.EDIT_APPLICATION_INGRESS));

  if (!isOpen) {
    return null;
  }
  const editRoutersError = isError ? (
    <ErrorBox
      message="Error editing application ingress"
      response={error as unknown as ErrorState}
    />
  ) : null;

  const onClose = () => {
    dispatch(modalActions.closeModal());
  };

  const clusterRoutesTlsSecretRef = clusterRouters.default?.tlsSecretRef;
  const existingSelectorRows = apiSelectorsToFormRows(
    clusterRouters.default?.excludeNamespaceSelectors,
  );
  const selectorFormRows =
    existingSelectorRows.length > 0
      ? existingSelectorRows.map((r) => ({ ...r, id: getRandomID() }))
      : [{ id: getRandomID(), key: '', value: '' }];

  const ingressProps = hasSufficientIngressEditVersion
    ? {
        defaultRouterSelectors: routeSelectorsAsString(clusterRouters.default?.routeSelectors),
        defaultRouterExcludedNamespacesFlag: excludedNamespacesAsString(
          clusterRouters.default?.excludedNamespaces,
        ),
        defaultRouterExcludeNamespaceSelectors: selectorFormRows,
        isDefaultRouterNamespaceOwnershipPolicyStrict:
          clusterRouters.default?.isNamespaceOwnershipPolicyStrict,
        isDefaultRouterWildcardPolicyAllowed: clusterRouters.default?.isWildcardPolicyAllowed,
        clusterRoutesTlsSecretRef,
        clusterRoutesHostname: clusterRouters.default?.hostname,
      }
    : undefined;

  const canShowHcpComponentRoutes = !!isHypershiftCluster && isHcpCustomComponentRoutesEnabled;
  const componentRouteProps = canShowHcpComponentRoutes
    ? {
        consoleHostname: clusterRouters.default?.consoleHostname || '',
        consoleTlsSecretRef: clusterRouters.default?.consoleTlsSecretRef || '',
        downloadsHostname: clusterRouters.default?.downloadsHostname || '',
        downloadsTlsSecretRef: clusterRouters.default?.downloadsTlsSecretRef || '',
      }
    : undefined;

  return (
    <Formik
      initialValues={{
        private_default_router: clusterRouters.default?.isPrivate,
        is_nlb_load_balancer: clusterRouters.default?.loadBalancer === LoadBalancerFlavor.nlb,
        default_router_address: clusterRouters.default?.address,
        ...ingressProps,
        ...componentRouteProps,
      }}
      onSubmit={(values) => {
        const currentData = {
          ...clusterRouters,
        };
        const formData = { ...values };
        const previousConsoleHostname = (clusterRouters.default?.consoleHostname || '').trim();
        const nextConsoleHostname = (values.consoleHostname || '').trim();
        const previousDownloadsHostname = (clusterRouters.default?.downloadsHostname || '').trim();
        const nextDownloadsHostname = (values.downloadsHostname || '').trim();
        editClusterIngress(
          { formData, currentData },
          {
            onSuccess: () => {
              if (clusterID) {
                if (previousConsoleHostname && !nextConsoleHostname) {
                  setClearedConsoleHostname(clusterID, previousConsoleHostname);
                } else if (nextConsoleHostname) {
                  clearClearedConsoleHostname(clusterID);
                }
              }
              if (canShowHcpComponentRoutes) {
                if (previousConsoleHostname !== nextConsoleHostname) {
                  track(trackEvents.HcpConsoleHostnameUpdated);
                }
                if (previousDownloadsHostname !== nextDownloadsHostname) {
                  track(trackEvents.HcpDownloadsHostnameUpdated);
                }
              }
              if (
                hasConfiguredExcludeNamespaceSelectors(
                  values.defaultRouterExcludeNamespaceSelectors,
                )
              ) {
                track(trackEvents.OcmIngressExcludeNamespaceSelectorsSet, {
                  customProperties: { cluster_creation: false },
                });
              }
              refreshCluster();
              onClose();
            },
          },
        );
      }}
    >
      {({ dirty, handleSubmit, validateForm, setTouched, values }) => {
        const canSaveHcpComponentRoutes =
          !canShowHcpComponentRoutes || canSaveHcpComponentRouteValues(values);

        return (
          <Modal
            id="edit-application-ingress-modal"
            variant={ModalVariant.medium}
            onClose={onClose}
            isOpen
            aria-labelledby="edit-application-ingress-modal"
            aria-describedby="modal-box-edit-application-ingress"
          >
            <ModalHeader
              title="Edit application ingress"
              labelId="edit-application-ingress-modal"
            />
            <ModalBody>
              {editRoutersError}
              <Form>
                <DefaultIngressFieldsFormik
                  isDay2
                  hasSufficientIngressEditVersion={hasSufficientIngressEditVersion}
                  canEditLoadBalancer={canEditLoadBalancer}
                  canShowLoadBalancer={canShowLoadBalancer}
                  areFieldsDisabled={isHypershiftCluster}
                  isHypershiftCluster={isHypershiftCluster}
                  values={values}
                  provider={provider}
                />
              </Form>
            </ModalBody>
            <ModalFooter>
              <Button
                variant="primary"
                onClick={async () => {
                  const errors = await validateForm();
                  if (Object.keys(errors).length > 0) {
                    setTouched(setNestedObjectValues(errors, true));
                    return;
                  }
                  handleSubmit();
                }}
                isDisabled={!dirty || isPending || !canSaveHcpComponentRoutes}
                isLoading={isPending}
              >
                Save
              </Button>
              <Button variant="link" onClick={onClose} isDisabled={isPending}>
                Cancel
              </Button>
            </ModalFooter>
          </Modal>
        );
      }}
    </Formik>
  );
};

export default EditApplicationIngressDialog;

import React from 'react';
import { useDispatch } from 'react-redux';

import {
  ActionList,
  Card,
  CardBody,
  CardFooter,
  CardTitle,
  Content,
  ContentVariants,
  Form,
  FormGroup,
  Switch,
  TextInput,
  Title,
} from '@patternfly/react-core';

import { isHibernating, isHypershiftCluster } from '~/components/clusters/common/clusterStates';
import { CloudProviderType } from '~/components/clusters/wizards/common';
import { modalActions } from '~/components/common/Modal/ModalActions';
import {
  GCP_EXCLUDE_NAMESPACE_SELECTORS,
  HCP_CUSTOM_COMPONENT_ROUTES,
} from '~/queries/featureGates/featureConstants';
import { useFeatureGate } from '~/queries/featureGates/useFetchFeatureGate';
import { isRestrictedEnv } from '~/restrictedEnv';
import { Ingress } from '~/types/clusters_mgmt.v1';
import { LoadBalancerFlavor } from '~/types/clusters_mgmt.v1/enums';
import { ClusterWithPermissions } from '~/types/types';

import ButtonWithTooltip from '../../../../../../common/ButtonWithTooltip';
import modals from '../../../../../../common/Modal/modals';
import {
  canConfigureDayTwoManagedIngress,
  canConfigureLoadBalancer,
} from '../../NetworkingHelpers';
import NetworkingSelector, {
  excludedNamespacesAsString,
  excludeNamespaceSelectorsAsString,
  routeSelectorsAsString,
} from '../../NetworkingSelector';
import { LoadBalancerFlavorLabel } from '../constants';
import EditApplicationIngressDialog from '../EditApplicationIngressDialog';
import LoadBalancerPopover from '../LoadBalancerPopover';

import { ExcludedNamespacesPopover } from './ExcludedNamespacesPopover';
import { ExcludeNamespaceSelectorsPopover } from './ExcludeNamespaceSelectorsPopover';
import { NamespaceOwnerPolicyPopover } from './NamespaceOwnerPolicyPopover';
import { RouteSelectorsPopover } from './RouteSelectorsPopover';
import { WildcardPolicyPopover } from './WildcardsPolicyPopover';

import './ApplicationIngressCard.scss';

type ResolveDisableEditReasonParams = {
  canEdit: boolean;
  isReadOnly: boolean;
  clusterHibernating: boolean;
  hasSufficientIngressEditVersion?: boolean;
  canEditLoadBalancer: boolean;
};

const resolveDisableEditReason = ({
  canEdit,
  isReadOnly,
  clusterHibernating,
  hasSufficientIngressEditVersion,
  canEditLoadBalancer,
}: ResolveDisableEditReasonParams) => {
  const canNotEditDefaultRouterReason =
    !canEditLoadBalancer &&
    !hasSufficientIngressEditVersion &&
    'This operation is available for clusters of version 4.13 or higher.';
  const readOnlyReason = isReadOnly && 'This operation is not available during maintenance';
  const hibernatingReason =
    clusterHibernating && 'This operation is not available while cluster is hibernating';
  const canNotEditReason =
    !canEdit &&
    'You do not have permission to edit routers. Only cluster owners, cluster editors, and organization administrators can edit routers.';
  return canNotEditDefaultRouterReason || readOnlyReason || hibernatingReason || canNotEditReason;
};

type ApplicationIngressCardProps = {
  cluster: ClusterWithPermissions;
  clusterRoutersData: Ingress[];
  provider: string;
  refreshCluster: () => void;
};

const ApplicationIngressCard: React.FC<ApplicationIngressCardProps> = ({
  provider,
  cluster,
  clusterRoutersData,
  refreshCluster,
}) => {
  const clusterRouters = NetworkingSelector(clusterRoutersData);
  const dispatch = useDispatch();
  const isExcludeNamespaceSelectorsEnabled = useFeatureGate(GCP_EXCLUDE_NAMESPACE_SELECTORS);
  const isHcpCustomComponentRoutesEnabled = useFeatureGate(HCP_CUSTOM_COMPONENT_ROUTES);

  const { canUpdateSubscription } = cluster;
  const isHypershift = isHypershiftCluster(cluster);
  const canShowHcpComponentRoutes = isHypershift && isHcpCustomComponentRoutesEnabled;
  const isGCP = provider === CloudProviderType.Gcp;
  const isAWS = provider === CloudProviderType.Aws;
  const isReadOnly = cluster?.status?.configuration_mode === 'read_only';
  const isSTSEnabled = cluster?.aws?.sts?.enabled === true;
  const clusterHibernating = isHibernating(cluster);
  const clusterVersion = cluster?.openshift_version || cluster?.version?.raw_id || '';
  const hasSufficientIngressEditVersion =
    !isHypershift && canConfigureDayTwoManagedIngress(clusterVersion);
  const canEditLoadBalancer = canConfigureLoadBalancer(clusterVersion, isSTSEnabled);
  const canShowLoadBalancer = isAWS && !isHypershift;
  const {
    routeSelectors: defaultRouterSelectors,
    excludedNamespaces: defaultRouterExcludedNamespacesFlag,
    excludeNamespaceSelectors: defaultRouterExcludeNamespaceSelectors,
    loadBalancer,
    address: defaultRouterAddress,
    isPrivate: isDefaultRouterPrivate,
    tlsSecretRef: clusterRoutesTlsSecretRef,
    isWildcardPolicyAllowed: isDefaultIngressWildcardPolicyAllowed,
    isNamespaceOwnershipPolicyStrict: isDefaultRouterNamespaceOwnershipPolicyStrict,
    hostname: clusterRoutesHostname,
    consoleHostname,
    consoleTlsSecretRef,
    downloadsHostname,
    downloadsTlsSecretRef,
  } = clusterRouters.default || {};
  const showExcludeNamespaceSelectors = isExcludeNamespaceSelectorsEnabled && isGCP;
  const region = cluster.subscription?.rh_region_id;
  const clusterID = cluster.id;

  const isNLB = loadBalancer === LoadBalancerFlavor.nlb;

  const disableEditReason = resolveDisableEditReason({
    canEdit: !!canUpdateSubscription,
    isReadOnly,
    clusterHibernating,
    hasSufficientIngressEditVersion,
    canEditLoadBalancer,
  });

  const handleEditSettings = () => {
    dispatch(modalActions.openModal(modals.EDIT_APPLICATION_INGRESS));
  };

  return (
    <Card
      className="ocm-c-networking-application-ingress__card"
      data-testid="application-ingress-card"
    >
      <CardTitle>
        <Title headingLevel="h2" className="card-title">
          Application ingress
        </Title>
      </CardTitle>
      <CardBody>
        <Form isHorizontal>
          <FormGroup fieldId="default_router_address" label="Default application router" isStack>
            <TextInput
              id="default_router_address"
              value={`*.${defaultRouterAddress}`}
              readOnlyVariant="default"
            />
            <Content>
              <Content component={ContentVariants.small}>
                {`${isDefaultRouterPrivate || isRestrictedEnv() ? 'Private' : 'Public'} router`}
              </Content>
            </Content>
          </FormGroup>

          {canShowHcpComponentRoutes && (
            <>
              <FormGroup fieldId="consoleHostname" label="Console hostname" isStack>
                <TextInput
                  id="consoleHostname"
                  value={consoleHostname ?? ''}
                  readOnlyVariant="default"
                />
              </FormGroup>

              <FormGroup fieldId="consoleTlsSecretRef" label="Console TLS secret name" isStack>
                <TextInput
                  id="consoleTlsSecretRef"
                  value={consoleTlsSecretRef ?? ''}
                  readOnlyVariant="default"
                />
              </FormGroup>

              <FormGroup fieldId="downloadsHostname" label="Downloads hostname" isStack>
                <TextInput
                  id="downloadsHostname"
                  value={downloadsHostname ?? ''}
                  readOnlyVariant="default"
                />
              </FormGroup>

              <FormGroup fieldId="downloadsTlsSecretRef" label="Downloads TLS secret name" isStack>
                <TextInput
                  id="downloadsTlsSecretRef"
                  value={downloadsTlsSecretRef ?? ''}
                  readOnlyVariant="default"
                />
              </FormGroup>
            </>
          )}

          {hasSufficientIngressEditVersion && (
            <>
              <FormGroup
                fieldId="defaultRouterSelectors"
                label="Route selector"
                labelHelp={<RouteSelectorsPopover />}
                isStack
              >
                <TextInput
                  id="defaultRouterSelectors"
                  value={routeSelectorsAsString(defaultRouterSelectors) ?? ''}
                  isDisabled
                />
              </FormGroup>

              <FormGroup
                fieldId="defaultRouterExcludedNamespacesFlag"
                label="Excluded namespaces"
                labelHelp={<ExcludedNamespacesPopover />}
                isStack
              >
                <TextInput
                  id="defaultRouterExcludedNamespacesFlag"
                  value={excludedNamespacesAsString(defaultRouterExcludedNamespacesFlag)}
                  isDisabled
                />
              </FormGroup>

              {showExcludeNamespaceSelectors && (
                <FormGroup
                  fieldId="defaultRouterExcludeNamespaceSelectors"
                  label="Exclude namespace selectors"
                  labelHelp={<ExcludeNamespaceSelectorsPopover />}
                  isStack
                >
                  <TextInput
                    id="defaultRouterExcludeNamespaceSelectors"
                    value={excludeNamespaceSelectorsAsString(
                      defaultRouterExcludeNamespaceSelectors,
                    )}
                    isDisabled
                  />
                </FormGroup>
              )}

              <FormGroup fieldId="clusterRoutesTlsSecretRef" label="TLS Secret name" isStack>
                <TextInput
                  id="clusterRoutesTlsSecretRef"
                  value={clusterRoutesTlsSecretRef}
                  isDisabled
                />
              </FormGroup>

              <FormGroup fieldId="clusterRoutesHostname" label="Hostname" isStack>
                <TextInput id="clusterRoutesHostname" value={clusterRoutesHostname} isDisabled />
              </FormGroup>

              <FormGroup
                label="Namespace ownership policy"
                labelHelp={<NamespaceOwnerPolicyPopover />}
                isStack
              >
                <Switch
                  label={
                    isDefaultRouterNamespaceOwnershipPolicyStrict
                      ? 'Strict'
                      : 'Inter-namespace ownership allowed'
                  }
                  isChecked={!!isDefaultRouterNamespaceOwnershipPolicyStrict}
                  isDisabled
                />
              </FormGroup>

              <FormGroup label="Wildcard policy" labelHelp={<WildcardPolicyPopover />} isStack>
                <Switch
                  label={isDefaultIngressWildcardPolicyAllowed ? 'Allowed' : 'Disallowed'}
                  isChecked={isDefaultIngressWildcardPolicyAllowed}
                  isDisabled
                />
              </FormGroup>
            </>
          )}

          {canShowLoadBalancer && (
            <FormGroup label="Load balancer type" labelHelp={<LoadBalancerPopover />}>
              <Switch
                label={
                  isNLB
                    ? LoadBalancerFlavorLabel[LoadBalancerFlavor.nlb]
                    : LoadBalancerFlavorLabel[LoadBalancerFlavor.classic]
                }
                isChecked={isNLB}
                isDisabled
              />
            </FormGroup>
          )}

          <EditApplicationIngressDialog
            clusterID={clusterID}
            refreshCluster={refreshCluster}
            region={region}
            clusterRouters={clusterRouters}
            canShowLoadBalancer={canShowLoadBalancer}
            canEditLoadBalancer={canEditLoadBalancer}
            isHypershiftCluster={isHypershift}
            hasSufficientIngressEditVersion={hasSufficientIngressEditVersion}
            provider={provider}
          />
        </Form>
      </CardBody>
      {!isRestrictedEnv() && (
        <CardFooter>
          <ActionList>
            <ButtonWithTooltip
              variant="secondary"
              onClick={handleEditSettings}
              disableReason={disableEditReason}
              isAriaDisabled={!!disableEditReason}
            >
              Edit application ingress
            </ButtonWithTooltip>
          </ActionList>
        </CardFooter>
      )}
    </Card>
  );
};

export default ApplicationIngressCard;

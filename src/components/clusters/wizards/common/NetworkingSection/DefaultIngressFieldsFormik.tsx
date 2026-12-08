// Duplication of `~/components/clusters/common/DefaultIngressFields` needed to convert it to formik
import React from 'react';
import classNames from 'classnames';
import { Field, FieldArray } from 'formik';

import {
  FormGroup,
  FormHelperText,
  HelperText,
  HelperTextItem,
  Stack,
  StackItem,
} from '@patternfly/react-core';

import {
  checkRouteSelectors,
  MAX_OPENSHIFT_ROUTE_HOSTNAME_LENGTH,
  validateExcludeNamespaceSelectorKey,
  validateExcludeNamespaceSelectorValue,
  validateTlsHostname,
  validateTlsSecretName,
} from '~/common/validators';
import {
  ExcludedNamespacesHelpText,
  ExcludedNamespacesPopover,
} from '~/components/clusters/ClusterDetailsMultiRegion/components/Networking/components/ApplicationIngressCard/ExcludedNamespacesPopover';
import {
  ExcludeNamespaceSelectorsHelpText,
  ExcludeNamespaceSelectorsPopover,
} from '~/components/clusters/ClusterDetailsMultiRegion/components/Networking/components/ApplicationIngressCard/ExcludeNamespaceSelectorsPopover';
import { NamespaceOwnerPolicyPopover } from '~/components/clusters/ClusterDetailsMultiRegion/components/Networking/components/ApplicationIngressCard/NamespaceOwnerPolicyPopover';
import {
  RouteSelectorsHelpText,
  RouteSelectorsPopover,
} from '~/components/clusters/ClusterDetailsMultiRegion/components/Networking/components/ApplicationIngressCard/RouteSelectorsPopover';
import { WildcardPolicyPopover } from '~/components/clusters/ClusterDetailsMultiRegion/components/Networking/components/ApplicationIngressCard/WildcardsPolicyPopover';
import { LoadBalancerFlavorLabel } from '~/components/clusters/ClusterDetailsMultiRegion/components/Networking/components/constants';
import LoadBalancerPopover from '~/components/clusters/ClusterDetailsMultiRegion/components/Networking/components/LoadBalancerPopover';
import { CloudProviderType } from '~/components/clusters/wizards/common/constants';
import { useFormState } from '~/components/clusters/wizards/hooks';
import FormKeyValueList from '~/components/common/FormikFormComponents/FormKeyValueList';
import {
  ReduxCheckbox,
  ReduxVerticalFormGroup,
} from '~/components/common/ReduxFormComponents_deprecated';
import {
  GCP_EXCLUDE_NAMESPACE_SELECTORS,
  HCP_CUSTOM_COMPONENT_ROUTES,
} from '~/queries/featureGates/featureConstants';
import { useFeatureGate } from '~/queries/featureGates/useFetchFeatureGate';
import { LoadBalancerFlavor } from '~/types/clusters_mgmt.v1/enums';

import { validateNamespacesList } from './networkingValidators';

type DefaultIngressFieldsFormikProps = {
  className?: string;
  areFieldsDisabled?: boolean;
  hasSufficientIngressEditVersion?: boolean;
  isDay2?: boolean;
  canEditLoadBalancer?: boolean;
  canShowLoadBalancer?: boolean;
  isHypershiftCluster?: boolean;
  values?: any;
  provider?: string;
};

export const DefaultIngressFieldsFormik: React.FC<DefaultIngressFieldsFormikProps> = ({
  className,
  areFieldsDisabled,
  isDay2,
  hasSufficientIngressEditVersion,
  canEditLoadBalancer,
  canShowLoadBalancer,
  isHypershiftCluster,
  values,
  provider,
}) => {
  const {
    getFieldProps, // Access: name, value, onBlur, onChange for a <Field>, useful for mapping to a field
    getFieldMeta, // Access: error, touched for a <Field>, useful for mapping to a field
  } = useFormState();
  const isExcludeNamespaceSelectorsEnabled = useFeatureGate(GCP_EXCLUDE_NAMESPACE_SELECTORS);
  const isHcpCustomComponentRoutesEnabled = useFeatureGate(HCP_CUSTOM_COMPONENT_ROUTES);
  const isGCP = provider === CloudProviderType.Gcp;
  const showExcludeNamespaceSelectors = isExcludeNamespaceSelectorsEnabled && isGCP;
  const canShowHcpComponentRoutes =
    isDay2 && isHypershiftCluster && isHcpCustomComponentRoutesEnabled;

  return (
    <>
      {isDay2 && (
        <FormGroup
          fieldId="default_router_address"
          label="Default application router"
          isStack
          isRequired
        >
          <Field
            component={ReduxVerticalFormGroup}
            name="default_router_address"
            type="text"
            disabled
            helpText="Address of application routes."
            input={getFieldProps('default_router_address')}
            meta={getFieldMeta('default_router_address')}
          />
          <Field
            component={ReduxCheckbox}
            name="private_default_router"
            label="Make router private"
            input={getFieldProps('private_default_router')}
            meta={getFieldMeta('private_default_router')}
          />
        </FormGroup>
      )}

      {hasSufficientIngressEditVersion && !isHypershiftCluster && (
        <FormGroup
          className={className}
          label="Route selector"
          labelHelp={<RouteSelectorsPopover />}
        >
          <Field
            component={ReduxVerticalFormGroup}
            name="defaultRouterSelectors"
            type="text"
            validate={checkRouteSelectors}
            disabled={areFieldsDisabled}
            helpText={RouteSelectorsHelpText}
            showHelpTextOnError={false}
            input={getFieldProps('defaultRouterSelectors')}
            meta={getFieldMeta('defaultRouterSelectors')}
          />
        </FormGroup>
      )}

      {hasSufficientIngressEditVersion && !isHypershiftCluster && (
        <FormGroup
          className={className}
          label="Excluded namespaces"
          labelHelp={<ExcludedNamespacesPopover />}
        >
          <Field
            component={ReduxVerticalFormGroup}
            name="defaultRouterExcludedNamespacesFlag"
            type="text"
            validate={validateNamespacesList}
            disabled={areFieldsDisabled}
            helpText={ExcludedNamespacesHelpText}
            showHelpTextOnError={false}
            input={getFieldProps('defaultRouterExcludedNamespacesFlag')}
            meta={getFieldMeta('defaultRouterExcludedNamespacesFlag')}
          />
        </FormGroup>
      )}

      {hasSufficientIngressEditVersion && showExcludeNamespaceSelectors && (
        <FormGroup
          className={className}
          label="Exclude namespace selectors"
          labelHelp={<ExcludeNamespaceSelectorsPopover />}
        >
          <Stack hasGutter>
            <StackItem>
              <FormHelperText>
                <HelperText>
                  <HelperTextItem>{ExcludeNamespaceSelectorsHelpText}</HelperTextItem>
                </HelperText>
              </FormHelperText>
            </StackItem>
            <StackItem>
              <FieldArray name="defaultRouterExcludeNamespaceSelectors" validateOnChange={false}>
                {(arrayHelpers) => (
                  <FormKeyValueList
                    push={arrayHelpers.push}
                    remove={arrayHelpers.remove}
                    arrayFieldName="defaultRouterExcludeNamespaceSelectors"
                    valueColumnLabel="Value(s) (comma-separated)"
                    addButtonLabel="Add selector"
                    keyInputAriaLabel="Exclude namespace selector key"
                    valueInputAriaLabel="Exclude namespace selector values"
                    validateKey={validateExcludeNamespaceSelectorKey}
                    validateValue={validateExcludeNamespaceSelectorValue}
                    allowKeyWithoutValue={false}
                  />
                )}
              </FieldArray>
            </StackItem>
          </Stack>
        </FormGroup>
      )}

      {isDay2 && hasSufficientIngressEditVersion && !isHypershiftCluster && (
        <>
          <FormGroup className={className}>
            <Field
              component={ReduxVerticalFormGroup}
              name="clusterRoutesTlsSecretRef"
              type="text"
              label="TLS Secret name"
              aria-label="TLS Secret name"
              validate={(value: string) => validateTlsSecretName(value, values)}
              disabled={areFieldsDisabled}
              helpText="The name of a secret holding custom TLS certificate, in the openshift-config namespace. Optional."
              showHelpTextOnError={false}
              input={getFieldProps('clusterRoutesTlsSecretRef')}
              meta={getFieldMeta('clusterRoutesTlsSecretRef')}
            />
          </FormGroup>

          {/* TODO: provide link to documentation once it is written */}
          <FormGroup className={className}>
            <Field
              component={ReduxVerticalFormGroup}
              name="clusterRoutesHostname"
              type="text"
              label="Hostname"
              aria-label="Hostname"
              validate={(value: string) => validateTlsHostname(value, values)}
              disabled={areFieldsDisabled}
              helpText="The cluster routes hostname the TLS certificate is issued for."
              showHelpTextOnError={false}
              input={getFieldProps('clusterRoutesHostname')}
              meta={getFieldMeta('clusterRoutesHostname')}
            />
          </FormGroup>
        </>
      )}

      {canShowHcpComponentRoutes && (
        <>
          <FormGroup className={className}>
            <Field
              component={ReduxVerticalFormGroup}
              name="consoleHostname"
              type="text"
              label="Console hostname"
              aria-label="Console hostname"
              validate={(value: string) =>
                validateTlsHostname(
                  value,
                  {
                    clusterRoutesHostname: values?.consoleHostname,
                    clusterRoutesTlsSecretRef: values?.consoleTlsSecretRef,
                  },
                  MAX_OPENSHIFT_ROUTE_HOSTNAME_LENGTH,
                )
              }
              helpText="Custom hostname for the OpenShift web console."
              showHelpTextOnError={false}
              input={getFieldProps('consoleHostname')}
              meta={getFieldMeta('consoleHostname')}
            />
          </FormGroup>

          <FormGroup className={className}>
            <Field
              component={ReduxVerticalFormGroup}
              name="consoleTlsSecretRef"
              type="text"
              label="Console TLS secret name"
              aria-label="Console TLS secret name"
              validate={(value: string) =>
                validateTlsSecretName(value, {
                  clusterRoutesHostname: values?.consoleHostname,
                  clusterRoutesTlsSecretRef: values?.consoleTlsSecretRef,
                })
              }
              helpText="Name of a TLS secret in the openshift-config namespace."
              showHelpTextOnError={false}
              input={getFieldProps('consoleTlsSecretRef')}
              meta={getFieldMeta('consoleTlsSecretRef')}
            />
          </FormGroup>

          <FormGroup className={className}>
            <Field
              component={ReduxVerticalFormGroup}
              name="downloadsHostname"
              type="text"
              label="Downloads hostname"
              aria-label="Downloads hostname"
              validate={(value: string) =>
                validateTlsHostname(
                  value,
                  {
                    clusterRoutesHostname: values?.downloadsHostname,
                    clusterRoutesTlsSecretRef: values?.downloadsTlsSecretRef,
                  },
                  MAX_OPENSHIFT_ROUTE_HOSTNAME_LENGTH,
                )
              }
              helpText="Custom hostname for the downloads route."
              showHelpTextOnError={false}
              input={getFieldProps('downloadsHostname')}
              meta={getFieldMeta('downloadsHostname')}
            />
          </FormGroup>

          <FormGroup className={className}>
            <Field
              component={ReduxVerticalFormGroup}
              name="downloadsTlsSecretRef"
              type="text"
              label="Downloads TLS secret name"
              aria-label="Downloads TLS secret name"
              validate={(value: string) =>
                validateTlsSecretName(value, {
                  clusterRoutesHostname: values?.downloadsHostname,
                  clusterRoutesTlsSecretRef: values?.downloadsTlsSecretRef,
                })
              }
              helpText="Name of a TLS secret in the openshift-config namespace."
              showHelpTextOnError={false}
              input={getFieldProps('downloadsTlsSecretRef')}
              meta={getFieldMeta('downloadsTlsSecretRef')}
            />
          </FormGroup>
        </>
      )}

      {hasSufficientIngressEditVersion && !isHypershiftCluster && (
        <FormGroup
          className={className}
          fieldId="isDefaultRouterNamespaceOwnershipPolicyStrict"
          label="Namespace ownership policy"
          labelHelp={<NamespaceOwnerPolicyPopover />}
        >
          <Field
            id="isDefaultRouterNamespaceOwnershipPolicyStrict"
            component={ReduxCheckbox}
            name="isDefaultRouterNamespaceOwnershipPolicyStrict"
            disabled={areFieldsDisabled}
            label="Strict"
            labelOff="Inter-namespace ownership allowed"
            isSwitch
            input={getFieldProps('isDefaultRouterNamespaceOwnershipPolicyStrict')}
            meta={getFieldMeta('isDefaultRouterNamespaceOwnershipPolicyStrict')}
          />
        </FormGroup>
      )}

      {hasSufficientIngressEditVersion && !isHypershiftCluster && (
        <FormGroup
          className={className}
          fieldId="isDefaultRouterWildcardPolicyAllowed"
          label="Wildcard policy"
          labelHelp={<WildcardPolicyPopover />}
        >
          <Field
            id="isDefaultRouterWildcardPolicyAllowed"
            component={ReduxCheckbox}
            name="isDefaultRouterWildcardPolicyAllowed"
            disabled={areFieldsDisabled}
            label="Allowed"
            labelOff="Disallowed"
            isSwitch
            input={getFieldProps('isDefaultRouterWildcardPolicyAllowed')}
            meta={getFieldMeta('isDefaultRouterWildcardPolicyAllowed')}
          />
        </FormGroup>
      )}

      {canShowLoadBalancer && !isHypershiftCluster && (
        <FormGroup
          fieldId="load_balancer_group"
          label="Load balancer type"
          className={classNames('pf-v6-u-pb-md', className)}
          labelHelp={<LoadBalancerPopover />}
        >
          <Field
            id="load_balancer_group"
            component={ReduxCheckbox}
            name="is_nlb_load_balancer"
            disabled={!canEditLoadBalancer}
            label={LoadBalancerFlavorLabel[LoadBalancerFlavor.nlb]}
            labelOff={LoadBalancerFlavorLabel[LoadBalancerFlavor.classic]}
            isSwitch
            input={getFieldProps('is_nlb_load_balancer')}
            meta={getFieldMeta('is_nlb_load_balancer')}
          />
        </FormGroup>
      )}
    </>
  );
};

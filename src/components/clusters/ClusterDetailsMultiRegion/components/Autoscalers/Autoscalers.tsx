import React from 'react';

import {
  Card,
  CardBody,
  CardTitle,
  DescriptionList,
  DescriptionListDescription,
  DescriptionListGroup,
  DescriptionListTerm,
  Divider,
  EmptyState,
  EmptyStateBody,
  Spinner,
  Stack,
  StackItem,
  Title,
} from '@patternfly/react-core';

import Unavailable from '~/components/common/Unavailable';
import { useFetchHcpClusterAutoscaler } from '~/queries/ClusterDetailsQueries/useFetchHcpClusterAutoscaler';
import { ClusterAutoscaler } from '~/types/clusters_mgmt.v1';
import { ErrorState } from '~/types/types';

type AutoscalersProps = {
  clusterId: string;
  region?: string;
};

type AutoscalerField = {
  label: string;
  value: string;
};

const formatValue = (value: string | number | undefined) =>
  value === undefined ? 'N/A' : String(value);

const formatList = (values: string[] | undefined) =>
  values && values.length > 0 ? values.join(', ') : 'N/A';

const getHcpClusterAutoscalerFields = (autoscaler: ClusterAutoscaler) => {
  const isScaleDownEnabled = autoscaler.scale_down?.enabled === true;
  const scaleDown = autoscaler.scale_down;

  const generalFields: AutoscalerField[] = [
    {
      label: 'Maximum node provision time',
      value: formatValue(autoscaler.max_node_provision_time),
    },
    {
      label: 'Maximum pod grace period',
      value: formatValue(autoscaler.max_pod_grace_period),
    },
    {
      label: 'Pod priority threshold',
      value: formatValue(autoscaler.pod_priority_threshold),
    },
    {
      label: 'Labels ignored for node balancing',
      value: formatList(autoscaler.balancing_ignored_labels),
    },
    { label: 'Expanders', value: formatList(autoscaler.expanders) },
    {
      label: 'Maximum free difference ratio',
      value: formatValue(autoscaler.max_free_difference_ratio),
    },
    { label: 'Kube client QPS', value: formatValue(autoscaler.kube_client_qps) },
    { label: 'Kube client burst', value: formatValue(autoscaler.kube_client_burst) },
    {
      label: 'Maximum nodes total',
      value: formatValue(autoscaler.resource_limits?.max_nodes_total),
    },
  ];

  const scaleDownFields: AutoscalerField[] = [
    {
      label: 'Scale down configuration',
      value: isScaleDownEnabled ? 'Enabled' : 'Disabled',
    },
  ];

  if (isScaleDownEnabled && scaleDown) {
    scaleDownFields.push(
      { label: 'Node unneeded time', value: formatValue(scaleDown.unneeded_time) },
      {
        label: 'Node utilization threshold',
        value: formatValue(scaleDown.utilization_threshold),
      },
      { label: 'Delay after node added', value: formatValue(scaleDown.delay_after_add) },
      { label: 'Delay after node deleted', value: formatValue(scaleDown.delay_after_delete) },
      {
        label: 'Delay after node deletion failure',
        value: formatValue(scaleDown.delay_after_failure),
      },
    );
  }

  return { generalFields, scaleDownFields };
};

const AutoscalerDescriptionList = ({ fields }: { fields: AutoscalerField[] }) => (
  <DescriptionList columnModifier={{ default: '1Col', lg: '2Col' }}>
    {fields.map((field) => (
      <DescriptionListGroup key={field.label} data-testid={`autoscaler-field-${field.label}`}>
        <DescriptionListTerm>{field.label}</DescriptionListTerm>
        <DescriptionListDescription>{field.value}</DescriptionListDescription>
      </DescriptionListGroup>
    ))}
  </DescriptionList>
);

export const Autoscalers = ({ clusterId, region }: AutoscalersProps) => {
  const { autoscaler, isLoading, isError, error } = useFetchHcpClusterAutoscaler(clusterId, region);

  if (isLoading) {
    return (
      <EmptyState>
        <EmptyStateBody>
          <Spinner size="lg" aria-label="Loading..." />
        </EmptyStateBody>
      </EmptyState>
    );
  }

  if (isError || !autoscaler) {
    const response: ErrorState = {
      pending: false,
      fulfilled: false,
      error: true,
      errorMessage: 'Error retrieving cluster autoscaler',
      ...error,
    };

    return (
      <Unavailable
        message="Error retrieving cluster autoscaler"
        response={response}
        statusPageUrl="https://status.redhat.com/"
      />
    );
  }

  const { generalFields, scaleDownFields } = getHcpClusterAutoscalerFields(autoscaler);

  return (
    <Card>
      <CardTitle>
        <Title headingLevel="h2">Cluster autoscaler</Title>
      </CardTitle>
      <CardBody>
        <Stack hasGutter>
          <StackItem>
            <AutoscalerDescriptionList fields={generalFields} />
          </StackItem>
          <StackItem>
            <Divider />
          </StackItem>
          <StackItem>
            <AutoscalerDescriptionList fields={scaleDownFields} />
          </StackItem>
        </Stack>
      </CardBody>
    </Card>
  );
};

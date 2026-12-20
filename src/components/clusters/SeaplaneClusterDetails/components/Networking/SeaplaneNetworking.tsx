import React from 'react';

import {
  Card,
  CardBody,
  CardTitle,
  DescriptionList,
  DescriptionListDescription,
  DescriptionListGroup,
  DescriptionListTerm,
} from '@patternfly/react-core';

import { SeaplaneCluster } from '../../types';

interface SeaplaneNetworkingProps {
  cluster: SeaplaneCluster;
}

export const SeaplaneNetworking: React.FC<SeaplaneNetworkingProps> = ({ cluster }) => {
  const { networking, platform } = cluster.spec.hostedCluster;
  const aws = platform.aws;

  const vpc = aws.cloudProviderConfig?.vpc ?? '—';
  const networkType = networking?.networkType ?? '—';
  const machineCIDR = networking?.machineNetwork?.[0]?.cidr ?? '—';
  const podCIDR = networking?.clusterNetwork?.[0]?.cidr ?? '—';
  const serviceCIDR = networking?.serviceNetwork?.[0]?.cidr ?? '—';

  return (
    <Card>
      <CardTitle>Networking</CardTitle>
      <CardBody>
        <DescriptionList isHorizontal horizontalTermWidthModifier={{ default: '20ch' }}>
          <DescriptionListGroup>
            <DescriptionListTerm>VPC</DescriptionListTerm>
            <DescriptionListDescription>{vpc}</DescriptionListDescription>
          </DescriptionListGroup>

          <DescriptionListGroup>
            <DescriptionListTerm>Network type</DescriptionListTerm>
            <DescriptionListDescription>{networkType}</DescriptionListDescription>
          </DescriptionListGroup>

          <DescriptionListGroup>
            <DescriptionListTerm>Machine CIDR</DescriptionListTerm>
            <DescriptionListDescription>{machineCIDR}</DescriptionListDescription>
          </DescriptionListGroup>

          <DescriptionListGroup>
            <DescriptionListTerm>Pod CIDR</DescriptionListTerm>
            <DescriptionListDescription>{podCIDR}</DescriptionListDescription>
          </DescriptionListGroup>

          <DescriptionListGroup>
            <DescriptionListTerm>Service CIDR</DescriptionListTerm>
            <DescriptionListDescription>{serviceCIDR}</DescriptionListDescription>
          </DescriptionListGroup>
        </DescriptionList>
      </CardBody>
    </Card>
  );
};

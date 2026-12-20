import React from 'react';

import {
  Card,
  CardBody,
  CardTitle,
  DescriptionList,
  DescriptionListDescription,
  DescriptionListGroup,
  DescriptionListTerm,
  Label,
} from '@patternfly/react-core';

import { ClusterPhase, SeaplaneCluster } from '../../types';

const PHASE_LABEL_COLOR: Record<ClusterPhase, React.ComponentProps<typeof Label>['color']> = {
  Ready: 'green',
  Provisioning: 'blue',
  WaitingForPlacement: 'orange',
  Deleting: 'red',
};

interface SeaplaneOverviewProps {
  cluster: SeaplaneCluster;
}

export const SeaplaneOverview: React.FC<SeaplaneOverviewProps> = ({ cluster }) => {
  const { metadata, spec, status } = cluster;

  const phase = status?.phase;
  const region = metadata.labels?.['region'] ?? '—';
  const awsAccount = metadata.labels?.['seaplane.io/account-id'] ?? '—';
  const ocpVersion = spec.hostedCluster.release.image;
  const channel = spec.channel ?? '—';
  const managementCluster = status?.placementRef?.managementCluster ?? '—';
  const deleteProtection = spec.deleteProtection ? 'Enabled' : 'Disabled';
  const createdAt = new Date(metadata.creationTimestamp).toLocaleString();

  return (
    <Card>
      <CardTitle>Details</CardTitle>
      <CardBody>
        <DescriptionList isHorizontal horizontalTermWidthModifier={{ default: '20ch' }}>
          <DescriptionListGroup>
            <DescriptionListTerm>Status</DescriptionListTerm>
            <DescriptionListDescription>
              {phase ? (
                <Label color={PHASE_LABEL_COLOR[phase]} isCompact>
                  {phase}
                </Label>
              ) : (
                '—'
              )}
            </DescriptionListDescription>
          </DescriptionListGroup>

          <DescriptionListGroup>
            <DescriptionListTerm>OCP version</DescriptionListTerm>
            <DescriptionListDescription>{ocpVersion}</DescriptionListDescription>
          </DescriptionListGroup>

          <DescriptionListGroup>
            <DescriptionListTerm>Region</DescriptionListTerm>
            <DescriptionListDescription>{region}</DescriptionListDescription>
          </DescriptionListGroup>

          <DescriptionListGroup>
            <DescriptionListTerm>AWS account</DescriptionListTerm>
            <DescriptionListDescription>{awsAccount}</DescriptionListDescription>
          </DescriptionListGroup>

          <DescriptionListGroup>
            <DescriptionListTerm>Created</DescriptionListTerm>
            <DescriptionListDescription>{createdAt}</DescriptionListDescription>
          </DescriptionListGroup>

          <DescriptionListGroup>
            <DescriptionListTerm>Management cluster</DescriptionListTerm>
            <DescriptionListDescription>{managementCluster}</DescriptionListDescription>
          </DescriptionListGroup>

          <DescriptionListGroup>
            <DescriptionListTerm>Channel</DescriptionListTerm>
            <DescriptionListDescription>{channel}</DescriptionListDescription>
          </DescriptionListGroup>

          <DescriptionListGroup>
            <DescriptionListTerm>Delete protection</DescriptionListTerm>
            <DescriptionListDescription>{deleteProtection}</DescriptionListDescription>
          </DescriptionListGroup>
        </DescriptionList>
      </CardBody>
    </Card>
  );
};

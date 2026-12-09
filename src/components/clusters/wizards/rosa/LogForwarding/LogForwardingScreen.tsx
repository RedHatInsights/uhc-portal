import React from 'react';

import { Content, Form, Stack, StackItem, Title } from '@patternfly/react-core';

import { stepId, stepNameById } from '~/components/clusters/wizards/rosa/rosaWizardConstants';
import ExternalLink from '~/components/common/ExternalLink';
import { useInstallLinks } from '~/hooks/useDocLinks';

import { AmazonS3LogForwarding } from './AmazonS3LogForwarding';
import { CloudWatchLogForwarding } from './CloudWatchLogForwarding';

export function LogForwardingScreen() {
  const links = useInstallLinks();
  return (
    <Form
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      <Stack hasGutter>
        <StackItem>
          <Title headingLevel="h2">
            {stepNameById[stepId.CLUSTER_ADDITIONAL_SETTINGS__LOG_FORWARDING]}
          </Title>
        </StackItem>
        <StackItem>
          <Content component="p">
            Configure log forwarding now to store and analyze your control plane logs, or set this
            up later in the console.{' '}
            <ExternalLink href={links.LOG_FORWARDING_DOCS}>Learn more</ExternalLink>
          </Content>
        </StackItem>
        <StackItem>
          <AmazonS3LogForwarding />
        </StackItem>
        <StackItem>
          <CloudWatchLogForwarding />
        </StackItem>
      </Stack>
    </Form>
  );
}

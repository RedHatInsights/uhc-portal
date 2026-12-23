import React from 'react';
import { useParams } from 'react-router-dom';

import {
  Alert,
  PageSection,
  Spinner,
  Tab,
  Tabs,
  TabTitleText,
  Title,
} from '@patternfly/react-core';

import { useSeaplaneCluster } from '~/queries/seaplane/useSeaplaneCluster';

import { SeaplaneNetworking } from './components/Networking/SeaplaneNetworking';
import { SeaplaneOverview } from './components/Overview/SeaplaneOverview';

export const SeaplaneClusterDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { data: cluster, isLoading, isError } = useSeaplaneCluster(id ?? '');
  const [activeTab, setActiveTab] = React.useState<string | number>('overview');

  if (isLoading) {
    return (
      <PageSection>
        <Spinner />
      </PageSection>
    );
  }

  if (isError || !cluster) {
    return (
      <PageSection>
        <Alert variant="danger" title="Failed to load cluster details" isInline />
      </PageSection>
    );
  }

  return (
    <>
      <PageSection>
        <Title headingLevel="h1">{cluster.metadata.name}</Title>
      </PageSection>

      <PageSection type="tabs" padding={{ default: 'noPadding' }}>
        <Tabs
          activeKey={activeTab}
          onSelect={(_e, key) => setActiveTab(key)}
          mountOnEnter
          unmountOnExit
        >
          <Tab eventKey="overview" title={<TabTitleText>Overview</TabTitleText>}>
            <PageSection>
              <SeaplaneOverview cluster={cluster} />
            </PageSection>
          </Tab>
          <Tab eventKey="networking" title={<TabTitleText>Networking</TabTitleText>}>
            <PageSection>
              <SeaplaneNetworking cluster={cluster} />
            </PageSection>
          </Tab>
        </Tabs>
      </PageSection>
    </>
  );
};

import React from 'react';

import { PageSection, Tab, Tabs, TabTitleText, Title } from '@patternfly/react-core';

import { MOCK_SEAPLANE_CLUSTER } from './mockData/seaplaneMockCluster';
import { SeaplaneNetworking } from './components/Networking/SeaplaneNetworking';
import { SeaplaneOverview } from './components/Overview/SeaplaneOverview';

export const SeaplaneClusterDetails: React.FC = () => {
  const [activeTab, setActiveTab] = React.useState<string | number>('overview');

  // Stage 1 POC: hardcoded mock data; replace with API call when auth is ready
  const cluster = MOCK_SEAPLANE_CLUSTER;
  const clusterName = cluster.metadata.name;

  return (
    <>
      <PageSection>
        <Title headingLevel="h1">{clusterName}</Title>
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

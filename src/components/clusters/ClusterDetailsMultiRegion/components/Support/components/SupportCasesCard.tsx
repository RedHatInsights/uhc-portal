import React from 'react';

import { Button, Flex, FlexItem } from '@patternfly/react-core';

import { normalizedProducts } from '~/common/subscriptionTypes';
import { AugmentedCluster } from '~/types/types';

import { getSupportCaseURL, getViewSupportCasesURL } from './SupportCasesCardHelper';

type SupportCasesCardProps = {
  isDisabled?: boolean;
  cluster: AugmentedCluster;
};

const SupportCasesCard = ({ isDisabled = false, cluster }: SupportCasesCardProps) => {
  const product = cluster?.subscription?.plan?.type;
  const showOpenSupportCaseButton = product !== normalizedProducts.OSDTrial && !isDisabled;

  return (
    <Flex>
      {showOpenSupportCaseButton && (
        <FlexItem>
          <Button
            component="a"
            variant="secondary"
            href={getSupportCaseURL(product, cluster?.openshift_version, cluster?.external_id)}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="support-case-btn"
          >
            Open support case
          </Button>
        </FlexItem>
      )}
      <FlexItem>
        <Button
          component="a"
          variant="secondary"
          href={getViewSupportCasesURL(product)}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="view-support-cases-btn"
        >
          View support cases
        </Button>
      </FlexItem>
    </Flex>
  );
};

export default SupportCasesCard;

import React from 'react';

import { Button, Flex, FlexItem } from '@patternfly/react-core';

import { normalizeProductID } from '~/common/normalize';
import { normalizedProducts } from '~/common/subscriptionTypes';
import { AugmentedCluster } from '~/types/types';

import { getSupportCaseURL, getViewSupportCasesURL } from './SupportCasesCardHelper';

type SupportCasesCardProps = {
  isDisabled?: boolean;
  cluster: AugmentedCluster;
};

const SupportCasesCard = ({ isDisabled = false, cluster }: SupportCasesCardProps) => {
  // plan.type is cluster family e.g. "ROSA" for both classic and HCP; plan.id distinguishes specificity e.g. "ROSA-HyperShift".
  const productType = cluster?.subscription?.plan?.type;
  const productId = normalizeProductID(cluster?.subscription?.plan?.id);
  const viewProduct = productId !== normalizedProducts.UNKNOWN ? productId : productType;
  const showOpenSupportCaseButton = productType !== normalizedProducts.OSDTrial && !isDisabled;

  return (
    <Flex>
      {showOpenSupportCaseButton && (
        <FlexItem>
          <Button
            component="a"
            variant="secondary"
            href={getSupportCaseURL(productType, cluster?.openshift_version, cluster?.external_id)}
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
          href={getViewSupportCasesURL(viewProduct)}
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

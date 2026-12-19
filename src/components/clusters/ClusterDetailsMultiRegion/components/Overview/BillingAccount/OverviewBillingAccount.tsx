import React from 'react';
import { useParams } from 'react-router-dom';

import {
  DescriptionListDescription,
  DescriptionListGroup,
  DescriptionListTerm,
  Flex,
  FlexItem,
} from '@patternfly/react-core';

import EditButton from '~/components/common/EditButton';
import { useModal } from '~/components/common/Modal/ModalContext';
import { OVERVIEW_BILLING_ACCOUNT } from '~/components/common/Modal/modalTypes';
import { useFetchClusterDetails } from '~/queries/ClusterDetailsQueries/useFetchClusterDetails';
import { EDIT_BILLING_ACCOUNT } from '~/queries/featureGates/featureConstants';
import { useFeatureGate } from '~/queries/featureGates/useFetchFeatureGate';

import { isHypershiftCluster } from '../../../clusterDetailsHelper';

import { OverviewBillingAccountModal } from './OverviewBillingAccountModal';

export function OverviewBillingAccount() {
  const { openModal: openContextModal, closeModal: closeContextModal, isModalOpen } = useModal();

  const params = useParams();

  const { cluster } = useFetchClusterDetails(params.id || '');

  const hasFeatureGate = useFeatureGate(EDIT_BILLING_ACCOUNT);
  const isHypershift = isHypershiftCluster(cluster);
  const showEditableBillingAccount = cluster?.canEdit && hasFeatureGate && isHypershift;
  const disableChangeReason =
    !cluster?.canEdit && 'You do not have permission to change billing account.';
  const billingAccount =
    cluster?.aws?.billing_account_id || cluster?.subscription?.billing_marketplace_account || '';

  const BillingEditButton = (
    <EditButton
      data-testid="billingMarketplaceAccountLink"
      disableReason={disableChangeReason}
      ariaLabel="Edit billing account"
      onClick={() => openContextModal(OVERVIEW_BILLING_ACCOUNT, { billingAccount, cluster })}
    >
      {billingAccount}
    </EditButton>
  );

  return (
    <>
      {isModalOpen(OVERVIEW_BILLING_ACCOUNT) && (
        <OverviewBillingAccountModal onClose={closeContextModal} />
      )}

      <DescriptionListGroup>
        <DescriptionListTerm>Billing marketplace account</DescriptionListTerm>
        <DescriptionListDescription>
          {showEditableBillingAccount ? (
            <Flex>
              <FlexItem>{BillingEditButton}</FlexItem>
            </Flex>
          ) : (
            <Flex>
              <FlexItem>
                <span data-testid="billingMarketplaceAccount">{billingAccount}</span>
              </FlexItem>
            </Flex>
          )}
        </DescriptionListDescription>
      </DescriptionListGroup>
    </>
  );
}

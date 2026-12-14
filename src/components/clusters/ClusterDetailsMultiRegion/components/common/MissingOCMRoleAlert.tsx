import React from 'react';

import { Alert, Button, Content, ContentVariants, Stack } from '@patternfly/react-core';

import docLinks from '~/common/docLinks.mjs';
import supportLinks from '~/common/supportLinks.mjs';
import ExternalLink from '~/components/common/ExternalLink';
import { refetchGetOCMRole, useFetchGetOCMRole } from '~/queries/common/useFetchGetOCMRole';

type MissingOCMRoleAlertContentProps = {
  onRefresh: () => void;
  isRefreshPending?: boolean;
};

export const MissingOCMRoleAlertContent = ({
  onRefresh,
  isRefreshPending,
}: MissingOCMRoleAlertContentProps) => (
  <Alert variant="warning" isInline title="Missing or unlinked OCM role">
    <Content style={{ fontSize: 'var(--pf-t--global--font--size--sm)' }}>
      <Content component={ContentVariants.p}>
        The organization that owns this cluster does not currently have an OCM Role configured for
        the AWS account the cluster is deployed to. The OCM role is required by October 1, 2026.{' '}
        <ExternalLink href={supportLinks.OCM_ROLE_KB}>Learn more.</ExternalLink>
      </Content>
      <Content
        component={ContentVariants.p}
        style={{ marginTop: 'var(--pf-t--global--spacer--sm)' }}
      >
        After linking your OCM role, check again:
        <Button
          variant="link"
          isInline
          isDisabled={isRefreshPending}
          onClick={onRefresh}
          style={{ marginLeft: 'var(--pf-t--global--spacer--sm)' }}
        >
          Refresh OCM role
        </Button>
      </Content>
    </Content>
  </Alert>
);

const VERIFICATION_CONNECTIVITY_FAILURE =
  'The verification request could not be completed. Check your connection and try again.';

type OCMRoleVerificationFailedAlertProps = {
  onRefresh: () => void;
  failureDetail: string;
  isRefreshPending?: boolean;
};

export const OCMRoleVerificationFailedAlert = ({
  onRefresh,
  failureDetail,
  isRefreshPending,
}: OCMRoleVerificationFailedAlertProps) => (
  <Alert variant="danger" isInline title="Unable to verify OCM role">
    <Stack hasGutter className="pf-v6-u-font-size-sm">
      <Content component={ContentVariants.p}>
        The OCM Role configuration for the AWS account this cluster is deployed to could not be
        verified.{' '}
        <ExternalLink href={docLinks.ROSA_ABOUT_OCM_ROLE}>
          Learn more about the OCM role.
        </ExternalLink>
      </Content>
      <Content component={ContentVariants.p}>{failureDetail}</Content>
      <Content component={ContentVariants.p}>
        After the issue is resolved, check again:{' '}
        <Button variant="link" isInline isDisabled={isRefreshPending} onClick={onRefresh}>
          Refresh OCM role
        </Button>
      </Content>
    </Stack>
  </Alert>
);

type MissingOCMRoleAlertProps = {
  awsAccountId: string;
};

type OcmRoleInquiryError = {
  errorCode?: number;
  errorMessage?: string;
} | null;

type RetainedOcmRoleAlert = {
  awsAccountId: string;
  kind: 'missing' | 'failed';
  failureDetail?: string;
};

const verificationFailureDetail = (error: OcmRoleInquiryError): string => {
  const message = error?.errorMessage?.trim();
  if (message) {
    return message;
  }
  if (error?.errorCode) {
    return `HTTP ${error.errorCode}`;
  }
  return VERIFICATION_CONNECTIVITY_FAILURE;
};

const settledOcmRoleAlert = (
  awsAccountId: string,
  error: OcmRoleInquiryError,
): RetainedOcmRoleAlert | null => {
  if (error?.errorCode === 404) {
    return { awsAccountId, kind: 'missing' };
  }

  if (error) {
    return { awsAccountId, kind: 'failed', failureDetail: verificationFailureDetail(error) };
  }

  return null;
};

export const MissingOCMRoleAlert = ({ awsAccountId }: MissingOCMRoleAlertProps) => {
  const { error, isPending, isFetching } = useFetchGetOCMRole(awsAccountId);
  // Query 5.49 clears the error while a refetch with no cached data is pending.
  const retainedAlert = React.useRef<RetainedOcmRoleAlert | null>(null);

  if (!isPending) {
    retainedAlert.current = settledOcmRoleAlert(awsAccountId, error);
  } else if (retainedAlert.current?.awsAccountId !== awsAccountId) {
    retainedAlert.current = null;
  }

  const visibleAlert = retainedAlert.current;

  const handleRefresh = () => {
    refetchGetOCMRole(awsAccountId);
  };

  // A refetch that still has cached data keeps isPending false while isFetching is true.
  const isRefreshDisabled = isPending || isFetching;

  if (visibleAlert?.kind === 'missing') {
    return (
      <MissingOCMRoleAlertContent onRefresh={handleRefresh} isRefreshPending={isRefreshDisabled} />
    );
  }

  if (visibleAlert?.kind === 'failed' && visibleAlert.failureDetail) {
    return (
      <OCMRoleVerificationFailedAlert
        onRefresh={handleRefresh}
        isRefreshPending={isRefreshDisabled}
        failureDetail={visibleAlert.failureDetail}
      />
    );
  }

  return null;
};

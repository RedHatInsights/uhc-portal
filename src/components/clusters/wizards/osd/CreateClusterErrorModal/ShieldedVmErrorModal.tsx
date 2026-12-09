import React from 'react';

import { Content } from '@patternfly/react-core';

import ErrorModal from '~/components/common/ErrorModal';
import { ErrorModalProps } from '~/components/common/ErrorModal/ErrorModal';
import ExternalLink from '~/components/common/ExternalLink';
import { useDocLinks } from '~/hooks/useDocLinks';

// 'closeModal' is omitted from component API because it's already
// populated by the ErrorModal index module (imported above)
type Props = Omit<ErrorModalProps, 'closeModal'>;

const ShieldedVmErrorModal = (props: Props) => {
  const docLinks = useDocLinks();
  return (
    <ErrorModal {...props}>
      <Content component="p" className="pf-v6-u-mt-sm">
        <ExternalLink href={docLinks.OSD_CCS_GCP_SHIELDED_VM}>
          Learn more about Secure Boot
        </ExternalLink>
      </Content>
    </ErrorModal>
  );
};

export default ShieldedVmErrorModal;

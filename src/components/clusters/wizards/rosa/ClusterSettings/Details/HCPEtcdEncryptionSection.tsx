import React from 'react';

import {
  Alert,
  FormGroup,
  FormHelperText,
  GridItem,
  HelperText,
  HelperTextItem,
  Split,
  SplitItem,
} from '@patternfly/react-core';

import { validateAWSKMSKeyARN } from '~/common/validators';
import { constants } from '~/components/clusters/common/CreateOSDFormConstants';
import { TextInputField } from '~/components/clusters/wizards/form';
import { CheckboxField } from '~/components/clusters/wizards/form/CheckboxField';
import { useFormState } from '~/components/clusters/wizards/hooks';
import { FieldId } from '~/components/clusters/wizards/rosa/constants';
import { CheckboxDescription } from '~/components/common/CheckboxDescription';
import ExternalLink from '~/components/common/ExternalLink';
import PopoverHint from '~/components/common/PopoverHint';
import { useDocLinks } from '~/hooks/useDocLinks';
import { FIPS_FOR_HYPERSHIFT } from '~/queries/featureGates/featureConstants';
import { useFeatureGate } from '~/queries/featureGates/useFetchFeatureGate';

export function HCPEtcdEncryptionSection() {
  const docLinks = useDocLinks();
  const {
    values: {
      [FieldId.EtcdEncryption]: etcdEncryption,
      [FieldId.EtcdKeyArn]: etcdKeyArn,
      [FieldId.Region]: region,
      [FieldId.FipsCryptography]: fipsCryptography,
    },
    setFieldValue,
  } = useFormState();
  const isFipsForHypershiftEnabled = useFeatureGate(FIPS_FOR_HYPERSHIFT);

  React.useEffect(() => {
    if (!etcdEncryption && !!etcdKeyArn) {
      setFieldValue(FieldId.EtcdKeyArn, '');
    }
  }, [etcdEncryption, etcdKeyArn, setFieldValue]);

  return (
    <>
      <GridItem>
        <FormGroup label="etcd encryption">
          <Split hasGutter>
            <SplitItem>
              <CheckboxField
                name={FieldId.EtcdEncryption}
                label="Encrypt etcd with a custom KMS key"
                isDisabled={fipsCryptography}
              />
            </SplitItem>
            <SplitItem>
              <PopoverHint
                hint={
                  <>
                    {constants.enableAdditionalEtcdHypershiftHint}{' '}
                    <ExternalLink href={docLinks.ROSA_SERVICE_ETCD_ENCRYPTION}>
                      Learn more about etcd encryption
                    </ExternalLink>
                  </>
                }
              />
            </SplitItem>
          </Split>
          <CheckboxDescription>
            Etcd is always encrypted, but you can specify a custom KMS key if desired.
          </CheckboxDescription>
          {isFipsForHypershiftEnabled && fipsCryptography && (
            <FormHelperText>
              <HelperText>
                <HelperTextItem>Required when FIPS cryptography is enabled</HelperTextItem>
              </HelperText>
            </FormHelperText>
          )}
        </FormGroup>
      </GridItem>

      {etcdEncryption ? (
        <>
          <GridItem>
            <TextInputField
              name={FieldId.EtcdKeyArn}
              label="Key ARN"
              validate={(value) => validateAWSKMSKeyARN(value, region)}
              helperText={!etcdKeyArn ? 'Provide a custom key ARN' : ''}
              tooltip={
                <>
                  <p className="pf-v6-u-mb-sm">{constants.awsKeyARN}</p>
                  <ExternalLink href={docLinks.AWS_FINDING_KEY_ARN}>
                    Finding the key ID and ARN
                  </ExternalLink>
                </>
              }
            />
          </GridItem>

          <GridItem>
            <Alert
              className="pf-v6-u-mt-sm"
              isInline
              isLiveRegion
              variant="info"
              title="If you delete the ARN key, the cluster will no longer be available."
            />
          </GridItem>
        </>
      ) : null}
    </>
  );
}

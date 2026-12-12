import React from 'react';
import { Formik } from 'formik';

import docLinks from '~/common/docLinks.mjs';
import { CloudProviderType } from '~/components/clusters/wizards/common/constants';
import { FieldId } from '~/components/clusters/wizards/osd/constants';
import { render, screen } from '~/testUtils';

import { CidrRanges } from './CidrRanges';

const renderCidrRanges = (cloudProvider: CloudProviderType) =>
  render(
    <Formik
      initialValues={{
        [FieldId.CloudProvider]: cloudProvider,
        [FieldId.MultiAz]: 'false',
        [FieldId.CidrDefaultValuesEnabled]: true,
        [FieldId.NetworkPodCidr]: '10.128.0.0/14',
        [FieldId.NetworkMachineCidr]: '10.0.0.0/16',
        [FieldId.NetworkServiceCidr]: '172.30.0.0/16',
        [FieldId.NetworkHostPrefix]: 23,
      }}
      onSubmit={() => undefined}
    >
      <CidrRanges />
    </Formik>,
  );

describe('<CidrRanges />', () => {
  it('opens the AWS network planning page when Amazon Web Services is selected', () => {
    renderCidrRanges(CloudProviderType.Aws);

    expect(screen.getByRole('link', { name: /Learn more to avoid conflicts/ })).toHaveAttribute(
      'href',
      docLinks.CIDR_RANGE_DEFINITIONS_OSD_AWS,
    );
  });

  it('opens the Google Cloud network planning page when Google Cloud is selected', () => {
    renderCidrRanges(CloudProviderType.Gcp);

    expect(screen.getByRole('link', { name: /Learn more to avoid conflicts/ })).toHaveAttribute(
      'href',
      docLinks.CIDR_RANGE_DEFINITIONS_OSD,
    );
  });
});

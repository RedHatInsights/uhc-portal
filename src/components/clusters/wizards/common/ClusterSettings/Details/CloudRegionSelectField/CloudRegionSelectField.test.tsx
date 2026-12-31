import React from 'react';
import { FieldInputProps } from 'formik';

import { awsRegions } from '~/common/__tests__/regions.fixtures';
import { CloudProviderType } from '~/components/clusters/wizards/common';
import { mockUseFormState, render, screen } from '~/testUtils';

import { CloudRegionSelectField } from './CloudRegionSelectField';
import { CheckedRegion } from './validRegions';

jest.mock('~/components/clusters/wizards/hooks/useFormState');

const regions: CheckedRegion[] = awsRegions.slice(0, 3).map((region) => ({
  ...region,
  disableReason: region.enabled ? undefined : 'This region is not supported',
  hide: !region.enabled,
}));

describe('<CloudRegionSelectField />', () => {
  const setFieldValue = jest.fn();
  const handleCloudRegionChange = jest.fn();

  const defaultProps = {
    field: { name: 'region', value: 'us-east-1' } as FieldInputProps<string>,
    cloudProviderID: CloudProviderType.Aws,
    regions,
    cloudProviders: { fulfilled: true, error: false, pending: false },
    handleCloudRegionChange,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseFormState({ setFieldValue });
  });

  it('calls setFieldValue when a different region option is chosen', async () => {
    const { user } = render(<CloudRegionSelectField {...(defaultProps as any)} />);

    await user.click(screen.getByRole('button', { name: 'Region' }));
    await user.click(screen.getByRole('option', { name: 'eu-west-0, Avalon' }));

    expect(setFieldValue).toHaveBeenCalledWith('region', 'eu-west-0');
    expect(handleCloudRegionChange).toHaveBeenCalled();
  });

  it('does not call setFieldValue when the already selected region is chosen again', async () => {
    const { user } = render(<CloudRegionSelectField {...(defaultProps as any)} />);

    await user.click(screen.getByRole('button', { name: 'Region' }));
    await user.click(screen.getByRole('option', { name: 'us-east-1, N. Virginia' }));

    expect(setFieldValue).not.toHaveBeenCalledWith('region', 'us-east-1');
    expect(handleCloudRegionChange).not.toHaveBeenCalled();
  });

  it('shows the loading state when cloud providers are not fulfilled', () => {
    render(
      <CloudRegionSelectField
        {...(defaultProps as any)}
        cloudProviders={{ fulfilled: false, error: false, pending: true }}
      />,
    );

    expect(screen.getByText('Loading region list...')).toBeInTheDocument();
  });
});

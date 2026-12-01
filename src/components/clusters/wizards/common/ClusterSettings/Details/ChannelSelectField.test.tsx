import React from 'react';
import { Formik } from 'formik';

import { FieldId } from '~/components/clusters/wizards/common';
import { checkAccessibility, render, screen } from '~/testUtils';
import { Version } from '~/types/clusters_mgmt.v1';

import { ChannelSelectField, ChannelSelectFieldProps } from './ChannelSelectField';

const defaultVersion: Version = {
  kind: 'Version',
  id: 'openshift-v4.19.7-fast',
  href: '/api/clusters_mgmt/v1/versions/openshift-v4.19.7-fast',
  raw_id: '4.19.7',
  enabled: true,
  default: false,
  channel_group: 'fast',
  available_channels: [
    'candidate-4.19',
    'candidate-4.20',
    'eus-4.20',
    'fast-4.19',
    'fast-4.20',
    'stable-4.19',
    'stable-4.20',
  ],
  end_of_life_timestamp: '2026-12-17T00:00:00Z',
};

const noAvailableChannelsVersion = {
  ...defaultVersion,
  available_channels: [],
};

const buildComponent = (props: ChannelSelectFieldProps) =>
  render(
    <Formik initialValues={{}} onSubmit={() => {}}>
      <ChannelSelectField {...props} />
    </Formik>,
  );

describe('<ChannelSelectField />', () => {
  it('is accessible', async () => {
    const { container } = buildComponent({
      clusterVersion: defaultVersion,
    });

    await checkAccessibility(container);
  });

  it('renders channels when available', async () => {
    const { user } = buildComponent({ clusterVersion: defaultVersion });

    await user.click(screen.getByRole('button', { name: 'Channel' }));

    expect(screen.getByRole('option', { name: 'Select a channel' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'candidate-4.19' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'candidate-4.20' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'fast-4.19' })).toBeInTheDocument();
  });

  it('allows clearing the selected channel', async () => {
    const { user } = render(
      <Formik initialValues={{ [FieldId.VersionChannel]: 'fast-4.19' }} onSubmit={() => {}}>
        <ChannelSelectField clusterVersion={defaultVersion} />
      </Formik>,
    );

    expect(screen.getByRole('button', { name: 'Channel' })).toHaveTextContent('fast-4.19');

    await user.click(screen.getByRole('button', { name: 'Channel' }));
    await user.click(screen.getByRole('option', { name: 'Select a channel' }));

    expect(screen.getByRole('button', { name: 'Channel' })).toHaveTextContent('Select a channel');
  });

  it('renders popover hint', () => {
    buildComponent({ clusterVersion: defaultVersion });

    expect(screen.getByRole('button', { name: 'Update channels information' })).toBeInTheDocument();
  });

  describe('when version is missing', () => {
    it('disables the select and does not show channel options or empty-version message', () => {
      buildComponent({ clusterVersion: undefined });

      expect(
        screen.queryByText('No channels available for the selected version'),
      ).not.toBeInTheDocument();
      expect(screen.queryByText('candidate-4.19')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Channel' })).toBeDisabled();
    });
  });

  describe('when channels are not available', () => {
    it('shows empty message and disables the select', () => {
      buildComponent({ clusterVersion: noAvailableChannelsVersion });

      expect(
        screen.getByText('No channels available for the selected version'),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Channel' })).toBeDisabled();
    });
  });
});

import React from 'react';

import { checkAccessibility, render, screen } from '~/testUtils';

import links from '../../../../../../common/installLinks.mjs';

import RHCOSDownloadAndSelect from './RHCOSDownloadAndSelect';

const rhcosOptions = {
  downloads: [
    {
      buttonText: 'Download RHCOS ISO',
      name: 'OCP-Download-RHCOS-ISO',
      archURL: { x86: links.RHCOS_GENERIC_ISO_X86 },
    },
    {
      buttonText: 'Download RHCOS kernel',
      name: 'OCP-Download-RHCOS-kernel',
      archURL: { x86: links.RHCOS_GENERIC_KERNEL_X86 },
    },
    {
      buttonText: 'Download RHCOS initramfs',
      name: 'OCP-Download-RHCOS-initramfs',
      archURL: { x86: links.RHCOS_GENERIC_INITRAMFS_X86 },
    },
    {
      buttonText: 'Download RHCOS rootfs',
      name: 'OCP-Download-RHCOS-rootfs',
      archURL: { x86: links.RHCOS_GENERIC_ROOTFS_X86 },
    },
  ],
};

const defaultProps = {
  token: { id: 'mockToken', error: false },
  pendoID: '/openshift/install/metal/user-provisioned',
  rhcosDownloads: rhcosOptions.downloads,
};

describe('<RHCOSDownloadAndSelect />', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('is accessible', async () => {
    const { container } = render(<RHCOSDownloadAndSelect {...defaultProps} />);

    await checkAccessibility(container);
  });

  it('displays the button options', () => {
    render(<RHCOSDownloadAndSelect {...defaultProps} />);

    expect(screen.getByText('Download RHCOS ISO')).toBeInTheDocument();
    expect(screen.getByText('Download RHCOS kernel')).toBeInTheDocument();
    expect(screen.getByText('Download RHCOS initramfs')).toBeInTheDocument();
    expect(screen.getByText('Download RHCOS rootfs')).toBeInTheDocument();
  });

  it('displays the arch options', async () => {
    const { user } = render(<RHCOSDownloadAndSelect {...defaultProps} />);

    await user.click(screen.getByRole('button', { name: 'Select architecture: x86_64' }));

    expect(screen.getByRole('listbox', { name: 'Architecture options' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'x86_64' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'aarch64' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'ppc64le' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 's390x' })).toBeInTheDocument();
  });

  it('updates the toggle label when a different architecture is chosen', async () => {
    const { user } = render(<RHCOSDownloadAndSelect {...defaultProps} />);

    await user.click(screen.getByRole('button', { name: 'Select architecture: x86_64' }));
    await user.click(screen.getByRole('option', { name: 'aarch64' }));

    expect(
      screen.getByRole('button', { name: 'Select architecture: aarch64' }),
    ).toBeInTheDocument();
  });

  it('accepts a single rhcosDownloads object instead of an array', () => {
    render(<RHCOSDownloadAndSelect {...defaultProps} rhcosDownloads={rhcosOptions.downloads[0]} />);

    expect(screen.getByText('Download RHCOS ISO')).toBeInTheDocument();
    expect(screen.queryByText('Download RHCOS kernel')).not.toBeInTheDocument();
  });
});

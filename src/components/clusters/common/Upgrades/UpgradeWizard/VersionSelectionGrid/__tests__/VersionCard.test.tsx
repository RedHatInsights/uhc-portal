import React from 'react';

import { checkAccessibility, render, screen } from '~/testUtils';

import VersionCard from '../VersionCard';

describe('<VersionCard>', () => {
  const onKeyDown = jest.fn<void, [React.KeyboardEvent<HTMLInputElement>]>();
  const onClick = jest.fn<void, [React.MouseEvent<HTMLInputElement>]>();

  const defaultProps = {
    isRecommended: true,
    version: '4.5.20',
    onKeyDown,
    onClick,
    isUnMetClusterAcknowledgements: false,
  };

  afterEach(() => {
    jest.clearAllMocks();
  });

  const getCard = (version: string = '4.5.20'): HTMLElement | null =>
    document.getElementById(version);

  it('is accessible when recommended', async () => {
    const { container } = render(<VersionCard {...defaultProps} />);

    expect(screen.getByText('Recommended')).toBeInTheDocument();
    const card = getCard(defaultProps.version);

    expect(card).not.toHaveClass('pf-m-selected');

    await checkAccessibility(container);
  });

  it('should render correctly when selected & not recommended', () => {
    const newProps = {
      ...defaultProps,
      isSelected: true,
      version: '4.5.16',
      isRecommended: false,
    };
    render(<VersionCard {...newProps} />);

    expect(screen.queryByText('Recommended')).not.toBeInTheDocument();

    expect(screen.getByRole('radio')).toBeChecked();
  });

  it('should not render a tooltip without any unmet cluster acknowledgements', () => {
    render(<VersionCard {...defaultProps} />);
    expect(screen.queryByRole('button', { name: 'more information' })).not.toBeInTheDocument();
  });

  it('should render tooltip when has unmet cluster acknowledgements', async () => {
    const newProps = { ...defaultProps, isUnMetClusterAcknowledgements: true, isSelected: true };

    const { user } = render(<VersionCard {...newProps} />);

    const card = getCard(newProps.version);
    await user.click(card!);

    expect(screen.getByRole('button', { name: 'more information' })).toBeInTheDocument();
  });

  it('shows a release notes link for a 4.x patch version', () => {
    render(<VersionCard {...defaultProps} version="4.16.12" />);

    expect(screen.getByRole('link', { name: /View release notes/ })).toHaveAttribute(
      'href',
      'https://docs.redhat.com/en/documentation/openshift_container_platform/4.16/html/release_notes/ocp-4-16-release-notes#ocp-4-16-12',
    );
  });

  it('shows a release notes link without a patch anchor when the patch is 0', () => {
    render(<VersionCard {...defaultProps} version="4.16.0" />);

    expect(screen.getByRole('link', { name: /View release notes/ })).toHaveAttribute(
      'href',
      'https://docs.redhat.com/en/documentation/openshift_container_platform/4.16/html/release_notes/ocp-4-16-release-notes',
    );
  });

  it('shows a release notes link when the version is 5.x', () => {
    render(<VersionCard {...defaultProps} version="5.0.3" />);

    expect(screen.getByRole('link', { name: /View release notes/ })).toHaveAttribute(
      'href',
      'https://docs.redhat.com/en/documentation/openshift_container_platform/5.0/html/release_notes/ocp-5-0-release-notes#ocp-5-0-3',
    );
  });

  it('hides the release notes link when the version is a prerelease', () => {
    render(<VersionCard {...defaultProps} version="5.0.0-rc.1" />);

    expect(screen.queryByRole('link', { name: /View release notes/ })).not.toBeInTheDocument();
  });
});

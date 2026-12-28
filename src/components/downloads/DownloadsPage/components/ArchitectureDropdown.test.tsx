import React from 'react';

import { channels, tools, urls } from '~/common/installLinks.mjs';
import { render, screen } from '~/testUtils';

import ArchitectureDropdown from './ArchitectureDropdown';

describe('<ArchitectureDropdown />', () => {
  const setArchitecture = jest.fn();

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('calls setArchitecture when an architecture option is chosen', async () => {
    const { user } = render(
      <ArchitectureDropdown
        urls={urls}
        tool={tools.ODO}
        channel={channels.STABLE}
        OS="linux"
        architecture="x86"
        setArchitecture={setArchitecture}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Select architecture: x86_64' }));
    expect(screen.getByRole('listbox', { name: 'Architecture options' })).toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: 'ppc64le' }));

    expect(setArchitecture).toHaveBeenCalledWith('ppc');
  });

  it('disables the toggle when only one architecture is available', () => {
    render(
      <ArchitectureDropdown
        urls={urls}
        tool={tools.ODO}
        channel={channels.STABLE}
        OS="windows"
        architecture="x86"
        setArchitecture={setArchitecture}
      />,
    );

    expect(screen.getByRole('button', { name: 'Select architecture: x86_64' })).toBeDisabled();
  });

  it('shows the placeholder label when no architecture is selected', () => {
    render(
      <ArchitectureDropdown
        urls={urls}
        tool={tools.ODO}
        channel={channels.STABLE}
        OS={null}
        architecture={undefined}
        setArchitecture={setArchitecture}
      />,
    );

    expect(
      screen.getByRole('button', { name: 'Select architecture: Select architecture' }),
    ).toBeInTheDocument();
  });
});

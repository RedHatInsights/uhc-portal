import React from 'react';

import { channels, tools, urls } from '~/common/installLinks.mjs';
import { render, screen } from '~/testUtils';

import OperatingSystemDropdown from './OperatingSystemDropdown';

describe('<OperatingSystemDropdown />', () => {
  const setOS = jest.fn();

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('calls setOS with the selected OS when a different option is chosen', async () => {
    const { user } = render(
      <OperatingSystemDropdown
        urls={urls}
        tool={tools.ODO}
        channel={channels.STABLE}
        OS={null}
        setOS={setOS}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Select OS: Select OS' }));
    expect(screen.getByRole('listbox', { name: 'Operating system options' })).toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: 'Linux' }));

    expect(setOS).toHaveBeenCalledWith('linux');
  });

  it('does not call setOS when the already selected OS is chosen again', async () => {
    const { user } = render(
      <OperatingSystemDropdown
        urls={urls}
        tool={tools.ODO}
        channel={channels.STABLE}
        OS="linux"
        setOS={setOS}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Select OS: Linux' }));
    await user.click(screen.getByRole('option', { name: 'Linux' }));

    expect(setOS).not.toHaveBeenCalled();
  });
});

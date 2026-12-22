import React from 'react';

import { checkAccessibility, render, screen } from '~/testUtils';

import DownloadsCategoryDropdown from '../DownloadsCategoryDropdown';
import { downloadsCategories } from '../downloadsStructure';

describe('<DownloadsCategoryDropdown />', () => {
  const setCategory = jest.fn();
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('is accessible', async () => {
    const { container } = render(
      <DownloadsCategoryDropdown selectedCategory="DEV" setCategory={setCategory} />,
    );
    await checkAccessibility(container);
  });

  it('has expected number of options', async () => {
    const { user } = render(
      <DownloadsCategoryDropdown selectedCategory="DEV" setCategory={setCategory} />,
    );

    await user.click(screen.getByRole('button', { name: 'Select category: Developer tools' }));

    expect(screen.getByRole('listbox', { name: 'Download category options' })).toBeInTheDocument();
    expect(screen.getAllByRole('option')).toHaveLength(downloadsCategories().length);
  });

  it('calls setCategory with the selected category key when an option is chosen', async () => {
    const { user } = render(
      <DownloadsCategoryDropdown selectedCategory="ALL" setCategory={setCategory} />,
    );

    await user.click(screen.getByRole('button', { name: 'Select category: All categories' }));
    await user.click(screen.getByRole('option', { name: 'Tokens' }));

    expect(setCategory).toHaveBeenCalledWith('TOKENS');
  });

  it('falls back to the category key in the toggle label when the key is unknown', () => {
    render(
      <DownloadsCategoryDropdown selectedCategory={'UNKNOWN' as 'ALL'} setCategory={setCategory} />,
    );

    expect(screen.getByRole('button', { name: 'Select category: UNKNOWN' })).toBeInTheDocument();
  });
});

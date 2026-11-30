import React from 'react';

import { checkAccessibility, render, screen } from '~/testUtils';

import DisconnectedKMSKeyLocationComboBox from './KMSKeyLocationComboBox';

const kmsRegionsArray = ['us-east-1', 'global'];

describe('<KMSKeyLocationComboBox />', () => {
  const onChange = jest.fn();

  afterEach(() => {
    jest.clearAllMocks();
  });
  const defaultProps = {
    input: { onChange, value: 'us-east-1' },
    kmsRegionsArray,
  };
  describe('when location needs to be fetched', () => {
    it('renders correctly', async () => {
      const { container, user } = render(<DisconnectedKMSKeyLocationComboBox {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: 'KMS location' }));

      expect(screen.getByRole('option', { name: 'us-east-1' })).toBeInTheDocument();
      expect(screen.getByRole('option', { name: 'global' })).toBeInTheDocument();
      await checkAccessibility(container);
    });
  });
});

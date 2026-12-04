import * as React from 'react';

import { defaultClusterFromSubscription } from '~/components/clusters/common/__tests__/defaultClusterFromSubscription.fixtures';
import { isRestrictedEnv } from '~/restrictedEnv';
import { checkAccessibility, render, screen } from '~/testUtils';

import SupportCasesCard from '../SupportCasesCard';

jest.mock('~/restrictedEnv', () => ({
  isRestrictedEnv: jest.fn(),
  SUPPORT_CASE_URL: 'SUPPORT_CASE_URL_VALUE',
}));

const isRestrictedEnvMock = isRestrictedEnv as jest.Mock;

describe('<SupportCasesCard />', () => {
  const defaultProps = {
    cluster: defaultClusterFromSubscription,
  };

  describe('in default environment', () => {
    beforeEach(() => {
      jest.clearAllMocks();
      isRestrictedEnvMock.mockReturnValue(false);
    });

    it('is accessible', async () => {
      // Act
      const { container } = render(<SupportCasesCard {...defaultProps} />);

      // Assert
      await checkAccessibility(container);
    });

    it('shows open and view support cases links', () => {
      // Act
      render(<SupportCasesCard {...defaultProps} />);

      // Assert
      expect(screen.getByRole('link', { name: 'Open support case' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'View support cases' })).toBeInTheDocument();
      expect(screen.queryByTestId('support-cases-table')).not.toBeInTheDocument();
      expect(screen.queryByText('Support cases could not be loaded')).not.toBeInTheDocument();
    });

    it('links open support case button to Red Hat Customer Portal', () => {
      // Act
      render(<SupportCasesCard {...defaultProps} />);

      // Assert
      expect(screen.getByTestId('support-case-btn')).toHaveAttribute(
        'href',
        expect.stringMatching(/access.redhat.com/),
      );
    });

    it('links view support cases button to the Customer Portal case list', () => {
      // Act
      render(<SupportCasesCard {...defaultProps} />);

      // Assert
      expect(screen.getByTestId('view-support-cases-btn')).toHaveAttribute(
        'href',
        expect.stringMatching(/access.redhat.com\/support\/cases\/#\/case\/list/),
      );
    });

    it('uses plan.id so ROSA HCP clusters include the Hosted Control Planes product filter', () => {
      // Arrange
      const hcpCluster = {
        ...defaultClusterFromSubscription,
        subscription: {
          ...defaultClusterFromSubscription.subscription,
          plan: {
            id: 'ROSA-HyperShift',
            type: 'ROSA',
          },
        },
      };

      // Act
      render(<SupportCasesCard cluster={hcpCluster as typeof defaultClusterFromSubscription} />);

      // Assert
      const href = screen.getByTestId('view-support-cases-btn').getAttribute('href') || '';
      expect(decodeURIComponent(href)).toContain(
        'Red Hat OpenShift Service on AWS Hosted Control Planes',
      );
      expect(decodeURIComponent(href)).toContain('Red Hat OpenShift Service on AWS');
      expect(decodeURIComponent(href)).toContain('Red Hat OpenShift Cluster Manager');
    });

    it('hides open support case button when disabled', () => {
      // Act
      render(<SupportCasesCard {...defaultProps} isDisabled />);

      // Assert
      expect(screen.queryByTestId('support-case-btn')).not.toBeInTheDocument();
      expect(screen.getByTestId('view-support-cases-btn')).toBeInTheDocument();
    });
  });

  describe('in Restricted env', () => {
    beforeEach(() => {
      jest.clearAllMocks();
      isRestrictedEnvMock.mockReturnValue(true);
    });

    it('links both buttons to the FedRAMP SNOW instance', () => {
      // Act
      render(<SupportCasesCard {...defaultProps} />);

      // Assert
      expect(screen.getByTestId('support-case-btn')).toHaveAttribute(
        'href',
        'SUPPORT_CASE_URL_VALUE',
      );
      expect(screen.getByTestId('view-support-cases-btn')).toHaveAttribute(
        'href',
        'SUPPORT_CASE_URL_VALUE',
      );
    });
  });
});

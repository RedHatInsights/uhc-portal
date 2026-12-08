import { expect, Page } from '@playwright/test';

import { getCandidateChannelLink, getReleaseNotesLink } from '../../src/common/ocpDocLinks.mjs';

import { BasePage } from './base-page';

const expectDocLink = (link: string | null, message: string): string => {
  expect(link, message).toBeTruthy();
  if (!link) {
    throw new Error(message);
  }
  return link;
};

/**
 * Page object for the Releases page
 */
export class ReleasesPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  /**
   * Assert that we're on the releases page
   */
  async isReleasesPage(): Promise<void> {
    await expect(this.page.getByText('Latest OpenShift releases')).toBeVisible({ timeout: 60000 });
  }

  /**
   * Check if the release version link is visible
   */
  async checkIndividualReleaseVersionLink(version: string): Promise<void> {
    const releaseNotesLink = expectDocLink(
      getReleaseNotesLink(version),
      `Failed to build release notes link for version: ${version}`,
    );
    const versionLink = this.page
      .getByTestId(`version-${version}`)
      .getByRole('link', { name: /^OpenShift\b/ });

    await expect(versionLink).toBeVisible();
    await expect(versionLink).toHaveAttribute('href', releaseNotesLink);
  }

  /**
   * Check if the support status is visible for a version
   */
  async checkIndividualReleaseVersionSupportStatus(
    version: string,
    supportType: string,
  ): Promise<void> {
    const supportRegex = new RegExp(supportType, 'i');
    await expect(
      this.page.getByTestId(`version-${version}`).getByText(supportRegex).first(),
    ).toBeVisible();
  }

  /**
   * Check more information modal for a version
   */
  async checkIndividualReleaseVersionMoreInfo(version: string): Promise<void> {
    const candidateChannelLink = expectDocLink(
      getCandidateChannelLink(version),
      `Failed to build candidate channel link for version: ${version}`,
    );

    // Open more information modal
    await this.page
      .getByTestId(`version-${version}`)
      .getByRole('button', { name: 'More information' })
      .click();

    const candidateLink = this.page.getByRole('link', {
      name: 'Learn more about candidate channels',
    });
    await expect(candidateLink).toBeVisible();
    await expect(candidateLink).toHaveAttribute('href', candidateChannelLink);

    // Close modal
    await this.page.getByRole('button', { name: 'Close' }).first().click();
  }

  /**
   * Check for cluster list link and documentation link
   */
  async checkLatestReleasePageLinks(currentVersion: string): Promise<void> {
    const updateChannelsLink = expectDocLink(
      getCandidateChannelLink(currentVersion),
      `Failed to build update channels link for version: ${currentVersion}`,
    );
    const updatingChannelsLink = this.page.getByRole('link', {
      name: 'Learn more about updating channels',
    });

    await expect(updatingChannelsLink).toBeVisible();
    await expect(updatingChannelsLink).toHaveAttribute('href', updateChannelsLink);

    // Open versions modal
    await this.page
      .getByRole('button', { name: "I don't see these versions as upgrade options for my cluster" })
      .click();

    // Verify clusters list link
    const clustersLink = this.page.getByRole('link', { name: 'clusters list' });
    await expect(clustersLink).toHaveAttribute('href', '/openshift/clusters/list');

    // Close modal
    await this.page.getByRole('button', { name: 'Close' }).first().click();
  }
}

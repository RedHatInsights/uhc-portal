import { expect, Page } from '@playwright/test';

import { getCandidateChannelLink, getReleaseNotesLink } from '../../src/common/ocpDocLinks.mjs';

import { BasePage } from './base-page';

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
    const releaseNotesLink = getReleaseNotesLink(version);
    expect(
      releaseNotesLink,
      `Failed to build release notes link for version: ${version}`,
    ).toBeTruthy();
    const versionLink = this.page.locator(`a[href="${releaseNotesLink}"]`);
    await expect(versionLink).toBeVisible();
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
    // Open more information modal
    await this.page
      .getByTestId(`version-${version}`)
      .getByRole('button', { name: 'More information' })
      .click();

    // Verify candidate channels link (URL varies by version)
    const candidateChannelLink = getCandidateChannelLink(version);
    expect(
      candidateChannelLink,
      `Failed to build candidate channel link for version: ${version}`,
    ).toBeTruthy();
    const candidateLink = this.page.locator(`a[href="${candidateChannelLink}"]`).last();
    await expect(candidateLink).toContainText('Learn more about candidate channels');

    // Close modal
    await this.page.getByRole('button', { name: 'Close' }).first().click();
  }

  /**
   * Check for cluster list link and documentation link
   */
  async checkLatestReleasePageLinks(currentVersion: string): Promise<void> {
    // Verify updating channels link
    const updateChannelsLink = getCandidateChannelLink(currentVersion);
    expect(
      updateChannelsLink,
      `Failed to build update channels link for version: ${currentVersion}`,
    ).toBeTruthy();
    const updatingChannelsLink = this.page.locator(`a[href="${updateChannelsLink}"]`).first();
    await expect(updatingChannelsLink).toContainText('Learn more about updating channels');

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

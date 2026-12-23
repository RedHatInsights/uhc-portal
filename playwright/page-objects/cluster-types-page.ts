import { expect, Locator, Page } from '@playwright/test';

import installLinks from '../../src/common/installLinks.mjs';
import supportLinks from '../../src/common/supportLinks.mjs';

import { BasePage } from './base-page';

/** Doc href for "Learn more about automated", keyed by the clusterType passed from the specs. */
const AUTOMATED_LEARN_MORE: Record<string, string> = {
  aws: installLinks.INSTALL_AWSIPI_LEARN_MORE,
  azure: installLinks.INSTALL_AZUREIPI_GETTING_STARTED,
  azure_stack_hub: installLinks.INSTALL_ASHIPI_GETTING_STARTED,
  bare_metal: installLinks.INSTALL_BAREMETAL_IPI_LEARN_MORE,
  gcp: installLinks.INSTALL_GCPIPI_LEARN_MORE,
  nutanix: installLinks.INSTALL_NUTANIXIPI_GETTING_STARTED,
  'openstack-installer-custom': installLinks.INSTALL_OSPIPI_GETTING_STARTED,
  'vsphere-installer-provisioned': installLinks.INSTALL_VSPHEREIPI_GETTING_STARTED,
};

/** Doc href for "Learn more about full control", keyed by the clusterType passed from the specs. */
const FULL_CONTROL_LEARN_MORE: Record<string, string> = {
  aws: installLinks.INSTALL_AWSUPI_GETTING_STARTED,
  azure: installLinks.INSTALL_AZUREUPI_GETTING_STARTED,
  azure_stack_hub: installLinks.INSTALL_ASHUPI_GETTING_STARTED,
  'bare-metal': installLinks.INSTALL_BAREMETAL_UPI_GETTING_STARTED,
  gcp: installLinks.INSTALL_GCPUPI_GETTING_STARTED,
  'ibm-power': installLinks.INSTALL_POWER_UPI_GETTING_STARTED,
  'ibm-z': installLinks.INSTALL_IBMZ_UPI_GETTING_STARTED,
  'openstack-user': installLinks.INSTALL_OSPUPI_GETTING_STARTED,
  'platform-agnostic': installLinks.INSTALL_GENERIC_GETTING_STARTED,
  vsphere: installLinks.INSTALL_VSPHEREUPI_GETTING_STARTED,
};

const learnMoreHref = (linksByType: Record<string, string>, clusterType: string): string => {
  const href = linksByType[clusterType];
  if (href === undefined) {
    throw new Error(`No Learn more URL mapped for cluster type "${clusterType}"`);
  }
  return href;
};

/**
 * Page object for Cluster Types page functionality
 */
export class ClusterTypesPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  // Locators
  get cloudProviderSection(): Locator {
    return this.page.locator("[data-label='Cloud provider']");
  }

  get datacenterButton(): Locator {
    return this.page.locator('button').filter({ hasText: 'Datacenter' });
  }

  get automatedSection(): Locator {
    return this.page.locator('#select-automated');
  }

  get fullControlSection(): Locator {
    return this.page.locator('#select-full-control');
  }

  get interactiveSection(): Locator {
    return this.page.locator('#select-interactive');
  }

  get agentBasedSection(): Locator {
    return this.page.locator('#select-agent-based');
  }

  get automatedButton(): Locator {
    return this.page.locator('button').filter({ hasText: 'Automated' });
  }

  get fullControlButton(): Locator {
    return this.page.locator('button').filter({ hasText: 'Full control' });
  }

  get interactiveButton(): Locator {
    return this.page.locator('button').filter({ hasText: 'Interactive' });
  }

  get agentBasedButton(): Locator {
    return this.page.locator('button').filter({ hasText: 'Local Agent-based' });
  }

  // Methods
  async isClusterTypesUrl(expectedPath?: string): Promise<void> {
    if (expectedPath) {
      await expect(this.page).toHaveURL(
        new RegExp(expectedPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
      );
    } else {
      await expect(this.page).toHaveURL(new RegExp('/install'));
    }
  }

  async clickCloudProvider(provider: string, techPreview?: boolean): Promise<void> {
    if (techPreview) {
      await expect(this.cloudProviderSection.getByText('Technology Preview')).toBeVisible({
        timeout: 30000,
      });
    }
    await this.cloudProviderSection.getByText(provider).scrollIntoViewIfNeeded();
    await this.cloudProviderSection.getByText(provider).click();
  }

  async clickDatacenter(): Promise<void> {
    await this.datacenterButton.click();
  }

  async clickInfrastructureProvider(provider: string): Promise<void> {
    await this.page.getByRole('link', { name: provider }).click();
  }

  async isClusterTypesScreen(): Promise<void> {
    await expect(
      this.page.locator('h1').filter({ hasText: 'Select an OpenShift cluster type to create' }),
    ).toBeVisible({ timeout: 60000 });
  }

  async isClusterTypesHeader(header: string): Promise<void> {
    await expect(
      this.page.locator('h1').filter({ hasText: `Create an OpenShift Cluster: ${header}` }),
    ).toBeVisible({ timeout: 60000 });
  }

  /** Navigate back to a provider install-type page after a section check navigates away. */
  async returnToProvider(installPath: string): Promise<void> {
    await this.goto(installPath);
  }

  async isAutomated(
    clusterType: string,
    clusterHeader: string,
    clusterArch?: string,
    recommended?: boolean,
  ): Promise<void> {
    const archText = clusterArch && clusterArch.length > 0 ? `${clusterArch} ` : '';

    await this.automatedSection.scrollIntoViewIfNeeded();

    // Check section elements
    await expect(this.automatedSection.locator('h2').filter({ hasText: 'Automated' })).toBeVisible({
      timeout: 30000,
    });

    if (recommended) {
      await expect(this.automatedSection.getByText('Recommended')).toBeVisible({ timeout: 30000 });
    }
    await expect(this.automatedSection.getByText('CLI-based')).toBeVisible({ timeout: 30000 });

    const learnMoreLink = this.automatedSection
      .locator('a')
      .filter({ hasText: 'Learn more about automated' });
    await expect(learnMoreLink).toBeVisible({ timeout: 30000 });
    await expect(learnMoreLink).toHaveAttribute(
      'href',
      learnMoreHref(AUTOMATED_LEARN_MORE, clusterType),
    );

    // Click automated button and verify navigation
    await this.automatedButton.click();

    const expectedHeaderRegex = new RegExp(
      `Install OpenShift on ${clusterHeader} with installer-provisioned ${archText}infrastructure`,
      'i',
    );
    await expect(this.page.locator('h1')).toHaveText(expectedHeaderRegex, { timeout: 30000 });
    await expect(this.page).toHaveURL(new RegExp('installer-provisioned'));
  }

  async isFullControl(
    clusterType: string,
    clusterHeader: string,
    clusterArch?: string,
    nonTested?: boolean,
    recommended?: boolean,
  ): Promise<void> {
    const archText = clusterArch && clusterArch.length > 0 ? `${clusterArch} ` : '';

    await this.fullControlSection.scrollIntoViewIfNeeded();

    // Check section elements
    await expect(
      this.fullControlSection.locator('h2').filter({ hasText: 'Full control' }),
    ).toBeVisible({ timeout: 30000 });

    if (recommended) {
      await expect(this.fullControlSection.getByText('Recommended')).toBeVisible({
        timeout: 30000,
      });
    }
    await expect(this.fullControlSection.getByText('CLI-based')).toBeVisible({ timeout: 30000 });

    if (nonTested) {
      const nonTestedLink = this.fullControlSection
        .locator('a')
        .filter({ hasText: 'non-tested platforms' });
      await expect(nonTestedLink).toBeVisible({ timeout: 30000 });
      await expect(nonTestedLink).toHaveAttribute(
        'href',
        supportLinks.INSTALL_GENERIC_NON_TESTED_PLATFORMS,
      );
    }

    const learnMoreLink = this.fullControlSection
      .locator('a')
      .filter({ hasText: 'Learn more about full control' });
    await expect(learnMoreLink).toBeVisible({ timeout: 30000 });
    await expect(learnMoreLink).toHaveAttribute(
      'href',
      learnMoreHref(FULL_CONTROL_LEARN_MORE, clusterType),
    );

    // Click full control button and verify navigation
    await this.fullControlButton.click();

    const expectedHeader = `Install OpenShift on ${clusterHeader} with user-provisioned ${archText}infrastructure`;
    await expect(this.page.locator('h1')).toHaveText(expectedHeader.trim(), { timeout: 30000 });

    await expect(this.page).toHaveURL(new RegExp('user-provisioned'));
  }

  async isInteractive(nonTested?: boolean, recommended?: boolean): Promise<void> {
    await this.interactiveSection.scrollIntoViewIfNeeded();

    // Check section elements
    await expect(
      this.interactiveSection.locator('h2').filter({ hasText: 'Interactive' }),
    ).toBeVisible({ timeout: 30000 });

    if (recommended) {
      await expect(this.interactiveSection.getByText('Recommended')).toBeVisible({
        timeout: 30000,
      });
    }
    await expect(this.interactiveSection.getByText('Web-based')).toBeVisible({ timeout: 30000 });

    if (nonTested) {
      const nonTestedLink = this.interactiveSection
        .locator('a')
        .filter({ hasText: 'non-tested platforms' });
      await expect(nonTestedLink).toBeVisible({ timeout: 30000 });
      await expect(nonTestedLink).toHaveAttribute(
        'href',
        supportLinks.INSTALL_GENERIC_NON_TESTED_PLATFORMS,
      );
    }

    const learnMoreLink = this.interactiveSection
      .locator('a')
      .filter({ hasText: 'Learn more about interactive' });
    await expect(learnMoreLink).toBeVisible({ timeout: 30000 });
    await expect(learnMoreLink).toHaveAttribute('href', installLinks.INSTALL_ASSISTED_LEARN_MORE);

    // Click interactive button and verify navigation
    await this.interactiveButton.scrollIntoViewIfNeeded();
    await this.interactiveButton.click();

    await expect(
      this.page.locator('h1').filter({ hasText: 'Install OpenShift with the Assisted Installer' }),
    ).toBeVisible({ timeout: 30000 });
  }

  async isLocalAgentBased(
    clusterHeader: string,
    clusterArch?: string,
    nonTested?: boolean,
    recommended?: boolean,
  ): Promise<void> {
    await this.agentBasedSection.scrollIntoViewIfNeeded();

    // Check section elements
    await expect(
      this.agentBasedSection.locator('h2').filter({ hasText: 'Local Agent-based' }),
    ).toBeVisible({ timeout: 30000 });

    if (recommended) {
      await expect(this.agentBasedSection.getByText('Recommended')).toBeVisible({ timeout: 30000 });
    }

    if (nonTested) {
      const nonTestedLink = this.agentBasedSection
        .locator('a')
        .filter({ hasText: 'non-tested platforms' });
      await expect(nonTestedLink).toBeVisible({ timeout: 30000 });
      await expect(nonTestedLink).toHaveAttribute(
        'href',
        supportLinks.INSTALL_GENERIC_NON_TESTED_PLATFORMS,
      );
    }

    const learnMoreLink = this.agentBasedSection
      .locator('a')
      .filter({ hasText: 'Learn more about local agent-based' });
    await expect(learnMoreLink).toBeVisible({ timeout: 30000 });
    await expect(learnMoreLink).toHaveAttribute('href', installLinks.INSTALL_AGENT_LEARN_MORE);

    // Click agent-based button and verify navigation
    await this.agentBasedButton.click();
    const archText = clusterArch && clusterArch.length > 0 ? `${clusterArch} ` : '';
    const expectedHeader = `Install OpenShift on ${clusterHeader} locally ${archText}with Agent`;
    await expect(this.page.locator('h1')).toHaveText(expectedHeader, { timeout: 30000 });
  }
}

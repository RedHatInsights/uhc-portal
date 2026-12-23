import { expect, Locator, Page } from '@playwright/test';

import { DEFAULT_NAVIGATION_TIMEOUT } from '../support/playwright-constants';

import { BasePage } from './base-page';

const CLUSTER_AUTOSCALER_ROUTE = '**/api/clusters_mgmt/v1/clusters/*/autoscaler';

/**
 * Cluster Details → Autoscalers tab page object for ROSA HCP clusters.
 */
export class AutoscalersPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  autoscalersTab(): Locator {
    return this.page.getByRole('tab', { name: 'Autoscalers' });
  }

  autoscalersTabPanel(): Locator {
    return this.page.getByRole('tabpanel', { name: 'Autoscalers' });
  }

  clusterAutoscalerHeading(): Locator {
    return this.autoscalersTabPanel().getByRole('heading', { name: 'Cluster autoscaler' });
  }

  fieldGroup(label: string): Locator {
    return this.autoscalersTabPanel().getByTestId(`autoscaler-field-${label}`);
  }

  fieldTerm(label: string): Locator {
    return this.fieldGroup(label).getByRole('term');
  }

  fieldDefinition(label: string): Locator {
    return this.fieldGroup(label).getByRole('definition');
  }

  scaleDownConfigurationValue(): Locator {
    return this.fieldDefinition('Scale down configuration');
  }

  async expectAutoscalersTabVisible(): Promise<void> {
    await expect(this.autoscalersTab()).toBeVisible();
  }

  async navigateToAutoscalersTab(): Promise<void> {
    await this.autoscalersTab().click();
    await expect(this.autoscalersTab()).toHaveAttribute('aria-selected', 'true');
    await expect(this.page).toHaveURL(/#autoscalers/);
  }

  async isAutoscalersPage(): Promise<void> {
    await expect(this.page).toHaveURL(/#autoscalers/);
    await expect(this.clusterAutoscalerHeading()).toBeVisible({
      timeout: DEFAULT_NAVIGATION_TIMEOUT,
    });
  }

  async clearClusterAutoscalerMock(): Promise<void> {
    await this.page.unroute(CLUSTER_AUTOSCALER_ROUTE);
  }

  async loadAutoscalersWithMock(body: unknown): Promise<void> {
    await this.clearClusterAutoscalerMock();
    await this.page.route(CLUSTER_AUTOSCALER_ROUTE, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(body),
      }),
    );
    await this.page.reload({ waitUntil: 'domcontentloaded' });
    await this.isAutoscalersPage();
    await expect(
      this.autoscalersTabPanel().locator('[data-testid^="autoscaler-field-"]').first(),
    ).toBeVisible({ timeout: DEFAULT_NAVIGATION_TIMEOUT });
  }

  async expectFieldLabelsVisible(labels: string[]): Promise<void> {
    await Promise.all(labels.map((label) => expect(this.fieldTerm(label)).toBeVisible()));
  }

  async expectFieldLabelsHidden(labels: string[]): Promise<void> {
    await Promise.all(labels.map((label) => expect(this.fieldGroup(label)).toHaveCount(0)));
  }

  async expectFieldValuesPresent(labels: string[]): Promise<void> {
    await Promise.all(labels.map((label) => expect(this.fieldDefinition(label)).not.toBeEmpty()));
  }

  async expectFieldValues(fieldValues: Record<string, string>): Promise<void> {
    await Promise.all(
      Object.entries(fieldValues).map(([label, value]) =>
        expect(this.fieldDefinition(label)).toHaveText(value),
      ),
    );
  }

  async expectScaleDownEnabledLayout(scaleDownDetailLabels: string[]): Promise<void> {
    await expect(this.scaleDownConfigurationValue()).toHaveText('Enabled');
    await this.expectFieldLabelsVisible(scaleDownDetailLabels);
    await this.expectFieldValuesPresent(scaleDownDetailLabels);
  }

  async expectScaleDownDisabledLayout(scaleDownDetailLabels: string[]): Promise<void> {
    await expect(this.scaleDownConfigurationValue()).toHaveText('Disabled');
    await this.expectFieldLabelsHidden(scaleDownDetailLabels);
  }
}

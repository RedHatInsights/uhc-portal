import { Page, Locator, expect } from '@playwright/test';
import { BasePage } from './base-page';

/**
 * Downloads page object for Playwright tests
 */
export class DownloadsPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async selectMenuOption(dropdownDataTestId: string, optionName: string): Promise<void> {
    const toggle = this.page.getByTestId(dropdownDataTestId);
    await toggle.click();
    await this.page.getByRole('option', { name: optionName, exact: true }).click();
  }

  async filterByCategory(category: string): Promise<void> {
    await this.selectMenuOption('downloads-category-dropdown', category);
  }

  async clickExpandAll(): Promise<void> {
    const expandButton = this.page.getByText('Expand all');
    if (await expandButton.isVisible()) {
      await expandButton.click();
    }
  }

  getToggleButton(toolName: string): Locator {
    const row = this.page.getByRole('row', { name: new RegExp(toolName, 'i') });
    return row.getByRole('button', { name: 'Details' });
  }

  async clickToggleButton(toolName: string): Promise<void> {
    await this.getToggleButton(toolName).click();
  }

  async isRowExpanded(toolName: string): Promise<boolean> {
    const toggle = this.getToggleButton(toolName);
    const expanded = await toggle.getAttribute('aria-expanded');
    return expanded === 'true';
  }

  async clickCollapseAll(): Promise<void> {
    const collapseButton = this.page.getByText('Collapse all');
    if (await collapseButton.isVisible()) {
      await collapseButton.click();
    }
  }

  async isDownloadsPage(): Promise<void> {
    // Wait for the header with timeout
    await expect(this.page.locator('h1').filter({ hasText: 'Downloads' })).toBeVisible({
      timeout: 50000,
    });
  }

  pullSecretSection(): Locator {
    return this.page.getByTestId('expandable-row-pull-secret');
  }

  tokenSection(): Locator {
    return this.page.getByTestId('downloads-section-TOKENS');
  }

  downloadPullSecretButton(): Locator {
    return this.pullSecretSection().locator('button').filter({ hasText: 'Download' });
  }

  copyPullSecretButton(): Locator {
    return this.pullSecretSection().locator('button').filter({ hasText: 'Copy' });
  }

  async isVisibleRowContaining(substring: string): Promise<void> {
    await expect(this.page.getByText(substring)).toBeVisible();
  }

  async isHiddenRowContaining(substring: string): Promise<void> {
    await expect(this.page.getByText(substring)).not.toBeVisible();
  }

  async rowDoesNotExist(rowDataTestId: string): Promise<void> {
    await expect(this.page.getByTestId(rowDataTestId)).not.toBeVisible();
  }

  async clickExpandableRow(substring: string): Promise<void> {
    // Find the expand button by looking for buttons with expand-toggle
    await this.page.locator('button[id*="expand-toggle"]').first().click();
  }

  async openDropdownOptionLabels(
    dropdownDataTestId: string,
    { enabledOnly = false }: { enabledOnly?: boolean } = {},
  ): Promise<string[]> {
    const toggle = this.page.getByTestId(dropdownDataTestId);
    await toggle.click();

    const options = this.page.getByRole('listbox').getByRole('option');
    const count = await options.count();
    const labels: string[] = [];

    for (let i = 0; i < count; i++) {
      const option = options.nth(i);
      if (enabledOnly) {
        const isDisabled =
          (await option.isDisabled()) || (await option.getAttribute('aria-disabled')) === 'true';
        if (isDisabled) {
          continue;
        }
      }
      labels.push(((await option.textContent()) ?? '').trim());
    }

    await this.page.keyboard.press('Escape');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    return labels;
  }

  async allDropdownOptions(dropdownDataTestId: string, testValues: string[]): Promise<void> {
    expect(await this.openDropdownOptionLabels(dropdownDataTestId)).toEqual(testValues);
  }

  async enabledDropdownOptions(dropdownDataTestId: string, testValues: string[]): Promise<void> {
    expect(await this.openDropdownOptionLabels(dropdownDataTestId, { enabledOnly: true })).toEqual(
      testValues,
    );
  }
}

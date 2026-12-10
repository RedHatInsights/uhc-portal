import { expect, Locator, Page } from '@playwright/test';

import { BasePage } from './base-page';

/**
 * Cluster Details → Networking tab page object for Playwright tests.
 */
export class NetworkingPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  networkingTab(): Locator {
    return this.page.getByRole('tab', { name: 'Networking' });
  }

  networkingTabPanel(): Locator {
    return this.page.getByRole('tabpanel', { name: 'Networking' });
  }

  async navigateToNetworkingTab(): Promise<void> {
    await this.networkingTab().click();
    await expect(
      this.networkingTabPanel().getByText('Cluster ingress', { exact: true }),
    ).toBeVisible({ timeout: 60000 });
  }

  /**
   * Opens Networking and waits until a real default-router address is rendered.
   * On ingress query error the UI still renders empty cards (`*.undefined`); do not treat
   * that as loaded configuration. Prefer this UI check over waitForResponse — the routers
   * GET often completes while cluster details mount (before Networking is selected).
   */
  async navigateToNetworkingTabWithIngressesLoaded(): Promise<void> {
    await this.navigateToNetworkingTab();
    await this.expectDefaultApplicationRouterLoaded();
  }

  async expectDefaultApplicationRouterLoaded(): Promise<void> {
    await this.scrollToApplicationIngressSection();
    // Error/empty router state renders `*.undefined` or `*.`; a loaded default has a real host.
    await expect(this.defaultApplicationRouterInput()).toHaveValue(/\*\..+\..+/, {
      timeout: 30000,
    });
  }

  /** Alias used by GCP custom-ingress day-2 specs. */
  async goToNetworkingTab(): Promise<void> {
    await this.navigateToNetworkingTab();
  }

  applicationIngressCard(): Locator {
    return this.networkingTabPanel().getByTestId('application-ingress-card');
  }

  applicationIngressTitle(): Locator {
    return this.networkingTabPanel().getByText('Application ingress', { exact: true });
  }

  /** Namespace ownership policy switch on the Application ingress card (label varies by policy). */
  applicationIngressNamespaceOwnershipStrictSwitch(): Locator {
    return this.applicationIngressCard().getByRole('switch', { name: 'Strict' });
  }

  applicationIngressNamespaceOwnershipInterNamespaceSwitch(): Locator {
    return this.applicationIngressCard().getByRole('switch', {
      name: 'Inter-namespace ownership allowed',
    });
  }

  /** Wildcard policy switch on the Application ingress card (label is Allowed or Disallowed). */
  applicationIngressWildcardPolicyAllowedSwitch(): Locator {
    return this.applicationIngressCard().getByRole('switch', { name: 'Allowed' });
  }

  applicationIngressWildcardPolicyDisallowedSwitch(): Locator {
    return this.applicationIngressCard().getByRole('switch', { name: 'Disallowed' });
  }

  static isNamespaceOwnershipPolicyStrict(namespaceOwnershipPolicy: string): boolean {
    return namespaceOwnershipPolicy.toLowerCase().includes('strict');
  }

  static isWildcardPolicyDisallowed(wildcardPolicy: string): boolean {
    return wildcardPolicy.toLowerCase().includes('disallow');
  }

  /**
   * Application ingress is below cluster ingress on the Networking tab; auto-scroll often stops
   * at VPC farther down. The card title is plain text (not a heading) in the a11y tree.
   */
  async scrollToApplicationIngressSection(): Promise<void> {
    const routerInput = this.defaultApplicationRouterInput();
    await routerInput.scrollIntoViewIfNeeded();
    await expect(routerInput).toBeVisible({ timeout: 30000 });
    await expect(this.applicationIngressTitle()).toBeVisible({ timeout: 30000 });
  }

  async expectApplicationIngressRouteSelectorCardVisible(): Promise<void> {
    await expect(this.applicationIngressRouteSelectorCardInput()).toBeVisible();
  }

  async expectApplicationIngressExcludedNamespacesCardVisible(): Promise<void> {
    await expect(this.applicationIngressExcludedNamespacesCardInput()).toBeVisible();
  }

  async expectEditApplicationIngressButtonVisible(): Promise<void> {
    await expect(this.editApplicationIngressButton()).toBeVisible();
  }

  async expectApplicationIngressRouteSelectorCardValue(value: string): Promise<void> {
    await expect(this.applicationIngressRouteSelectorCardInput()).toHaveValue(value);
  }

  async expectApplicationIngressExcludedNamespacesCardValue(value: string): Promise<void> {
    await expect(this.applicationIngressExcludedNamespacesCardInput()).toHaveValue(value);
  }

  async expectApplicationIngressNamespaceOwnershipPolicy(
    namespaceOwnershipPolicy: string,
  ): Promise<void> {
    const isStrict = NetworkingPage.isNamespaceOwnershipPolicyStrict(namespaceOwnershipPolicy);
    if (isStrict) {
      await expect(this.applicationIngressNamespaceOwnershipStrictSwitch()).toBeChecked();
    } else {
      await expect(this.applicationIngressNamespaceOwnershipInterNamespaceSwitch()).toBeVisible();
      await expect(
        this.applicationIngressNamespaceOwnershipInterNamespaceSwitch(),
      ).not.toBeChecked();
    }
  }

  async expectApplicationIngressWildcardPolicy(wildcardPolicy: string): Promise<void> {
    const disallowed = NetworkingPage.isWildcardPolicyDisallowed(wildcardPolicy);
    if (disallowed) {
      await expect(this.applicationIngressWildcardPolicyDisallowedSwitch()).toBeVisible();
      await expect(this.applicationIngressWildcardPolicyDisallowedSwitch()).not.toBeChecked();
    } else {
      await expect(this.applicationIngressWildcardPolicyAllowedSwitch()).toBeChecked();
    }
  }

  async expectEditApplicationIngressModalRouteSelectorValue(value: string): Promise<void> {
    await expect(this.editApplicationIngressRouteSelectorInput()).toHaveValue(value);
  }

  async expectEditApplicationIngressModalExcludedNamespacesValue(value: string): Promise<void> {
    await expect(this.editApplicationIngressExcludedNamespacesInput()).toHaveValue(value);
  }

  async expectEditApplicationIngressModalSaveDisabled(): Promise<void> {
    await expect(this.editModalSaveButton()).toBeDisabled();
  }

  descriptionListValue(container: Locator, term: string): Locator {
    return container.locator('dt').filter({ hasText: term }).locator('+ dd');
  }

  editModalRouteSelectorInput(): Locator {
    return this.editApplicationIngressRouteSelectorInput();
  }

  editModalExcludedNamespacesInput(): Locator {
    return this.editApplicationIngressExcludedNamespacesInput();
  }

  editModalSaveButton(): Locator {
    return this.networkingModalSaveButton();
  }

  editModalCancelButton(): Locator {
    return this.networkingModalCancelButton();
  }

  async closeEditApplicationIngressModal(): Promise<void> {
    await this.cancelNetworkingModal();
  }

  async blurRouteSelectorField(): Promise<void> {
    await this.editModalExcludedNamespacesInput().click();
  }

  async blurExcludedNamespacesField(): Promise<void> {
    await this.editModalRouteSelectorInput().click();
  }

  editClusterIngressButton(): Locator {
    return this.page.getByRole('button', { name: 'Edit cluster ingress' });
  }

  editApplicationIngressButton(): Locator {
    return this.networkingTabPanel().getByRole('button', { name: 'Edit application ingress' });
  }

  editClusterWideProxyButton(): Locator {
    return this.page.getByRole('button', { name: 'Edit cluster-wide proxy' });
  }

  networkingOpenConsoleLink(): Locator {
    return this.networkingTabPanel().getByRole('link', { name: 'Open console' });
  }

  /**
   * ClipboardCopy fields expose aria-label "Copyable input".
   * On the Networking tab, console URL is first and Control Plane API is second.
   */
  networkingConsoleUrlClipboard(): Locator {
    return this.networkingTabPanel().getByRole('textbox', { name: 'Copyable input' }).first();
  }

  networkingControlPlaneApiEndpointClipboard(): Locator {
    return this.networkingTabPanel().getByRole('textbox', { name: 'Copyable input' }).nth(1);
  }

  defaultApplicationRouterInput(): Locator {
    return this.networkingTabPanel().getByLabel('Default application router');
  }

  apiPrivacyLabel(privacy: string): Locator {
    return this.networkingTabPanel().getByText(`${privacy} API`, { exact: true });
  }

  applicationRouterPrivacyLabel(privacy: string): Locator {
    return this.networkingTabPanel().getByText(`${privacy} router`, { exact: true });
  }

  networkingConsoleUrlWithDomainPrefixPattern(domainPrefix: string): RegExp {
    return new RegExp(
      `https:\\/\\/console-openshift-console\\.apps\\.[^\\s]*${this.escapeRegExp(domainPrefix)}`,
    );
  }

  networkingApiEndpointWithDomainPrefixPattern(domainPrefix: string): RegExp {
    return new RegExp(`^https:\\/\\/api\\.${this.escapeRegExp(domainPrefix)}\\.`);
  }

  applicationRouterCardPattern(domainPrefix: string): RegExp {
    return new RegExp(`^\\*\\.apps\\.rosa\\.${this.escapeRegExp(domainPrefix)}`);
  }

  applicationRouterEditModalPattern(domainPrefix: string): RegExp {
    return new RegExp(`^(?:\\*\\.)?apps\\.rosa\\.${this.escapeRegExp(domainPrefix)}`);
  }

  /** OSD (non-ROSA) application router values include the domain prefix under *.apps. */
  osdApplicationRouterPattern(domainPrefix: string): RegExp {
    return new RegExp(`apps\\.[^\\s]*${this.escapeRegExp(domainPrefix)}`);
  }

  applicationIngressRouteSelectorCardInput(): Locator {
    return this.networkingTabPanel().getByRole('textbox', { name: 'Route selector' });
  }

  applicationIngressExcludedNamespacesCardInput(): Locator {
    return this.networkingTabPanel().getByRole('textbox', { name: 'Excluded namespaces' });
  }

  applicationIngressExcludeNamespaceSelectorsCardInput(): Locator {
    return this.networkingTabPanel().getByRole('textbox', {
      name: 'Exclude namespace selectors',
    });
  }

  editClusterIngressModal(): Locator {
    return this.page.getByRole('dialog', { name: 'Edit cluster ingress' });
  }

  editApplicationIngressModal(): Locator {
    return this.page.getByRole('dialog', { name: 'Edit application ingress' });
  }

  editClusterWideProxyModal(): Locator {
    return this.page.getByRole('dialog', { name: /Edit cluster-wide Proxy/i });
  }

  editClusterIngressPrivacyWarning(): Locator {
    return this.editClusterIngressModal().getByText(
      'Editing the privacy settings may require additional actions in your cloud provider account to maintain access.',
    );
  }

  editClusterIngressPrivacyLearnMoreLink(): Locator {
    return this.editClusterIngressModal().getByRole('link', {
      name: /Learn more about cluster privacy/i,
    });
  }

  editClusterIngressApiEndpointClipboard(): Locator {
    return this.editClusterIngressModal().getByRole('textbox', { name: 'Copyable input' });
  }

  makeApiPrivateCheckbox(): Locator {
    return this.editClusterIngressModal().getByRole('checkbox', { name: 'Make API private' });
  }

  editApplicationIngressRouterInput(): Locator {
    // Label is on a parent FormGroup; nested ReduxVerticalFormGroup input has no accessible name.
    return this.editApplicationIngressModal().locator('input[name="default_router_address"]');
  }

  /**
   * Formik route/excluded-namespace inputs: label is on a parent FormGroup without fieldId,
   * so no accessible name is exposed. Prefer role/label when product wiring improves.
   */
  editApplicationIngressRouteSelectorInput(): Locator {
    return this.editApplicationIngressModal().locator('input[name="defaultRouterSelectors"]');
  }

  editApplicationIngressExcludedNamespacesInput(): Locator {
    return this.editApplicationIngressModal().locator(
      'input[name="defaultRouterExcludedNamespacesFlag"]',
    );
  }

  editApplicationIngressTlsSecretInput(): Locator {
    return this.editApplicationIngressModal().getByRole('textbox', { name: 'TLS Secret name' });
  }

  editApplicationIngressHostnameInput(): Locator {
    return this.editApplicationIngressModal().getByRole('textbox', { name: 'Hostname' });
  }

  editApplicationIngressConsoleHostnameInput(): Locator {
    return this.editApplicationIngressModal().getByRole('textbox', { name: 'Console hostname' });
  }

  editApplicationIngressConsoleTlsSecretInput(): Locator {
    return this.editApplicationIngressModal().getByRole('textbox', {
      name: 'Console TLS secret name',
    });
  }

  editApplicationIngressDownloadsHostnameInput(): Locator {
    return this.editApplicationIngressModal().getByRole('textbox', { name: 'Downloads hostname' });
  }

  editApplicationIngressDownloadsTlsSecretInput(): Locator {
    return this.editApplicationIngressModal().getByRole('textbox', {
      name: 'Downloads TLS secret name',
    });
  }

  applicationIngressConsoleHostnameCardInput(): Locator {
    return this.applicationIngressCard().getByRole('textbox', { name: 'Console hostname' });
  }

  applicationIngressConsoleTlsSecretCardInput(): Locator {
    return this.applicationIngressCard().getByRole('textbox', {
      name: 'Console TLS secret name',
    });
  }

  applicationIngressDownloadsHostnameCardInput(): Locator {
    return this.applicationIngressCard().getByRole('textbox', { name: 'Downloads hostname' });
  }

  applicationIngressDownloadsTlsSecretCardInput(): Locator {
    return this.applicationIngressCard().getByRole('textbox', {
      name: 'Downloads TLS secret name',
    });
  }

  editApplicationIngressErrorAlert(): Locator {
    return this.editApplicationIngressModal().getByText('Error editing application ingress');
  }

  async blurTlsSecretField(): Promise<void> {
    await this.editApplicationIngressHostnameInput().click();
  }

  async blurTlsHostnameField(): Promise<void> {
    await this.editApplicationIngressTlsSecretInput().click();
  }

  async blurBothTlsPairFields(): Promise<void> {
    await this.editApplicationIngressTlsSecretInput().click();
    await this.editApplicationIngressHostnameInput().click();
    await this.editApplicationIngressRouteSelectorInput().click();
  }

  async blurConsoleHostnameField(): Promise<void> {
    await this.editApplicationIngressConsoleTlsSecretInput().click();
  }

  async blurConsoleTlsSecretField(): Promise<void> {
    await this.editApplicationIngressConsoleHostnameInput().click();
  }

  async blurDownloadsHostnameField(): Promise<void> {
    await this.editApplicationIngressDownloadsTlsSecretInput().click();
  }

  async blurDownloadsTlsSecretField(): Promise<void> {
    await this.editApplicationIngressDownloadsHostnameInput().click();
  }

  async blurConsoleComponentRoutePairFields(): Promise<void> {
    await this.editApplicationIngressConsoleTlsSecretInput().click();
    await this.editApplicationIngressConsoleHostnameInput().click();
    await this.editApplicationIngressDownloadsHostnameInput().click();
  }

  async blurDownloadsComponentRoutePairFields(): Promise<void> {
    await this.editApplicationIngressDownloadsTlsSecretInput().click();
    await this.editApplicationIngressDownloadsHostnameInput().click();
    await this.editApplicationIngressConsoleHostnameInput().click();
  }

  async fillHcpComponentRouteFields(fields: {
    consoleHostname?: string;
    consoleTlsSecretRef?: string;
    downloadsHostname?: string;
    downloadsTlsSecretRef?: string;
  }): Promise<void> {
    if (fields.consoleHostname !== undefined) {
      await this.editApplicationIngressConsoleHostnameInput().fill(fields.consoleHostname);
    }
    if (fields.consoleTlsSecretRef !== undefined) {
      await this.editApplicationIngressConsoleTlsSecretInput().fill(fields.consoleTlsSecretRef);
    }
    if (fields.downloadsHostname !== undefined) {
      await this.editApplicationIngressDownloadsHostnameInput().fill(fields.downloadsHostname);
    }
    if (fields.downloadsTlsSecretRef !== undefined) {
      await this.editApplicationIngressDownloadsTlsSecretInput().fill(fields.downloadsTlsSecretRef);
    }
  }

  async expectHcpComponentRouteCardValues(fields: {
    consoleHostname?: string;
    consoleTlsSecretRef?: string;
    downloadsHostname?: string;
    downloadsTlsSecretRef?: string;
  }): Promise<void> {
    await this.scrollToApplicationIngressSection();
    if (fields.consoleHostname !== undefined) {
      await expect(this.applicationIngressConsoleHostnameCardInput()).toHaveValue(
        fields.consoleHostname,
        { timeout: 60000 },
      );
    }
    if (fields.consoleTlsSecretRef !== undefined) {
      await expect(this.applicationIngressConsoleTlsSecretCardInput()).toHaveValue(
        fields.consoleTlsSecretRef,
      );
    }
    if (fields.downloadsHostname !== undefined) {
      await expect(this.applicationIngressDownloadsHostnameCardInput()).toHaveValue(
        fields.downloadsHostname,
      );
    }
    if (fields.downloadsTlsSecretRef !== undefined) {
      await expect(this.applicationIngressDownloadsTlsSecretCardInput()).toHaveValue(
        fields.downloadsTlsSecretRef,
      );
    }
  }

  async expectHcpComponentRouteModalValues(fields: {
    consoleHostname?: string;
    consoleTlsSecretRef?: string;
    downloadsHostname?: string;
    downloadsTlsSecretRef?: string;
  }): Promise<void> {
    if (fields.consoleHostname !== undefined) {
      await expect(this.editApplicationIngressConsoleHostnameInput()).toHaveValue(
        fields.consoleHostname,
      );
    }
    if (fields.consoleTlsSecretRef !== undefined) {
      await expect(this.editApplicationIngressConsoleTlsSecretInput()).toHaveValue(
        fields.consoleTlsSecretRef,
      );
    }
    if (fields.downloadsHostname !== undefined) {
      await expect(this.editApplicationIngressDownloadsHostnameInput()).toHaveValue(
        fields.downloadsHostname,
      );
    }
    if (fields.downloadsTlsSecretRef !== undefined) {
      await expect(this.editApplicationIngressDownloadsTlsSecretInput()).toHaveValue(
        fields.downloadsTlsSecretRef,
      );
    }
  }

  async saveHcpComponentRouteFields(fields: {
    consoleHostname?: string;
    consoleTlsSecretRef?: string;
    downloadsHostname?: string;
    downloadsTlsSecretRef?: string;
  }): Promise<void> {
    await this.openEditApplicationIngressModal();
    await this.fillHcpComponentRouteFields(fields);
    await expect(this.networkingModalSaveButton()).toBeEnabled();
    await this.saveNetworkingModal();
  }

  editApplicationIngressExcludeNamespaceSelectorKeyInput(index = 0): Locator {
    return this.editApplicationIngressModal()
      .getByRole('textbox', {
        name: 'Exclude namespace selector key',
      })
      .nth(index);
  }

  editApplicationIngressExcludeNamespaceSelectorValuesInput(index = 0): Locator {
    return this.editApplicationIngressModal()
      .getByRole('textbox', {
        name: 'Exclude namespace selector values',
      })
      .nth(index);
  }

  addExcludeNamespaceSelectorButton(): Locator {
    return this.editApplicationIngressModal().getByRole('button', { name: 'Add selector' });
  }

  removeExcludeNamespaceSelectorButton(index = 0): Locator {
    return this.editApplicationIngressModal()
      .getByRole('button', { name: 'Remove item' })
      .nth(index);
  }

  async expectTextInEditApplicationIngressModal(
    text: string,
    present: boolean = true,
    count: number = 1,
  ): Promise<void> {
    const locator = this.editApplicationIngressModal().getByText(text);
    if (present) {
      await expect(locator).toHaveCount(count);
    } else {
      await expect(locator).toHaveCount(0);
    }
  }

  clusterWideProxyLearnMoreLink(): Locator {
    return this.editClusterWideProxyModal().getByRole('link', {
      name: /Learn more about configuring a cluster-wide proxy/i,
    });
  }

  httpProxyUrlInput(): Locator {
    return this.editClusterWideProxyModal().getByRole('textbox', { name: /HTTP Proxy URL/i });
  }

  httpsProxyUrlInput(): Locator {
    return this.editClusterWideProxyModal().getByRole('textbox', { name: /HTTPS Proxy URL/i });
  }

  noProxyDomainsInput(): Locator {
    return this.editClusterWideProxyModal().getByRole('textbox', { name: /No Proxy domains/i });
  }

  /**
   * Open Networking-tab edit dialog (application ingress, cluster ingress, or cluster-wide proxy).
   * Prefer this over a generic dialog role so Save/Cancel/hide waits stay scoped.
   */
  openNetworkingModal(): Locator {
    return this.page.getByRole('dialog', {
      name: /Edit (application ingress|cluster ingress|cluster-wide Proxy)/i,
    });
  }

  networkingModalSaveButton(): Locator {
    return this.openNetworkingModal().getByRole('button', { name: 'Save' });
  }

  networkingModalCancelButton(): Locator {
    return this.openNetworkingModal().getByRole('button', { name: /Cancel/i });
  }

  clusterWideProxyHeading(): Locator {
    return this.networkingTabPanel().getByRole('heading', { name: 'Cluster-wide Proxy' });
  }

  httpProxyUrlTerm(): Locator {
    // PatternFly DescriptionListTerm often has no computed accessible name for getByRole({ name }).
    return this.networkingTabPanel()
      .getByRole('term')
      .filter({ hasText: /^HTTP proxy URL$/ });
  }

  httpsProxyUrlTerm(): Locator {
    return this.networkingTabPanel()
      .getByRole('term')
      .filter({ hasText: /^HTTPS proxy URL$/ });
  }

  /**
   * Asserts the HTTP proxy URL definition value under Cluster-wide Proxy.
   * Pairs the HTTP proxy URL term with the matching definition text (no DOM parent/xpath).
   */
  async expectHttpProxyUrl(value: string): Promise<void> {
    await expect(this.clusterWideProxyHeading()).toBeVisible();
    await expect(this.httpProxyUrlTerm()).toBeVisible();
    await expect(
      this.networkingTabPanel()
        .getByRole('definition')
        .filter({ hasText: new RegExp(`^${this.escapeRegExp(value)}$`) })
        .first(),
    ).toHaveText(value);
  }

  async scrollToClusterWideProxySection(): Promise<void> {
    await this.editClusterWideProxyButton().scrollIntoViewIfNeeded();
    await expect(this.clusterWideProxyHeading()).toBeVisible({ timeout: 30000 });
  }

  async expectNetworkingCidrRanges(cidr: {
    MachineCIDR: string;
    ServiceCIDR: string;
    PodCIDR: string;
    Hostprefix: string;
  }): Promise<void> {
    const panel = this.networkingTabPanel();
    await expect(panel.getByText('CIDR ranges', { exact: true })).toBeVisible({
      timeout: 30000,
    });
    await expect(panel.getByText('Machine CIDR', { exact: true })).toBeVisible();
    await expect(panel.getByText(cidr.MachineCIDR, { exact: true })).toBeVisible();
    await expect(panel.getByText('Service CIDR', { exact: true })).toBeVisible();
    await expect(panel.getByText(cidr.ServiceCIDR, { exact: true })).toBeVisible();
    await expect(panel.getByText('Pod CIDR', { exact: true })).toBeVisible();
    await expect(panel.getByText(cidr.PodCIDR, { exact: true })).toBeVisible();
    await expect(panel.getByText('Host prefix', { exact: true })).toBeVisible();
    await expect(panel.getByText(cidr.Hostprefix, { exact: true })).toBeVisible();
  }

  vpcDetailsCardTitle(): Locator {
    return this.networkingTabPanel().getByRole('heading', {
      name: 'Virtual Private Cloud (VPC)',
      exact: true,
    });
  }

  firewallRulesTerm(): Locator {
    return this.networkingTabPanel()
      .getByRole('term')
      .filter({ hasText: /^Firewall rules$/ });
  }

  async expectFirewallRulesValue(firewallRulesName: string): Promise<void> {
    await expect(this.vpcDetailsCardTitle()).toBeVisible({ timeout: 30000 });
    await expect(this.firewallRulesTerm()).toBeVisible();
    // Pair the Firewall rules term with its sibling definition in the DescriptionListGroup.
    await expect(this.firewallRulesTerm().locator('..').getByRole('definition')).toHaveText(
      firewallRulesName,
    );
  }

  consoleUrlPendingAlert(title: string): Locator {
    return this.networkingTabPanel().getByText(title);
  }

  async expectConsoleUrlPendingAlertVisible(title: string): Promise<void> {
    await expect(this.consoleUrlPendingAlert(title)).toBeVisible({ timeout: 60000 });
  }

  async openEditClusterIngressModal(): Promise<void> {
    await this.editClusterIngressButton().click();
    await expect(this.editClusterIngressModal()).toBeVisible({ timeout: 30000 });
  }

  async openEditClusterWideProxyModal(): Promise<void> {
    await this.scrollToClusterWideProxySection();
    await this.editClusterWideProxyButton().click();
    await expect(this.editClusterWideProxyModal()).toBeVisible({ timeout: 30000 });
  }

  async openEditApplicationIngressModal(): Promise<void> {
    await this.scrollToApplicationIngressSection();
    await this.editApplicationIngressButton().click();
    await expect(this.editApplicationIngressModal()).toBeVisible({ timeout: 30000 });
  }

  excludeNamespaceSelectorKeyInputs(): Locator {
    return this.editApplicationIngressModal().getByRole('textbox', {
      name: 'Exclude namespace selector key',
    });
  }

  async fillExcludeNamespaceSelectorRow(
    index: number,
    fields: { key: string; values: string },
  ): Promise<void> {
    await this.editApplicationIngressExcludeNamespaceSelectorKeyInput(index).fill(fields.key);
    await this.editApplicationIngressExcludeNamespaceSelectorValuesInput(index).fill(fields.values);
  }

  async clearExcludeNamespaceSelectorRow(index = 0): Promise<void> {
    await this.editApplicationIngressExcludeNamespaceSelectorKeyInput(index).fill('');
    await this.editApplicationIngressExcludeNamespaceSelectorValuesInput(index).fill('');
  }

  async addExcludeNamespaceSelectorRow(fields: { key: string; values: string }): Promise<void> {
    const keyInputs = this.excludeNamespaceSelectorKeyInputs();
    const previousCount = await keyInputs.count();
    await this.addExcludeNamespaceSelectorButton().click();
    await expect(keyInputs).toHaveCount(previousCount + 1);
    await this.fillExcludeNamespaceSelectorRow(previousCount, fields);
  }

  /**
   * Bring the modal's exclude-namespace-selector rows in line with `selectors`.
   * Empty list clears the remaining single row.
   *
   * "Add selector" stays disabled while any row is incomplete, so fill each
   * row before adding the next (cannot bulk-add empty rows first).
   */
  async setExcludeNamespaceSelectors(selectors: { key: string; values: string }[]): Promise<void> {
    const keyInputs = this.excludeNamespaceSelectorKeyInputs();
    let count = await keyInputs.count();
    const targetCount = Math.max(selectors.length, 1);

    /* eslint-disable no-await-in-loop -- add/remove/fill must be sequential; Add stays disabled until the current row is complete */
    while (count > targetCount) {
      await this.removeExcludeNamespaceSelectorButton(count - 1).click();
      await expect(keyInputs).toHaveCount(count - 1);
      count -= 1;
    }

    if (selectors.length === 0) {
      await this.clearExcludeNamespaceSelectorRow(0);
      return;
    }

    await this.fillExcludeNamespaceSelectorRow(0, selectors[0]);
    for (let i = 1; i < selectors.length; i += 1) {
      count = await keyInputs.count();
      if (count <= i) {
        await this.addExcludeNamespaceSelectorButton().click();
        await expect(keyInputs).toHaveCount(i + 1);
      }
      await this.fillExcludeNamespaceSelectorRow(i, selectors[i]);
    }
    /* eslint-enable no-await-in-loop */
  }

  async fillApplicationIngressFields(fields: {
    routeSelector: string;
    excludedNamespaces: string;
    excludeNamespaceSelectors: { key: string; values: string }[];
  }): Promise<void> {
    await this.editApplicationIngressRouteSelectorInput().fill(fields.routeSelector);
    await this.editApplicationIngressExcludedNamespacesInput().fill(fields.excludedNamespaces);
    await this.setExcludeNamespaceSelectors(fields.excludeNamespaceSelectors);
  }

  async saveApplicationIngressFields(fields: {
    routeSelector: string;
    excludedNamespaces: string;
    excludeNamespaceSelectors: { key: string; values: string }[];
  }): Promise<void> {
    await this.openEditApplicationIngressModal();
    await this.fillApplicationIngressFields(fields);
    await expect(this.networkingModalSaveButton()).toBeEnabled();
    await this.saveNetworkingModal();
  }

  excludeNamespaceSelectorsCardValue(key: string, valuesCsv: string): string {
    if (!key) {
      return '';
    }
    const values = valuesCsv
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
    if (values.length <= 1) {
      return `${key}=${values[0] ?? ''}`;
    }
    return `${key}=[${values.join(', ')}]`;
  }

  excludeNamespaceSelectorsCardValues(selectors: { key: string; values: string }[]): string {
    return selectors
      .filter((selector) => selector.key)
      .map((selector) => this.excludeNamespaceSelectorsCardValue(selector.key, selector.values))
      .join(', ');
  }

  async expectExcludeNamespaceSelectorsCard(
    selectors: { key: string; values: string }[],
  ): Promise<void> {
    await expect(this.applicationIngressExcludeNamespaceSelectorsCardInput()).toHaveValue(
      this.excludeNamespaceSelectorsCardValues(selectors),
      { timeout: 60000 },
    );
  }

  async expectApplicationIngressCardValues(fields: {
    routeSelector: string;
    excludedNamespaces: string;
    excludeNamespaceSelectors: { key: string; values: string }[];
  }): Promise<void> {
    await this.scrollToApplicationIngressSection();
    await expect(this.applicationIngressRouteSelectorCardInput()).toHaveValue(
      fields.routeSelector,
      {
        timeout: 60000,
      },
    );
    await expect(this.applicationIngressExcludedNamespacesCardInput()).toHaveValue(
      fields.excludedNamespaces,
    );
    await this.expectExcludeNamespaceSelectorsCard(fields.excludeNamespaceSelectors);
  }

  async saveNetworkingModal(): Promise<void> {
    const modal = this.openNetworkingModal();
    await this.networkingModalSaveButton().click();
    await expect(modal).toBeHidden({ timeout: 60000 });
  }

  async cancelNetworkingModal(): Promise<void> {
    const modal = this.openNetworkingModal();
    await this.networkingModalCancelButton().click();
    await expect(modal).toBeHidden({ timeout: 30000 });
  }

  async dismissNetworkingModalIfOpen(): Promise<void> {
    const openDialog = this.openNetworkingModal();
    if (!(await openDialog.isVisible().catch(() => false))) {
      return;
    }

    const cancel = this.networkingModalCancelButton();
    if (await cancel.isEnabled().catch(() => false)) {
      await this.cancelNetworkingModal();
      return;
    }

    // Save in-flight disables Cancel; prefer dialog Close, then Escape.
    const close = openDialog.getByRole('button', { name: 'Close' });
    if (await close.isEnabled().catch(() => false)) {
      await close.click();
    } else {
      await this.page.keyboard.press('Escape');
    }
    await expect(openDialog).toBeHidden({ timeout: 60000 });
  }

  async setApiPrivacy(makePrivate: boolean): Promise<void> {
    await this.openEditClusterIngressModal();
    const checkbox = this.makeApiPrivateCheckbox();
    if (makePrivate) {
      await checkbox.check();
    } else {
      await checkbox.uncheck();
    }
    await this.saveNetworkingModal();
  }

  async ensureApiPrivacy(makePrivate: boolean): Promise<void> {
    const expectedLabel = makePrivate ? 'Private' : 'Public';
    try {
      await expect(this.apiPrivacyLabel(expectedLabel)).toBeVisible({ timeout: 5000 });
      return;
    } catch {
      // Label not present yet or privacy does not match — restore below.
    }
    await this.setApiPrivacy(makePrivate);
    await expect(this.apiPrivacyLabel(expectedLabel)).toBeVisible({ timeout: 60000 });
  }
}

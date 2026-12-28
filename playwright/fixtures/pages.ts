import {
  BrowserContext,
  expect as baseExpect,
  Locator,
  Page,
  test as base,
} from '@playwright/test';

import { AutoscalersPage } from '../page-objects/autoscalers-page';
import { AwsInfrastructureAccessPage } from '../page-objects/aws-infrastructure-access-page';
import { ClusterDetailsPage } from '../page-objects/cluster-details-page';
import { ClusterIdentityProviderPage } from '../page-objects/cluster-identity-provider-page';
import { ClusterListPage } from '../page-objects/cluster-list-page';
import { ClusterRequestsPage } from '../page-objects/cluster-requests-page';
import { ClusterRolesAndAccessPage } from '../page-objects/cluster-roles-access-page';
import { ClusterSupportPage } from '../page-objects/cluster-support-page';
import { ClusterTypesPage } from '../page-objects/cluster-types-page';
import { CreateClusterPage } from '../page-objects/create-cluster-page';
import { CreateOSDWizardPage } from '../page-objects/create-osd-wizard-page';
import { CreateRosaWizardPage } from '../page-objects/create-rosa-wizard-page';
import { DownloadsPage } from '../page-objects/downloads-page';
import { MachinePoolsPage } from '../page-objects/machine-pools-page';
import { NetworkingPage } from '../page-objects/networking-page';
import { OCMRolesAndAccessPage } from '../page-objects/ocm-roles-access-page';
import { OsdProductPage } from '../page-objects/osd-product-page';
import { OverviewPage } from '../page-objects/overview-page';
import { RegisterClusterPage } from '../page-objects/register-cluster-page';
import { ReleasesPage } from '../page-objects/releases-page';
import { RosaGetStartedPage } from '../page-objects/rosa-getstarted-page';
import { RosaHandsOnPage } from '../page-objects/rosa-hands-on-page';
import { SubscriptionsPage } from '../page-objects/subscriptions-page';
import { TokensPage } from '../page-objects/tokens-page';
import { TransferOwnershipPage } from '../page-objects/transfer-ownership-page';
import { CustomCommands } from '../support/custom-commands';
import { STORAGE_STATE_PATH } from '../support/playwright-constants';

/**
 * Worker-scoped fixtures - shared across all tests in a worker (suite-level)
 * Perfect for serial test suites where:
 * - Page objects are reused across tests
 * - Authentication is done once
 * - Tests build on each other's state
 */
type WorkerFixtures = {
  authenticatedContext: BrowserContext;
  authenticatedPage: Page;
  clusterDetailsPage: ClusterDetailsPage;
  autoscalersPage: AutoscalersPage;
  machinePoolsPage: MachinePoolsPage;
  networkingPage: NetworkingPage;
  clusterListPage: ClusterListPage;
  clusterRequestsPage: ClusterRequestsPage;
  clusterTypesPage: ClusterTypesPage;
  createOSDWizardPage: CreateOSDWizardPage;
  createClusterPage: CreateClusterPage;
  createRosaWizardPage: CreateRosaWizardPage;
  downloadsPage: DownloadsPage;
  clusterRolesAndAccessPage: ClusterRolesAndAccessPage;
  clusterSupportPage: ClusterSupportPage;
  ocmRolesAndAccessPage: OCMRolesAndAccessPage;
  osdProductPage: OsdProductPage;
  overviewPage: OverviewPage;
  registerClusterPage: RegisterClusterPage;
  releasesPage: ReleasesPage;
  rosaGetStartedPage: RosaGetStartedPage;
  rosaHandsOnPage: RosaHandsOnPage;
  subscriptionsPage: SubscriptionsPage;
  tokensPage: TokensPage;
  customCommands: CustomCommands;
  clusterIdentityProviderPage: ClusterIdentityProviderPage;
  awsInfrastructureAccessPage: AwsInfrastructureAccessPage;
  transferOwnershipPage: TransferOwnershipPage;
};

/**
 * Test-scoped fixtures - created fresh for each test
 */
type TestFixtures = {
  navigateTo: (
    url: string,
    options?: { waitUntil?: 'load' | 'domcontentloaded' | 'networkidle' | 'commit' },
  ) => Promise<void>;
};

/**
 * Extended test with page object fixtures
 *
 * Usage for serial test suites:
 *   test.describe.serial('flow', () => {
 *     test('step 1', async ({ clusterListPage }) => { ... });
 *     test('step 2', async ({ registerClusterPage }) => { ... });
 *   });
 *
 * All page objects are worker-scoped (suite-level):
 * - Created once per worker
 * - Shared across all tests in the suite
 * - Perfect for serial tests that build on each other
 * - Efficient - no re-instantiation overhead
 *
 * Benefits:
 * - No manual page object initialization
 * - Suite-level reuse for serial tests
 * - Worker-scoped auth reused across tests (fast!)
 * - Type-safe dependency injection
 */
export const test = base.extend<TestFixtures, WorkerFixtures>({
  // Worker-scoped: Authenticated context - created once per worker, closed when worker ends
  authenticatedContext: [
    async ({ browser }, use) => {
      const context = await browser.newContext({
        storageState: STORAGE_STATE_PATH,
      });
      await use(context);
      await context.close();
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: Authenticated page - shared across all tests in worker for serial flows
  authenticatedPage: [
    async ({ authenticatedContext }, use) => {
      const page = await authenticatedContext.newPage();
      await use(page);
      await page.close();
    },
    { scope: 'worker' },
  ],

  // Override default page to use authenticated page for serial flows
  page: async ({ authenticatedPage }, use) => {
    await use(authenticatedPage);
  },

  // Test-scoped: navigateTo - Navigate to a URL with a clean state
  navigateTo: async ({ page }, use) => {
    const navigate = async (
      url: string,
      options?: { waitUntil?: 'load' | 'domcontentloaded' | 'networkidle' | 'commit' },
    ) => {
      await page.goto(url, {
        waitUntil: options?.waitUntil || 'load',
      });
    };

    await use(navigate);
  },

  // Worker-scoped: ClusterDetailsPage instance - created once, reused across all tests in suite
  clusterDetailsPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new ClusterDetailsPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: AutoscalersPage instance - created once, reused across all tests in suite
  autoscalersPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new AutoscalersPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: MachinePoolsPage instance - created once, reused across all tests in suite
  machinePoolsPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new MachinePoolsPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: NetworkingPage instance - created once, reused across all tests in suite
  networkingPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new NetworkingPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: ClusterListPage instance - created once, reused across all tests in suite
  clusterListPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new ClusterListPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: ClusterRequestsPage instance - created once, reused across all tests in suite
  clusterRequestsPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new ClusterRequestsPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: ClusterTypesPage instance - created once, reused across all tests in suite
  clusterTypesPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new ClusterTypesPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: CreateOSDWizardPage instance - created once, reused across all tests in suite
  createOSDWizardPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new CreateOSDWizardPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: CreateClusterPage instance - created once, reused across all tests in suite
  createClusterPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new CreateClusterPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: CreateRosaWizardPage instance - created once, reused across all tests in suite
  createRosaWizardPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new CreateRosaWizardPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: DownloadsPage instance - created once, reused across all tests in suite
  downloadsPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new DownloadsPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: ClusterRolesAndAccessPage instance - created once, reused across all tests in suite
  clusterRolesAndAccessPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new ClusterRolesAndAccessPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: ClusterSupportPage instance - created once, reused across all tests in suite
  clusterSupportPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new ClusterSupportPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: OCMRolesAndAccessPage instance - created once, reused across all tests in suite
  ocmRolesAndAccessPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new OCMRolesAndAccessPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: OsdProductPage instance - created once, reused across all tests in suite
  osdProductPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new OsdProductPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: OverviewPage instance - created once, reused across all tests in suite
  overviewPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new OverviewPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: RegisterClusterPage instance - created once, reused across all tests in suite
  registerClusterPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new RegisterClusterPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: ReleasesPage instance - created once, reused across all tests in suite
  releasesPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new ReleasesPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: RosaGetStartedPage instance - created once, reused across all tests in suite
  rosaGetStartedPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new RosaGetStartedPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: RosaHandsOnPage instance - created once, reused across all tests in suite
  rosaHandsOnPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new RosaHandsOnPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: SubscriptionsPage instance - created once, reused across all tests in suite
  subscriptionsPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new SubscriptionsPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: TokensPage instance - created once, reused across all tests in suite
  tokensPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new TokensPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],
  customCommands: [
    async ({ authenticatedPage }, use) => {
      const customCommands = new CustomCommands(authenticatedPage);
      await use(customCommands);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: ClusterIdentityProviderPage instance - created once, reused across all tests in suite
  clusterIdentityProviderPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new ClusterIdentityProviderPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: AwsInfrastructureAccessPage instance - created once, reused across all tests in suite
  awsInfrastructureAccessPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new AwsInfrastructureAccessPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: TransferOwnershipPage instance - created once, reused across all tests in suite
  transferOwnershipPage: [
    async ({ authenticatedPage }, use) => {
      const pageObject = new TransferOwnershipPage(authenticatedPage);
      await use(pageObject);
    },
    { scope: 'worker' },
  ],
});

export const expect = baseExpect.extend({
  async toBePressed(locator: Locator) {
    const assertionName = 'toBePressed';
    let pass: boolean;
    try {
      await baseExpect(locator).toHaveAttribute('aria-pressed', 'true');
      pass = true;
    } catch {
      pass = false;
    }
    const actual = await locator.getAttribute('aria-pressed');
    const message = pass
      ? () => `expected locator not to be pressed (aria-pressed="true"), got ${actual}`
      : () => `expected locator to be pressed (aria-pressed="true"), got ${actual}`;
    return { pass, message, name: assertionName };
  },
});

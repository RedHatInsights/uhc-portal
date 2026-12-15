import { expect, test } from '../../fixtures/pages';
import { NetworkingPage } from '../../page-objects/networking-page';
import { resolveClusterName } from '../../support/auth-config';
import { CLUSTER_LIST_ROUTE } from '../../support/playwright-constants';

const clusterProfiles = require('../../fixtures/rosa-hosted/rosa-cluster-hosted-public-advanced-creation.spec.json');
const componentRoutesFixture = require('../../fixtures/rosa-hosted/rosa-cluster-hosted-hcp-component-routes.spec.json');

const day1Profile = clusterProfiles['rosa-hosted-public-advanced']['day1-profile'];
const validation = componentRoutesFixture.Validation;
const componentRoutes = componentRoutesFixture.ComponentRoutes;
const apiErrorReason = componentRoutesFixture.ApiError.Reason;
const consoleUrlPendingAlertTitle = componentRoutesFixture.ConsoleUrlPendingAlert.Title;

const emptyComponentRoutes = {
  consoleHostname: '',
  consoleTlsSecretRef: '',
  downloadsHostname: '',
  downloadsTlsSecretRef: '',
};

/**
 * Per-run hostname so a leftover Cluster console URL from a prior suite cannot already match
 * (afterAll restores component routes only, not console.url).
 */
const pendingAlertConsoleHostname = `${componentRoutes.PendingAlertConsole.HostnamePrefix}-${Date.now()}.example.com`;

const pendingAlertConsoleOnlyRoutes = {
  consoleHostname: pendingAlertConsoleHostname,
  consoleTlsSecretRef: componentRoutes.PendingAlertConsole.TlsSecretRef,
  downloadsHostname: '',
  downloadsTlsSecretRef: '',
};

const savedDownloadsOnlyFields = {
  downloadsHostname: componentRoutes.Downloads.Hostname,
  downloadsTlsSecretRef: componentRoutes.Downloads.TlsSecretRef,
};

const consolePlusDownloadsRoutes = {
  consoleHostname: pendingAlertConsoleHostname,
  consoleTlsSecretRef: componentRoutes.PendingAlertConsole.TlsSecretRef,
  downloadsHostname: componentRoutes.Downloads.Hostname,
  downloadsTlsSecretRef: componentRoutes.Downloads.TlsSecretRef,
};

const savedComponentRoutes = {
  consoleHostname: componentRoutes.Console.Hostname,
  consoleTlsSecretRef: componentRoutes.Console.TlsSecretRef,
  downloadsHostname: componentRoutes.Downloads.Hostname,
  downloadsTlsSecretRef: componentRoutes.Downloads.TlsSecretRef,
};

const updatedComponentRoutes = {
  consoleHostname: componentRoutes.UpdatedConsole.Hostname,
  consoleTlsSecretRef: componentRoutes.UpdatedConsole.TlsSecretRef,
  downloadsHostname: componentRoutes.UpdatedDownloads.Hostname,
  downloadsTlsSecretRef: componentRoutes.UpdatedDownloads.TlsSecretRef,
};

type HcpComponentRouteFields = {
  consoleHostname: string;
  consoleTlsSecretRef: string;
  downloadsHostname: string;
  downloadsTlsSecretRef: string;
};

const readHcpComponentRouteCardValues = async (
  networkingPage: NetworkingPage,
): Promise<HcpComponentRouteFields> => ({
  consoleHostname: await networkingPage.applicationIngressConsoleHostnameCardInput().inputValue(),
  consoleTlsSecretRef: await networkingPage
    .applicationIngressConsoleTlsSecretCardInput()
    .inputValue(),
  downloadsHostname: await networkingPage
    .applicationIngressDownloadsHostnameCardInput()
    .inputValue(),
  downloadsTlsSecretRef: await networkingPage
    .applicationIngressDownloadsTlsSecretCardInput()
    .inputValue(),
});

const haveHcpComponentRouteFieldsChanged = (
  current: HcpComponentRouteFields,
  original: HcpComponentRouteFields,
): boolean =>
  current.consoleHostname !== original.consoleHostname ||
  current.consoleTlsSecretRef !== original.consoleTlsSecretRef ||
  current.downloadsHostname !== original.downloadsHostname ||
  current.downloadsTlsSecretRef !== original.downloadsTlsSecretRef;

/**
 * Day-2 HCP Console/Downloads custom component routes on the Application ingress form.
 * Uses the same Day-1 public advanced cluster as rosa-cluster-hosted-networking-tab.spec.ts.
 *
 * Successful save/clear tests call the real ingress API. OCM accepts hostname/TLS secret
 * name pairs without requiring the secret to already exist on the cluster. Before mutating
 * saves we clear both pairs so fixture values are always a Formik dirty change (Save is
 * gated on dirty). afterAll restores the component-route values captured after a successful
 * ingresses load (no-op if unchanged or if capture never ran). After the first Console
 * hostname save (per-run pending-alert hostname) we assert the Cluster console URL lag
 * alert is shown; we do not wait for it to clear or intercept console.url responses.
 */
test.describe.serial(
  'ROSA HCP Day2 - Application ingress component routes',
  {
    tag: [
      '@day2',
      '@rosa-hosted',
      '@rosa',
      '@hcp',
      '@networking',
      '@component-routes',
      '@advanced',
      '@public',
    ],
  },
  () => {
    const clusterName = resolveClusterName(day1Profile.ClusterName);
    // Captured only after ingresses load successfully; afterAll restores when values differ.
    let originalComponentRoutes: HcpComponentRouteFields | null = null;

    test.beforeAll(async ({ navigateTo, clusterListPage }) => {
      await navigateTo(CLUSTER_LIST_ROUTE);
      await clusterListPage.waitForDataReady();
      await clusterListPage.isClusterListScreen();
    });

    test('navigates to cluster Networking tab', async ({
      clusterListPage,
      clusterDetailsPage,
      networkingPage,
    }) => {
      await clusterListPage.filterTxtField().fill(clusterName);
      await clusterListPage.waitForDataReady();
      await clusterListPage.openClusterDefinition(clusterName, 'startsWith');
      await clusterDetailsPage.waitForClusterDetailsLoad();
      await clusterDetailsPage.isClusterDetailsPage(clusterName);
      await networkingPage.navigateToNetworkingTabWithIngressesLoaded();
      originalComponentRoutes = await readHcpComponentRouteCardValues(networkingPage);
    });

    test('shows existing Console and Downloads values on the Application ingress card', async ({
      networkingPage,
    }) => {
      expect(originalComponentRoutes).not.toBeNull();
      await networkingPage.expectHcpComponentRouteCardValues(originalComponentRoutes!);
      await expect(networkingPage.editApplicationIngressButton()).toBeVisible();
    });

    test('pre-populates existing Console and Downloads values when opening the edit modal', async ({
      networkingPage,
    }) => {
      expect(originalComponentRoutes).not.toBeNull();
      await networkingPage.openEditApplicationIngressModal();
      await networkingPage.expectHcpComponentRouteModalValues(originalComponentRoutes!);
      await expect(networkingPage.networkingModalSaveButton()).toBeDisabled();
      await networkingPage.cancelNetworkingModal();
    });

    test('validates Console hostname and TLS secret fields', async ({ networkingPage }) => {
      const label64Hostname = `${'a'.repeat(64)}.example.com`;
      const hostname253 = `${'a'.repeat(63)}.${'a'.repeat(63)}.${'a'.repeat(63)}.${'a'.repeat(61)}`;
      const hostname254 = `${'a'.repeat(63)}.${'a'.repeat(63)}.${'a'.repeat(63)}.${'a'.repeat(62)}`;

      await networkingPage.openEditApplicationIngressModal();
      // Clear any pre-existing Console pair so incomplete-pair cases are deterministic.
      await networkingPage.fillHcpComponentRouteFields({
        consoleHostname: '',
        consoleTlsSecretRef: '',
      });

      await networkingPage
        .editApplicationIngressConsoleHostnameInput()
        .fill(validation.ValidHostname);
      await networkingPage.blurConsoleComponentRoutePairFields();
      await networkingPage.expectTextInEditApplicationIngressModal(validation.PairError, true, 2);

      await networkingPage.editApplicationIngressConsoleHostnameInput().clear();
      await networkingPage
        .editApplicationIngressConsoleTlsSecretInput()
        .fill(validation.ValidSecret);
      await networkingPage.blurConsoleComponentRoutePairFields();
      await networkingPage.expectTextInEditApplicationIngressModal(validation.PairError, true, 2);

      await networkingPage
        .editApplicationIngressConsoleHostnameInput()
        .fill(validation.InvalidHostnameFormat.Value);
      await networkingPage.blurConsoleHostnameField();
      await networkingPage.expectTextInEditApplicationIngressModal(
        validation.InvalidHostnameFormat.Error,
      );

      await networkingPage
        .editApplicationIngressConsoleHostnameInput()
        .fill(validation.SingleLabelHostname.Value);
      await networkingPage.blurConsoleHostnameField();
      await networkingPage.expectTextInEditApplicationIngressModal(
        validation.SingleLabelHostname.Error,
      );

      await networkingPage.editApplicationIngressConsoleHostnameInput().fill(label64Hostname);
      await networkingPage.blurConsoleHostnameField();
      await networkingPage.expectTextInEditApplicationIngressModal(validation.LabelLengthError);

      await networkingPage.editApplicationIngressConsoleHostnameInput().fill(hostname254);
      await networkingPage.blurConsoleHostnameField();
      await networkingPage.expectTextInEditApplicationIngressModal(validation.HostnameLengthError);

      await networkingPage.editApplicationIngressConsoleHostnameInput().fill(hostname253);
      await networkingPage.blurConsoleHostnameField();
      await networkingPage.expectTextInEditApplicationIngressModal(
        validation.HostnameLengthError,
        false,
      );

      await networkingPage
        .editApplicationIngressConsoleHostnameInput()
        .fill(validation.DigitLeadingHostname);
      await networkingPage.blurConsoleHostnameField();
      await networkingPage.expectTextInEditApplicationIngressModal(
        validation.InvalidHostnameFormat.Error,
        false,
      );
      await networkingPage.expectTextInEditApplicationIngressModal(
        validation.SingleLabelHostname.Error,
        false,
      );
      await networkingPage.expectTextInEditApplicationIngressModal(
        validation.LabelLengthError,
        false,
      );
      await networkingPage.expectTextInEditApplicationIngressModal(
        validation.HostnameLengthError,
        false,
      );
      await networkingPage.expectTextInEditApplicationIngressModal(validation.PairError, false);

      await networkingPage
        .editApplicationIngressConsoleTlsSecretInput()
        .fill(validation.InvalidSecret.Value);
      await networkingPage
        .editApplicationIngressConsoleHostnameInput()
        .fill(validation.ValidHostname);
      await networkingPage.blurConsoleTlsSecretField();
      await networkingPage.expectTextInEditApplicationIngressModal(validation.InvalidSecret.Error);

      await networkingPage
        .editApplicationIngressConsoleTlsSecretInput()
        .fill(validation.DottedSecret);
      await networkingPage.blurConsoleTlsSecretField();
      await networkingPage.expectTextInEditApplicationIngressModal(
        validation.InvalidSecret.Error,
        false,
      );
      await networkingPage.expectTextInEditApplicationIngressModal(validation.PairError, false);

      await networkingPage.editApplicationIngressConsoleTlsSecretInput().clear();
      await networkingPage.editApplicationIngressConsoleHostnameInput().clear();
      await networkingPage.blurConsoleHostnameField();
      await networkingPage.expectTextInEditApplicationIngressModal(validation.PairError, false);

      await networkingPage.cancelNetworkingModal();
    });

    test('validates Downloads hostname and TLS secret fields', async ({ networkingPage }) => {
      const label64Hostname = `${'a'.repeat(64)}.example.com`;
      const hostname254 = `${'a'.repeat(63)}.${'a'.repeat(63)}.${'a'.repeat(63)}.${'a'.repeat(62)}`;

      await networkingPage.openEditApplicationIngressModal();
      // Clear any pre-existing Downloads pair so incomplete-pair cases are deterministic.
      await networkingPage.fillHcpComponentRouteFields({
        downloadsHostname: '',
        downloadsTlsSecretRef: '',
      });

      await networkingPage
        .editApplicationIngressDownloadsHostnameInput()
        .fill(validation.ValidHostname);
      await networkingPage.blurDownloadsComponentRoutePairFields();
      await networkingPage.expectTextInEditApplicationIngressModal(validation.PairError, true, 2);

      await networkingPage.editApplicationIngressDownloadsHostnameInput().clear();
      await networkingPage
        .editApplicationIngressDownloadsTlsSecretInput()
        .fill(validation.ValidSecret);
      await networkingPage.blurDownloadsComponentRoutePairFields();
      await networkingPage.expectTextInEditApplicationIngressModal(validation.PairError, true, 2);

      await networkingPage
        .editApplicationIngressDownloadsHostnameInput()
        .fill(validation.InvalidHostnameFormat.Value);
      await networkingPage.blurDownloadsHostnameField();
      await networkingPage.expectTextInEditApplicationIngressModal(
        validation.InvalidHostnameFormat.Error,
      );

      await networkingPage.editApplicationIngressDownloadsHostnameInput().fill(label64Hostname);
      await networkingPage.blurDownloadsHostnameField();
      await networkingPage.expectTextInEditApplicationIngressModal(validation.LabelLengthError);

      await networkingPage.editApplicationIngressDownloadsHostnameInput().fill(hostname254);
      await networkingPage.blurDownloadsHostnameField();
      await networkingPage.expectTextInEditApplicationIngressModal(validation.HostnameLengthError);

      await networkingPage
        .editApplicationIngressDownloadsTlsSecretInput()
        .fill(validation.InvalidSecret.Value);
      await networkingPage
        .editApplicationIngressDownloadsHostnameInput()
        .fill(validation.ValidHostname);
      await networkingPage.blurDownloadsTlsSecretField();
      await networkingPage.expectTextInEditApplicationIngressModal(validation.InvalidSecret.Error);

      await networkingPage.editApplicationIngressDownloadsTlsSecretInput().clear();
      await networkingPage.editApplicationIngressDownloadsHostnameInput().clear();
      await networkingPage.blurDownloadsHostnameField();
      await networkingPage.expectTextInEditApplicationIngressModal(validation.PairError, false);

      await networkingPage.cancelNetworkingModal();
    });

    test('disables Save when a Console or Downloads pair is incomplete', async ({
      networkingPage,
    }) => {
      await networkingPage.openEditApplicationIngressModal();

      await networkingPage.fillHcpComponentRouteFields({
        consoleHostname: validation.ValidHostname,
        consoleTlsSecretRef: '',
      });
      await expect(networkingPage.networkingModalSaveButton()).toBeDisabled();

      await networkingPage.fillHcpComponentRouteFields({
        consoleHostname: '',
        consoleTlsSecretRef: '',
        downloadsHostname: validation.ValidHostname,
        downloadsTlsSecretRef: '',
      });
      await expect(networkingPage.networkingModalSaveButton()).toBeDisabled();

      await networkingPage.fillHcpComponentRouteFields({
        consoleHostname: validation.WhitespaceOnly.Value,
        consoleTlsSecretRef: validation.ValidSecret,
        downloadsHostname: '',
        downloadsTlsSecretRef: '',
      });
      await expect(networkingPage.networkingModalSaveButton()).toBeDisabled();

      await networkingPage.fillHcpComponentRouteFields({
        consoleHostname: validation.ValidHostname,
        consoleTlsSecretRef: validation.WhitespaceOnly.Value,
      });
      await expect(networkingPage.networkingModalSaveButton()).toBeDisabled();

      await networkingPage.fillHcpComponentRouteFields({
        consoleHostname: '',
        consoleTlsSecretRef: '',
        downloadsHostname: validation.WhitespaceOnly.Value,
        downloadsTlsSecretRef: validation.ValidSecret,
      });
      await expect(networkingPage.networkingModalSaveButton()).toBeDisabled();

      await networkingPage.fillHcpComponentRouteFields({
        downloadsHostname: validation.ValidHostname,
        downloadsTlsSecretRef: validation.WhitespaceOnly.Value,
      });
      await expect(networkingPage.networkingModalSaveButton()).toBeDisabled();

      await networkingPage.cancelNetworkingModal();
    });

    test('clears Console and Downloads pairs to an empty baseline before mutating saves', async ({
      networkingPage,
    }) => {
      // Fixture hostnames must differ from current card values or Formik stays !dirty and Save stays disabled.
      await networkingPage.expectDefaultApplicationRouterLoaded();
      const currentComponentRoutes = await readHcpComponentRouteCardValues(networkingPage);
      if (haveHcpComponentRouteFieldsChanged(currentComponentRoutes, emptyComponentRoutes)) {
        await networkingPage.saveHcpComponentRouteFields(emptyComponentRoutes);
      }
      await networkingPage.expectHcpComponentRouteCardValues(emptyComponentRoutes);
    });

    test('displays API errors from failed component route submission in the modal', async ({
      page,
      networkingPage,
    }) => {
      const ingressPatchRoute = '**/api/clusters_mgmt/v1/clusters/*/ingresses/**';
      await page.route(ingressPatchRoute, async (route) => {
        if (route.request().method() === 'PATCH') {
          await route.fulfill({
            status: 400,
            contentType: 'application/json',
            body: JSON.stringify({
              kind: 'Error',
              id: '400',
              href: '/api/clusters_mgmt/v1/clusters/cluster-id/ingresses/ingress-id',
              code: 'CLUSTERS-MGMT-400',
              reason: apiErrorReason,
            }),
          });
          return;
        }
        await route.continue();
      });

      try {
        await networkingPage.openEditApplicationIngressModal();
        await networkingPage.fillHcpComponentRouteFields(savedComponentRoutes);
        await expect(networkingPage.networkingModalSaveButton()).toBeEnabled();
        await networkingPage.networkingModalSaveButton().click();

        await expect(networkingPage.editApplicationIngressErrorAlert()).toBeVisible({
          timeout: 30000,
        });
        await networkingPage.isTextContainsInPage(apiErrorReason);
        await expect(networkingPage.editApplicationIngressModal()).toBeVisible();
      } finally {
        await page.unroute(ingressPatchRoute);
        await networkingPage.dismissNetworkingModalIfOpen();
      }
    });

    test('saves a valid Console hostname and TLS secret pair only', async ({ networkingPage }) => {
      await networkingPage.saveHcpComponentRouteFields(pendingAlertConsoleOnlyRoutes);
      await networkingPage.expectHcpComponentRouteCardValues(pendingAlertConsoleOnlyRoutes);
    });

    test('shows Cluster console URL pending alert after Console hostname is updated', async ({
      networkingPage,
    }) => {
      await networkingPage.expectConsoleUrlPendingAlertVisible(consoleUrlPendingAlertTitle);
    });

    test('saves a valid Downloads hostname and TLS secret pair after Console is set', async ({
      networkingPage,
    }) => {
      // Console pair remains from the prior save; only Downloads is mutated here.
      await networkingPage.saveHcpComponentRouteFields(savedDownloadsOnlyFields);
      await networkingPage.expectHcpComponentRouteCardValues(consolePlusDownloadsRoutes);
    });

    test('shows persisted Console and Downloads values when reopening the form', async ({
      networkingPage,
    }) => {
      await networkingPage.openEditApplicationIngressModal();
      await networkingPage.expectHcpComponentRouteModalValues(consolePlusDownloadsRoutes);
      await networkingPage.cancelNetworkingModal();
    });

    test('replaces previous Console and Downloads values when updating hostname and TLS secrets', async ({
      networkingPage,
    }) => {
      await networkingPage.openEditApplicationIngressModal();
      await networkingPage.expectHcpComponentRouteModalValues(consolePlusDownloadsRoutes);
      await networkingPage.fillHcpComponentRouteFields(updatedComponentRoutes);
      await expect(networkingPage.networkingModalSaveButton()).toBeEnabled();
      await networkingPage.saveNetworkingModal();

      await networkingPage.expectHcpComponentRouteCardValues(updatedComponentRoutes);

      await networkingPage.openEditApplicationIngressModal();
      await networkingPage.expectHcpComponentRouteModalValues(updatedComponentRoutes);
      await networkingPage.cancelNetworkingModal();
    });

    test('resets Console and Downloads definitions to empty defaults when cleared', async ({
      networkingPage,
    }) => {
      await networkingPage.saveHcpComponentRouteFields(emptyComponentRoutes);
      await networkingPage.expectHcpComponentRouteCardValues(emptyComponentRoutes);

      await networkingPage.openEditApplicationIngressModal();
      await networkingPage.expectHcpComponentRouteModalValues(emptyComponentRoutes);
      await networkingPage.cancelNetworkingModal();
    });

    test.afterAll(async ({ networkingPage }) => {
      if (!originalComponentRoutes) {
        return;
      }

      try {
        await networkingPage.dismissNetworkingModalIfOpen();
        await networkingPage.navigateToNetworkingTab();
        // Require a loaded default router so we do not treat ingress-error empty cards as current state.
        await networkingPage.expectDefaultApplicationRouterLoaded();

        const currentComponentRoutes = await readHcpComponentRouteCardValues(networkingPage);
        if (haveHcpComponentRouteFieldsChanged(currentComponentRoutes, originalComponentRoutes)) {
          await networkingPage.saveHcpComponentRouteFields(originalComponentRoutes);
        }
      } catch (error) {
        console.error(
          'afterAll: failed to restore original HCP component routes on Networking tab',
          error,
        );
        throw error;
      }
    });
  },
);

import { HCP_AUTOSCALER } from '../../../src/queries/featureGates/featureConstants';
import { expect, test } from '../../fixtures/pages';
import { resolveClusterName } from '../../support/auth-config';
import { CLUSTER_LIST_ROUTE } from '../../support/playwright-constants';

const clusterProfiles = require('../../fixtures/rosa-hosted/rosa-cluster-hosted-public-advanced-creation.spec.json');
const autoscalerFixture = require('../../fixtures/rosa-hosted/rosa-cluster-hosted-autoscalers-tab.spec.json');

const day1Profile = clusterProfiles['rosa-hosted-public-advanced']['day1-profile'];

const {
  generalFieldLabels,
  scaleDownDetailLabels,
  scaleDownConfigurationLabel,
  mockedAutoscalerResponse,
  expectedFieldValues,
}: {
  generalFieldLabels: string[];
  scaleDownDetailLabels: string[];
  scaleDownConfigurationLabel: string;
  mockedAutoscalerResponse: Record<string, unknown>;
  expectedFieldValues: Record<string, string>;
} = autoscalerFixture;

test.describe.serial(
  'ROSA HCP Day2 - Autoscalers tab',
  {
    tag: ['@day2', '@rosa-hosted', '@rosa', '@hcp', '@autoscaler', '@advanced', '@public'],
  },
  () => {
    const clusterName = resolveClusterName(day1Profile.ClusterName);

    test.beforeAll(async ({ navigateTo, clusterListPage }, testInfo) => {
      const gatePromise = clusterListPage.isFeatureGateEnabled(HCP_AUTOSCALER);
      await navigateTo(CLUSTER_LIST_ROUTE);
      await clusterListPage.waitForDataReady();
      await clusterListPage.isClusterListScreen();
      if (!(await gatePromise)) {
        testInfo.skip(true, 'ocmui-hcp-autoscaler is disabled in this environment');
      }
    });

    test.afterAll(async ({ autoscalersPage }) => {
      await autoscalersPage.clearClusterAutoscalerMock().catch((error) => {
        console.error('afterAll: failed to clear cluster autoscaler mock', error);
      });
    });

    test('Navigate to cluster and verify Overview hides Cluster autoscaling', async ({
      clusterListPage,
      clusterDetailsPage,
    }) => {
      await clusterListPage.filterTxtField().fill(clusterName);
      await clusterListPage.waitForDataReady();
      await clusterListPage.openClusterDefinition(clusterName, 'startsWith');
      await clusterDetailsPage.waitForClusterDetailsLoad();
      await clusterDetailsPage.isClusterDetailsPage(clusterName);

      await clusterDetailsPage.navigateToOverviewTab();
      await clusterDetailsPage.expectOverviewClusterAutoscalingHidden();
    });

    test('Open Autoscalers tab and verify Cluster autoscaler card', async ({ autoscalersPage }) => {
      await autoscalersPage.expectAutoscalersTabVisible();
      await autoscalersPage.navigateToAutoscalersTab();
      await autoscalersPage.isAutoscalersPage();
    });

    test('Verify general autoscaler field labels and values', async ({ autoscalersPage }) => {
      await autoscalersPage.expectFieldLabelsVisible(generalFieldLabels);
      await autoscalersPage.expectFieldValuesPresent(generalFieldLabels);
    });

    test('Verify scale down configuration layout', async ({ autoscalersPage }) => {
      await expect(autoscalersPage.fieldTerm(scaleDownConfigurationLabel)).toBeVisible();

      const scaleDownValue = (
        await autoscalersPage.scaleDownConfigurationValue().textContent()
      )?.trim();

      if (scaleDownValue === 'Enabled') {
        await autoscalersPage.expectScaleDownEnabledLayout(scaleDownDetailLabels);
      } else if (scaleDownValue === 'Disabled') {
        await autoscalersPage.expectScaleDownDisabledLayout(scaleDownDetailLabels);
      } else {
        throw new Error(
          `Unexpected Scale down configuration value: "${scaleDownValue}". Expected Enabled or Disabled.`,
        );
      }
    });

    test('Verify field values match a mocked autoscaler API response', async ({
      autoscalersPage,
    }) => {
      await autoscalersPage.loadAutoscalersWithMock(mockedAutoscalerResponse);
      await autoscalersPage.expectFieldValues(expectedFieldValues);
    });
  },
);

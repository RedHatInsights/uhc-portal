# Playwright E2E Tests

## Installation

### Prerequisites

Ensure you have Node.js and npm installed on your system (see package.json for the compatible versions).

### Install Dependencies

From the project root directory, install all dependencies including Playwright:

```bash
# Install all project dependencies (including Playwright)
npm install

# Install Playwright browsers
npm exec -- playwright install

# Optional: Install only Chromium browser for faster setup
npm exec -- playwright install chromium
```

### Verify Installation

You can verify that Playwright is properly installed by running:

```bash
# Check Playwright version
npm exec -- playwright --version

# List available tests (without running them)
npm run playwright-headless -- --list
```

## Setup

### Environment Variables

The tests support multiple authentication methods and cloud provider configurations. All environment variables should be configured in the `playwright.env.json` file.

#### Authentication Methods

The tests support:

- **Username/Password Authentication**: Standard Red Hat SSO login

1. **Username/Password Authentication (Primary)**:
   - `TEST_WITHQUOTA_USER` - Username for test authentication
   - `TEST_WITHQUOTA_PASSWORD` - Password for test authentication

#### Configuration Files

The test configuration uses `playwright.env.json` for environment-specific settings. All authentication credentials, cloud provider settings, infrastructure configurations, and test environment options are mapped in this file.

`qe-helper-scripts/create-aws-infrastructure.sh` creates the AWS resources those tests use and writes the resulting ids into `playwright.env.json` at the repo root. Run `./qe-helper-scripts/create-aws-infrastructure.sh --help` to see how to use it.

`qe-helper-scripts/create-gcp-infrastructure.sh` creates the GCP VPC and KMS resources OSD GCP tests use. With `--with-firewall` and `--fw-prefix PREFIX`, it calls `qe-helper-scripts/create-wif-and-firewall-rules.sh` to create per-run BYO firewall rule sets (`PREFIX-public`, `PREFIX-psc`, `PREFIX-shared`), ensure WIF configs exist, and update `playwright.env.json` at the repo root. WIF display names come from `QE_GCP_WIF_CONFIG*` when set; otherwise the helper assigns stable `playwright-<project>[-private|-shared]` names and creates missing configs in OCM. WIF configs are reused across runs and are not deleted on cleanup. Shared VPC **host** networks are not provisioned—only firewalls against the existing host project and VPC from `QE_INFRA_GCP.SHARED_VPC_INFRA`.

**Local:** Install `gcloud` and `ocm`. Authenticate with `rosa login` (token or client credentials) or `ocm login`—both use the shared OCM config (`~/.config/ocm/ocm.json`). Run the GCP service account via `QE_GCP_OSDCCSADMIN_JSON` through `gcloud auth activate-service-account`, then invoke the script (see `--help`).

**CI (`.github/workflows/e2e-smoke-playwright.yml`):** GCP setup runs when `RUN_GCP_INFRA` is true (smoke/OSD grep tags include `@smoke` or `@osd`), after AWS and ROSA setup. The workflow installs the OCM CLI, runs `rosa login` with `QE_ORGADMIN_CLIENT_ID` / `QE_ORGADMIN_CLIENT_SECRET`, then probes `ocm gcp list wif-configs` and reuses that session when valid; otherwise it runs `ocm login` with the same credentials. Infra uses a per-job VPC/firewall prefix (`ocmui-<run_id>-<attempt>`). Job cleanup always passes `--with-firewall` and the same prefix to delete public, PSC, and shared BYO firewalls before VPC teardown.

Run `./qe-helper-scripts/create-gcp-infrastructure.sh --help` and `./qe-helper-scripts/create-wif-and-firewall-rules.sh --help` for CLI options.

#### Example `playwright.env.json` Structure

```json
{
  // Base definition required for running any playwright tests
  "TEST_WITHQUOTA_USER": "your-username@example.com",
  "TEST_WITHQUOTA_PASSWORD": "your-password",
  "BROWSER": "chromium",
  "BASE_URL": "ex: https://console.dev.redhat.com/openshift/",
  // AWS credentials required for ROSA Classic/Hosted and OSD AWS cluster creation & wizard validation tests
  "QE_AWS_ACCESS_KEY_ID": "AWS access key",
  "QE_AWS_ACCESS_KEY_SECRET": "AWS secret key",
  "QE_AWS_REGION": "default region value ex: us-west-2",
  "QE_AWS_ID": "AWS account ID",
  "QE_AWS_BILLING_ID": "AWS billing account ID",
  "QE_AWS_SECONDARY_BILLING_ID": "Secondary AWS billing account ID (used for billing account update tests)",
  "QE_AWS_KMS_KEY" : "AWS KMS key ARN",
  "QE_ACCOUNT_ROLE_PREFIX": "cypress-account-roles",
  "QE_OCM_ROLE_PREFIX": "cypress-ocm-role",
  "QE_USER_ROLE_PREFIX": "cypress-user-role",
  "QE_OIDC_CONFIG_ID" : "Oidc config id for ROSA hosted clusters",
  "QE_LOG_FORWARDING_S3_BUCKET_NAME": "AWS S3 bucket name for log forwarding",
  "QE_LOG_FORWARDING_S3_BUCKET_PREFIX": "AWS s3 bucket prefix or folder name for log forwarding",
  "QE_LOG_FORWARDING_CLOUDWATCH_ROLE_ARN": "AWS cloud watch account arn role for log forwarding",
  "QE_SPOT_INTERRUPTION_QUEUE_URL": "SQS queue URL for ROSA HCP Enhanced Spot interruption handling",
  // exclusively for OSD AWS tests
  "QE_AWS_IAM_USER": "AWS IAM username for OSD infrastructure access tests",
  "QE_AWS_INFRA_ACCESS_IAM_ARN": "(optional) full IAM user ARN for OSD— defaults to arn:aws:iam::<QE_AWS_ID>:user/<QE_AWS_IAM_USER>",
  // Optional definitions for special day2 test runs
  "QE_ORGADMIN_USER": "org admin username",
  "QE_ORGADMIN_PASSWORD": "org admin password",
  "QE_ORGADMIN_OFFLINE_TOKEN": "OCM offline token",
  "QE_ORGADMIN_CLIENT_ID": "service account client id (ROSA / OCM CLI login in CI and for GCP WIF automation)",
  "QE_ORGADMIN_CLIENT_SECRET": "service account client secret (pair with QE_ORGADMIN_CLIENT_ID)",
  "ROSACLI_LOGS": "cli-logs.txt",
  "QE_USE_OFFLINE_TOKEN": false,
  "QE_ENV_AUT": "staging",
  "GOV_CLOUD": "false",
  // GCP credentials required for OSD GCP cluster creation & wizard validation tests
  "QE_GCP_KEY_RING_LOCATION": "Google cloud key ring location",
  "QE_GCP_KEY_RING": "Google cloud key ring",
  "QE_GCP_KEY_NAME": "Google cloud key ring name",
  "QE_GCP_KMS_SERVICE_ACCOUNT": "Google cloud KMS service account",
  "QE_GCP_OSDCCSADMIN_JSON": {<service account json value>},
  "QE_GCP_WIF_CONFIG": "Google cloud public WIF config display name",
  "QE_GCP_WIF_CONFIG_PRIVATE": "Google cloud private / PSC WIF config display name",
  "QE_GCP_WIF_CONFIG_SHARED_VPC": "Google cloud Shared VPC WIF config display name",
  "QE_INFRA_GCP": {
    "REGION": "Google cloud region for the service project VPC",
    "VPC_NAME": "Google cloud VPC name",
    "CONTROLPLANE_SUBNET": "Google cloud control plane subnet",
    "COMPUTE_SUBNET": "Google cloud compute subnet",
    "FIREWALL_RULES_NAME": "BYO firewall rule set for public VPC (e.g. <prefix>-public from create-gcp-infrastructure.sh --with-firewall --fw-prefix <prefix>)",
    // GCP Private service connect details.
    "PSC_INFRA": {
      "VPC_NAME": "Google cloud Private service connect VPC",
      "CONTROLPLANE_SUBNET": "Google cloud control plane subnet",
      "COMPUTE_SUBNET": "Google cloud compute subnet",
      "PRIVATE_SERVICE_CONNECT_SUBNET": "Google cloud psc subnet",
      "FIREWALL_RULES_NAME": "BYO firewall rule set for PSC / private VPC (e.g. <prefix>-psc)"
    },
    //GCP Shared VPC details (host VPC is pre-existing; not created by the helper scripts).
    "SHARED_VPC_INFRA": {
      "HOST_PROJECT_ID": "host project id",
      "SERVICE_PROJECT_ID": "service project id",
      "VPC_NAME": "shared VPC name from host project",
      "REGION": "shared VPC configured region",
      "CONTROLPLANE_SUBNET": "control plane subnet from shared vpc",
      "COMPUTE_SUBNET": "compute subnet from shared vpc",
      "PRIVATE_SERVICE_CONNECT_SUBNET": "psc subnet from shared vpc",
      "FIREWALL_RULES_NAME": "BYO firewall rule set on the shared VPC (e.g. <prefix>-shared; targets SHARED_VPC_INFRA host project/VPC)"
    }
  },
  // AWS VPC definition required for ROSA hosted, rosa classic clusters with custom VPCs
  "QE_INFRA_REGIONS": {
    "us-west-2": [
      {
        "VPC-ID": "vpc-id",
        "VPC_NAME": "vpc name",
        "CAPACITY_RESERVATION": {
          "AvailabilityZone": "AZ region CR configured",
          "InstanceType": "instance type the reservation was created for",
          "ID": "cr-id"
        },
        "SECURITY_GROUPS": [
          "security group id 1",
          "security group id 2"
        ],
        "SECURITY_GROUPS_NAME": [
          "security group name 1",
          "security group name 2"
        ],
        "SUBNETS": {
          "ZONES": {
            "<region az ex : us-west-2a>": {
              "PUBLIC_SUBNET_NAME": "public subnet name",
              "PUBLIC_SUBNET_ID": "public subnet id",
              "PRIVATE_SUBNET_NAME": "private subnet name",
              "PRIVATE_SUBNET_ID": "private subnet id"
            },
            "< region az ex: us-west-2b>": {
              "PUBLIC_SUBNET_NAME": "public subnet name",
              "PUBLIC_SUBNET_ID": "public subnet id",
              "PRIVATE_SUBNET_NAME": "private subnet name",
              "PRIVATE_SUBNET_ID": "private subnet id"
            },
            "<region az ex: us-west-2c>": {
              "PUBLIC_SUBNET_NAME": "public subnet name",
              "PUBLIC_SUBNET_ID": "public subnet id",
              "PRIVATE_SUBNET_NAME": "private subnet name",
              "PRIVATE_SUBNET_ID": "private subnet id"
            }
          }
        }
      }
    ]
  }
}
```

**Note**: Create your own `playwright.env.json` file based on this structure. This file is not part of the repository and should not be committed to version control as it contains sensitive credentials.

### Running Tests

#### Using custom playwright script commands (Recommended)

```bash
# Run all tests in headless mode (CI/CD mode)
npm run playwright-headless

# Run tests with UI mode (interactive test explorer)
npm run playwright-ui

# Run tests in headed mode (see browser actions)
npm run playwright-headed

# Run tests in debug mode (step through tests)
npm run playwright-debug

# Show HTML test report
npm run playwright-report
```

#### Using Playwright CLI Directly

For more advanced usage and customized options:

```bash
# Run all tests
npm run playwright-headless

# Run specific test file
npm run playwright-headless -- playwright/e2e/clusters/register-cluster.spec.ts

# Run tests for specific directory
npm run playwright-headless -- playwright/e2e/downloads/

# Run with specific browser
BROWSER=chromium npm run playwright-headless

# Run with specific reporter
npm run playwright-headless -- --reporter=html

# Run with parallel executions in multiple workers
npm run playwright-headless -- --workers=<count>

# Run the tests with specific tags
npm run playwright-headless -- --grep="<tag>"

# Generate test code (record browser interactions)
npm exec -- playwright codegen
```

### Authentication

The tests use a global setup that:

1. Loads environment variables from `playwright.env.json`
2. Performs authentication once before all tests run
3. Saves authentication state to `playwright/fixtures/storageState.json`
4. Reuses this state across all test runs
5. Sets necessary cookies to disable consent dialogs

#### Authentication Flow

1. **Global Setup** (`playwright/support/global-setup.ts`):

   - Creates a browser context with proper viewport settings
   - Sets GDPR consent cookies to bypass consent dialogs
   - Handles different authentication methods based on environment

2. **Login Process** (`playwright/page-objects/login-page.ts`):
   - **Standard Flow**: Username → Next → Password → Submit
   - **FedRAMP Flow**: Direct username/password entry for GOV_CLOUD environments

#### Session Management

- Authentication state is persisted in `storageState.json`
- Tests automatically reuse saved authentication without re-login
- Global timeout: 5 minutes per test
- Navigation timeout: 60 seconds
- Action timeout: 15 seconds

This approach is faster and more reliable than logging in for each test.

### Test Structure

```
playwright/
├── e2e/                    # Test files organized by feature
│   ├── clusters/          # Cluster management tests
│   ├── downloads/         # Downloads page tests
│   ├── osd/              # OpenShift Dedicated tests
│   ├── rosa/             # ROSA (Red Hat OpenShift Service on AWS) tests
│   └── rosa-hosted/      # ROSA Hosted Control Plane tests
├── fixtures/             # Test data and authentication state
│   ├── pages.ts          # Page object fixtures (dependency injection)
│   ├── storageState.json # Saved authentication state
│   └── *.json           # Test fixtures and mock data
├── page-objects/         # Page object models for reusable components
│   ├── base-page.ts     # Base page with common functionality
│   ├── login-page.ts    # Authentication page object
│   ├── cluster-*.ts     # Cluster-related page objects
│   └── downloads-page.ts # Downloads page object
└── support/             # Support utilities and configuration
    ├── auth-config.ts   # Authentication configuration
    ├── global-setup.ts  # Global test setup
    └── custom-commands.ts # Custom commands and utilities
```

### Page Object Fixture Pattern

This project uses **Playwright fixtures** for dependency injection of page objects, providing automatic setup/teardown and proper resource management.

#### Fixture Scope: Worker-Scoped

All page object fixtures are **worker-scoped**, meaning:

- Created **once per worker** (suite-level)
- **Shared across all tests** within that worker
- Perfect for **serial test flows** where tests build on each other
- Efficient - **no re-instantiation overhead**
- Automatic cleanup when worker ends

#### Basic Usage

Import the custom `test` and `expect` from fixtures:

```typescript
import { test, expect } from '../../fixtures/pages';

test.describe.serial('Register cluster flow', () => {
  test.beforeAll(async ({ page }) => {
    await page.goto('cluster-list');
  });

  test('navigate to register cluster', async ({ clusterListPage }) => {
    // Page object automatically injected, no manual setup!
    await clusterListPage.registerCluster().click();
  });

  test('fill cluster details', async ({ registerClusterPage }) => {
    // Same page instance, state maintained from previous test
    await registerClusterPage.clusterIDInput().fill('my-cluster');
  });
});
```

#### Benefits

✅ **No Manual Initialization** - Page objects injected automatically  
✅ **Worker-Scoped Reuse** - Created once, shared across suite tests  
✅ **Type-Safe** - Full TypeScript support with IntelliSense  
✅ **Automatic Cleanup** - Resources properly disposed  
✅ **State Persistence** - Perfect for serial user flows

#### Available Page Object Fixtures

- `clusterListPage` - Cluster list operations
- `registerClusterPage` - Register cluster form
- `clusterDetailsPage` - Cluster details and actions
- `ocmRolesAndAccessPage` - OCM roles management
- `tokensPage` - Token management
- `downloadsPage` - Downloads and CLI tools

### Configuration Files

- `playwright.config.ts` - Main Playwright configuration
- `playwright.env.json` - Environment-specific variables (This is not part of repo)

### Troubleshooting

#### Authentication Issues

1. **Invalid Credentials**: Verify environment variables in `playwright.env.json`

#### Environment Issues

1. **Wrong Base URL**: Check `baseURL` in `playwright.config.ts` matches target environment
2. **Network Connectivity**: Verify access to target environment (staging/production)
3. **GOV_CLOUD Settings**: Ensure `GOV_CLOUD=true` for FedRAMP environments

#### Test Execution Issues

1. **Timeout Errors**: Tests include extended timeouts (5 minutes per test, 60s navigation)
2. **Loading Issues**: Tests wait for skeleton loaders and spinners to disappear
3. **Browser Issues**: Try different browsers using `BROWSER` environment variable

### Common Issues

#### Authentication Problems

- **Solution**: Delete `playwright/fixtures/storageState.json` to force re-authentication (only required for local runs)
- **Root Cause**: Expired or corrupted authentication state

#### Environment Variable Issues

- **Solution**: Verify all required variables are set in `playwright.env.json`
- **Check**: Run `npm run playwright-headless -- --list` to verify configuration loading

# OCM UI (uhc-portal)

UI for OpenShift Cluster Manager — a React/TypeScript single-page application running on console.redhat.com under the `/openshift` route. Built on PatternFly (design system and component library), React Query (server state). Jest handles unit testing and  Playwright handles E2E against staging.

Some parts of the application are legacy code, using JavaScript and Redux for global state management and data fetching.

## Documents index

All documents are located inside `/docs`. **Read the relevant file BEFORE writing or reviewing code.**

```text
root: docs/

UI-components:               agent-code-guide.md
contributing:               contributing.md
console-dot widgets:        console-dot-widgets.md
unit-testing:               unit-testing.md
e2e-testing:                Playwright-e2e-test-automation-guidelines.md
e2e-testing FAQ:            Playwright-e2e-test-automation-faq.md
pre-merge testing:          pre-merge-testing-workflow.md
```

For information about the generation of TS models from OpenAPI specs, check the `/openapi/README.md` doc.

## Project structure

```text
src/
  bootstrap.ts          # App entry point
  chrome-main.tsx       # Module federation root
  common/               # Shared utilities, UI components, and link definitions (docLinks, supportLinks, installLinks)
  components/           # Feature components organized by domain (including Widgets/ HCC home-page tiles)
  config/               # Environment and app configuration
  hoc/                  # Higher-order components
  hooks/                # Shared custom hooks
  queries/              # TanStack Query hooks organized by feature/domain
  redux/                # Legacy Redux store, reducers, actions
  services/             # API request layer and service functions
  styles/               # Global styles
  types/                # OpenAPI-generated TypeScript types
```

Other relevant top-level directories:

```text
docs/           # Project documentation and coding guidelines
openapi/        # OpenAPI specs and type generation
playwright/     # Playwright E2E tests
.storybook/     # Storybook configuration
mockdata/       # Mock API data for local development
__mocks__/      # Jest module mocks
```

## PR and Commit Conventions

When opening a pull request, follow the PR template in [`.github/pull_request_template.md`](.github/pull_request_template.md).

## PR Reviews

When reviewing a pull request, follow the process in [`docs/pull-request-process.md`](docs/pull-request-process.md) and verify the code adheres to [`docs/agent-code-guide.md`](docs/agent-code-guide.md) and [`docs/unit-testing.md`](docs/unit-testing.md).

For pre-merge testing, follow [`docs/pre-merge-testing-workflow.md`](docs/pre-merge-testing-workflow.md). When the user says "pre-merge test", "review for bugs", or "find all functional issues", read that file and follow it.

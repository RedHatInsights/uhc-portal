# Testing cluster listing through the Seaplane SSO API

The existing clusters page can read rows from Seaplane without changing the
table UI. When the app is opened through `stage.foo.redhat.com:1337`, UHC uses
the same-origin `/prod/sso/api/` path automatically. The clusters page includes
a caller-ARN field; applying an ARN stores it in session storage (not the URL)
and reloads the list. `SEAPLANE_CALLER_ARN` can optionally provide the field's
initial value.

## Start the app

The current ephemeral Gateway host can be passed to the proxy route at startup:

```bash
SEAPLANE_API_GATEWAY_URL='https://jphtmmonkey.execute-api.us-east-1.amazonaws.com' \
npm run start -- --clouddotEnv stage
```

You can instead hardcode the Gateway host in `fec.config.js`. Without a
Seaplane API URL or caller ARN, UHC continues using its normal OCM APIs.

## Proxy route

In [`fec.config.js`](../fec.config.js), add a `/prod/sso/*` route to the
existing `routes` object (keep the `/mockdata` route):

```js
'/prod/sso/*': {
  host:
    process.env.SEAPLANE_API_GATEWAY_URL ||
    'https://jphtmmonkey.execute-api.us-east-1.amazonaws.com',
},
```

The browser request through the local proxy is:

```text
https://stage.foo.redhat.com:1337/prod/sso/api/v0/renderedhostedclusters
```

The `/prod` segment selects the API Gateway stage. The SSO route removes
`/sso` before forwarding `/api/v0/renderedhostedclusters` to Seaplane API. The
proxy route's `host` is the upstream Gateway host, not `stage.foo.redhat.com`.

## Data mapping and limitations

Seaplane returns a paginated list of rendered HostedCluster resources. UHC maps
their `metadata.name`, HostedCluster conditions/version, and AWS region into
the existing cluster-list row model. Detail links and actions still use OCM
APIs and are not adapted yet.

The proxy must preserve the incoming `Cookie` and `X-Amz-Caller-Arn` headers.
The browser sends the Red Hat `cs_jwt` cookie to the proxy origin for the SSO
authorizer; API Gateway injects the trusted account and caller identity before
forwarding the request.

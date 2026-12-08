# Testing cluster listing through the Seaplane SSO API

The existing clusters page can read its rows from the Seaplane API without
changing the table UI. When opened through the FEC proxy on
`stage.foo.redhat.com:1337`, UHC uses the same-origin `/sso/api/` path, so you
do not need to set `SEAPLANE_API_URL`. The page provides a field for the caller
ARN.

```bash
SEAPLANE_API_GATEWAY_URL='https://<ephemeral-api-gateway-host>' \
npm run start -- --clouddotEnv stage
```

Set `SEAPLANE_API_GATEWAY_URL` to the ephemeral Gateway host in the `/sso/*`
route in `fec.config.js`. Alternatively, hardcode that host in the route. The
page stores an applied ARN in session storage (not in the URL) and reloads the
list. `SEAPLANE_CALLER_ARN` can optionally supply the field's initial value.
The list query calls `GET v0/clusters`, passing Seaplane's `limit` and `offset`
pagination parameters. Without a Seaplane proxy URL (or an explicit
`SEAPLANE_API_URL` override), UHC uses its normal OCM APIs.

Use only a test ARN/environment: the SSO authorizer treats this header as a
caller-selected ARN, not as proof that the logged-in SSO user owns that AWS
identity. Backend enrollment and authorization still apply.

## Proxy route

For local development with `npm run start -- --clouddotEnv stage`, edit
[`fec.config.js`](../fec.config.js). Its `customProxy` and `routes` entries
currently only configure `/mockdata`; add a `/sso/*` route there with `host`
set to the ephemeral Seaplane API Gateway host. The app requests
`/sso/api/v0/clusters` directly, so no path rewrite is needed: the Gateway
strips `/sso` and forwards `/api/v0/clusters` to Seaplane API. The
`clouddotEnv` option selects the local frontend proxy environment; it does not
add the Seaplane route by itself.

For example, add this entry to the existing `routes` object (keep the existing
`/mockdata` entry):

```js
'/sso/*': {
  host: process.env.SEAPLANE_API_GATEWAY_URL || 'https://<ephemeral-api-gateway-host>',
},
```

Set `SEAPLANE_API_URL` to the local proxy prefix
`https://stage.foo.redhat.com:1337/sso/api/`. The route's `host` is the
upstream Gateway host, not `stage.foo.redhat.com:1337`.

Seaplane's list endpoint returns Kubernetes-style cluster resources and a
`total`/`limit`/`offset` envelope. UHC currently displays `metadata.name` as
the row ID/name, and maps phase, version, and AWS region into the fields used
by the existing table. Detail links and actions still use OCM APIs and are not
adapted yet.

For Konflux CI, the frontend-dev-proxy Caddy config is external to this repo
and is supplied by the `ocm-ui-dev-proxy-caddyfile` ConfigMap; that is separate
from the local `fec.config.js` setup.

Ensure the proxy keeps the incoming `Cookie` and `X-Amz-Caller-Arn` headers.
The browser must send the Red Hat `cs_jwt` cookie to the proxy origin for the
SSO authorizer to validate it. The SSO API Gateway integration clears the
cookie before forwarding the request to Seaplane API.

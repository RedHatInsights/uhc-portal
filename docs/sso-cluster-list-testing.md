# Testing cluster listing through the Seaplane SSO API

The existing clusters page can read rows from Seaplane without changing the
table UI. When the app is opened through `stage.foo.redhat.com:1337`, UHC uses
the same-origin `/prod/sso/api/` path automatically. The clusters page includes
a caller-ARN field; applying an ARN stores it in session storage (not the URL)
and reloads the list. `SEAPLANE_CALLER_ARN` can optionally provide the field's
initial value.

## Start the app

Set the Gateway origin before starting the app, then run the usual stage command:

```bash
SEAPLANE_API_GATEWAY_URL='https://<gateway-origin>' \
npm run start -- --clouddotEnv stage
```

`SEAPLANE_API_GATEWAY_URL` must be only the scheme and host, without `/prod`,
`/sso`, or the resource path. The FEC route preserves `/prod/sso/...` from the
browser request. Without a caller ARN entered on the page (or provided as
`SEAPLANE_CALLER_ARN`), UHC continues using its normal OCM cluster-list API.

## Proxy route

The `/prod/sso/` route prefix is conditionally added to the `routes` object in
[`fec.config.js`](../fec.config.js) when `SEAPLANE_API_GATEWAY_URL` is set:

```js
'/prod/sso/': {
  host: process.env.SEAPLANE_API_GATEWAY_URL,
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

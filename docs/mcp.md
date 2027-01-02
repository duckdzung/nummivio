# Nummivio MCP

The Spring backend serves remote Streamable HTTP MCP at
`https://nummivio-api.eastasia.cloudapp.azure.com/mcp`. It accepts authorization
code OAuth with S256 PKCE and Client ID Metadata Documents (CIMD). Sign in with
your Nummivio account in the browser and choose whether the client can change
data. Each connection is scoped to that account.

## Connect

- **OpenCode V2:** `opencode mcp add nummivio --global --url https://nummivio-api.eastasia.cloudapp.azure.com/mcp`. Open `/mcps` and sign in.
- **Claude Code:** `claude mcp add --transport http nummivio https://nummivio-api.eastasia.cloudapp.azure.com/mcp`. Open `/mcp` and authenticate.
- **Claude.ai or ChatGPT:** if the workspace supports custom MCP connectors, use the same URL, OAuth, and CIMD. For ChatGPT, use the stable client ID `https://chatgpt.com/oauth/client.json` and callback `https://chatgpt.com/connector_platform_oauth_redirect`.

Choose read access to list and inspect your expenses. Grant write access only
if you want the client to create, edit or delete records. You can revoke a
client in [MCP connections](https://nummivio-api.eastasia.cloudapp.azure.com/mcp/connections).
Access tokens expire after one hour. A client that supports OAuth refresh can
renew access without opening the browser. Its refresh token is replaced after each
successful refresh and expires after 30 days without renewal. Reusing a replaced
refresh token revokes that connection. Disconnecting, resetting your password or
deleting your account invalidates both tokens. Connections made before refresh
support was added must authorize once more to receive a refresh token.

## Tools

`tools/list` returns the input schema and description for each available tool.
The surface corresponds to 45 operations in the [REST API](api-contract.md):
profile, catalog, term deposits, transactions, recurring entries, budgets, goals,
contributions, reports, backup and Android updates. Read-only connections list
fewer tools. Creating a transaction requires a `clientRequestId`; use the same
ID when retrying the same transaction. Amounts are integer VND.

Use `open_savings` and `close_savings` with write access and a stable `clientRequestId`
per operation. Confirm actual interest, including zero, before settling or renewing.
Ordinary wallet and transaction writes cannot modify a term.

`move_transaction` requires write access. Supply `id`, `anchorId`, and `placement`
(`BEFORE` or `AFTER`). Both entries must belong to the same date; the result lists
that day's transactions in saved order.

The account deletion, backup export, backup restore and APK download tools send
the user to the app to finish the operation. Sign-up, email verification,
password recovery and first-party session endpoints are outside the tool list.

## Run and verify

The production profile enables MCP. For another public hostname, set
`APP_MCP_ORIGIN` to the canonical HTTPS origin without a trailing slash and
forward the OAuth and MCP routes shown in `infra/production/Caddyfile`.
The authorization server accepts CIMD only from trusted HTTPS publishers.
ChatGPT's stable registration uses its documented callback and public PKCE token
exchange (`none`) without fetching the metadata at connection time.
The authorization server advertises `refresh_token` and `offline_access`.
Public PKCE clients receive a refresh token even if they omit `offline_access`.
Refresh uses a form POST to `/oauth2/token` with `grant_type=refresh_token`,
`client_id` and `refresh_token`. If supplied, `resource` must be the same MCP
URL; `scope` can only select from the scopes originally granted. `offline_access`
does not confer access to any MCP tool.
Override `app.mcp.client-hosts` with the required publisher and callback hosts
when connecting a different client.

Run `mvn -B -Dtest=McpIntegrationTest test` from `backend` with JDK 21 for the
disposable HTTP, OAuth and PostgreSQL integration check.

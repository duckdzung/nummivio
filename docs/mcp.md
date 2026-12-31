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
Access expires after one hour. The client must reauthorize after expiry; public
clients do not receive refresh tokens. A password reset or account deletion also
invalidates access.

## Tools

`tools/list` returns the input schema and description for each available tool.
The surface corresponds to 42 operations in the [REST API](api-contract.md):
profile, catalog, transactions, recurring entries, budgets, goals,
contributions, reports, backup and Android updates. Read-only connections list
fewer tools. Creating a transaction requires a `clientRequestId`; use the same
ID when retrying the same transaction. Amounts are integer VND.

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
Override `app.mcp.client-hosts` with the required publisher and callback hosts
when connecting a different client.

Run `mvn -B -Dtest=McpIntegrationTest test` from `backend` with JDK 21 for the
disposable HTTP, OAuth and PostgreSQL integration check.

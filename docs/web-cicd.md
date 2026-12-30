# Web CI/CD

GitHub Actions deploys the Expo web export when a push to `main` changes `mobile/`,
`scripts/deploy-web-caddy.sh`, or the CI workflow. Both CI checks must pass. If the
same run requests a backend release, that release must also succeed before the web
app is published. To retry web delivery, run **CI** on `main` with **Deploy the
verified web export to the Azure VM** selected.

```text
main push → backend and mobile checks → production Expo web export
  → GitHub Actions artifact → Azure Managed Run Command → SHA-256 verified on VM
  → switch static release → check Caddy and the API locally and over public HTTPS
```

Web uses the same [Azure OIDC identity and GitHub environment](backend-cicd.md) as
the backend. There are no additional deploy variables or secrets. The production
bundle uses `https://nummivio-api.eastasia.cloudapp.azure.com` for both web and API.
Registration and password recovery are disabled in the bundle to match the live
server. Update both sides together when changing those settings.

## First release and rollback

The production VM runs Caddy directly as `caddy.service`. The first web release
changes only the existing default `404` handler in `/etc/caddy/Caddyfile` to
serve `/srv/nummivio-web/current`. The deployment refuses to replace an unknown
handler and validates the candidate before applying it. `/healthz`, `/api/v1/*`,
request limits, and TLS continue to use the existing configuration.

Caddy's admin endpoint is disabled, so enabling the web handler requires one
Caddy restart, briefly interrupting HTTPS. Later releases atomically switch the
`current` symlink without restarting Caddy or the backend. Local HTTPS checks
verify the release marker, served index, backend health, and the anonymous API
response. If they fail after a switch, the script restores the previous web
target and, on first install, the previous Caddy configuration. The runner then
checks the public release marker, backend health, and API authentication.

Keep the current and previous successful static releases on the VM. For an
older compatible web version, revert the mobile change on `main` and let CI
rebuild it. Database backups and restores are outside this web deployment.

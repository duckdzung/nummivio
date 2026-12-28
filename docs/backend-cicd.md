# Production CI/CD

## What the workflow does

`.github/workflows/ci.yml` runs the backend contract gate and the mobile/web verification on pushes and pull requests:

```sh
npm ci
mvn -B verify -Dnummivio.mobileContract=true
cd mobile && npm run verify
```

Pull requests that change backend delivery inputs build a container from the JAR that passed Maven verification. This checks packaging without publishing or deploying. On `main`, the workflow creates a short-lived release bundle for the changed production components.

The same-origin web release is an Expo static export. Caddy serves it at `/` from `web/current` and continues to proxy `/api/v1/*` and `/healthz`; the browser and API therefore share an origin and do not need CORS. A web deploy rebuilds the production bundle from the current `production` environment settings, switches the static release atomically, validates Caddy, and checks the public root and API health. Its source bundle updates only Compose/Caddy and the production preflight script; it does not replace backend source, restart the backend, or touch PostgreSQL. If the same release changes `backend/` or the backend/PostgreSQL Compose settings, the web job requires the backend deploy gate too, to avoid publishing a client against an older API.

Backend and web deployment have separate **repository Actions variables**:

- `PRODUCTION_DEPLOY_ENABLED=true` allows backend deploys.
- `PRODUCTION_WEB_DEPLOY_ENABLED=true` allows web deploys.

Unset variables keep their respective deployment disabled. A push to `main` deploys a changed component only when its gate is enabled. Manual dispatch also requires checking `deploy_backend` and/or `deploy_web`.

Before replacing the backend container, `scripts/deploy-production-remote.sh` verifies production files, runs `scripts/production-preflight.py`, requires healthy PostgreSQL, creates an encrypted backup and verifies its SHA-256 checksum, then updates only the Compose `backend` service. When both components deploy, backend readiness is checked before the web is switched.

The workflow never starts, replaces, or restores PostgreSQL. It does not automatically roll back backend code after a failed readiness check because Flyway migrations may not be backward-compatible. Web failures restore the prior Caddy configuration and `web/current` link, but do not roll back an already-updated backend. Review migration compatibility and retain a tested restore plan before enabling production deployments.

## GitHub configuration

Configure the existing `production` environment with a required reviewer and restrict it to `main`. Add these **repository Actions variables** only after the relevant go/no-go checks, off-server backup, and restore test have passed:

- `PRODUCTION_DEPLOY_ENABLED=true` — allows backend deployment.
- `PRODUCTION_WEB_DEPLOY_ENABLED=true` — allows web deployment.

If either variable is unset or false, that component remains gated. The web build also reads these `production` environment variables:

- `PRODUCTION_SSH_USER` — dedicated deployment account; do not use root.
- `PRODUCTION_DEPLOY_PATH` — existing absolute directory on the VM, such as `/opt/nummivio`.
- `PRODUCTION_SSH_HOST` — optional; defaults to `nummivio-api.eastasia.cloudapp.azure.com`.
- `PRODUCTION_HEALTH_URL` — optional; defaults to `https://nummivio-api.eastasia.cloudapp.azure.com/healthz`.
- `EXPO_PUBLIC_API_URL` — HTTPS API origin; it must share an origin with `PRODUCTION_HEALTH_URL` for the same-origin web app.
- `EXPO_PUBLIC_REGISTRATION_MODE` — defaults to `invite`.
- `EXPO_PUBLIC_PASSWORD_RECOVERY_ENABLED` — defaults to `false`.

Add these environment secrets:

- `PRODUCTION_SSH_PRIVATE_KEY` — a dedicated key authorized for the deployment account.
- `PRODUCTION_SSH_KNOWN_HOSTS` — the verified host-key line for `PRODUCTION_SSH_HOST`.

Do not paste private keys or production secrets into chat or commit them. Verify the VM host key through a trusted Azure/administrator channel; the workflow deliberately does not trust a runtime `ssh-keyscan`.

## VM prerequisites

- Docker Engine, Docker Compose v2, Python 3, and `age` are installed.
- The deployment account can run Docker and write the configured deployment directory. Docker-group access is effectively root-equivalent; restrict the account and its SSH key.
- The deployment directory already contains `.env.production` and `secrets/{db_password,jwt_secret,invite_code,smtp_password}`. Provision them on the VM with the production setup scripts; the CI bundle never contains them.
- PostgreSQL is already running and healthy before a backend release. The workflow refuses to start production services if it is not.
- Caddy serves the static export from the read-only `./web` bind mount. The release script creates `web/releases/<commit>-<run-id>-<attempt>` and atomically updates the `web/current` symlink.
- The VM can reach the production API through HTTPS after deployment. Its SSH firewall rule must admit the chosen runner securely; do not expose port 22 to the whole Internet. Use a reviewed GitHub Actions IP allowlist or a controlled runner/network design.
- Keep the age private key off the VM. Each deploy creates a local encrypted backup on the VM; off-server replication and isolated restore testing remain separate operational requirements.

The first production deployment is intentionally gated. After configuring the environment, validate the backup/restore and network prerequisites, then enable only the relevant repository gate. To deploy the current `main` revision manually, run the `CI` workflow on `main` and select `deploy_backend` and/or `deploy_web`; the matching gate and production environment approval still apply.

## Manual rollback

Images are retained locally on the VM under their full commit SHA. If readiness fails, inspect the service and database before changing anything. When the deployed schema is compatible with the previous code, restore the previous image by running this on the VM from the deployment directory:

```sh
BACKEND_IMAGE=nummivio-backend:<previous-good-commit-sha> \
  docker compose --env-file .env.production -f compose.production.yaml \
  up -d --no-build --pull never backend
```

Do not restore a production database automatically. Use the documented isolated restore procedure if a schema migration requires data recovery.

For a web-only rollback, point `web/current` to a retained good release and recreate only Caddy:

```sh
ln -s releases/<known-good-commit>-<run-id>-<attempt> web/current.rollback
mv -Tf web/current.rollback web/current
docker compose --env-file .env.production -f compose.production.yaml \
  up -d --no-deps --force-recreate caddy
```

Keep the previous static releases until the new site has passed the browser checks. A web rollback does not change backend code or database state.

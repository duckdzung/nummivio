# Backend CI/CD

## What the workflow does

`.github/workflows/ci.yml` runs the backend contract gate on pushes and pull requests:

```sh
npm ci
mvn -B verify -Dnummivio.mobileContract=true
```

Pull requests that change backend delivery inputs also build the Docker image from the JAR that passed Maven verification; this validates packaging without publishing an artifact or deploying. For eligible changes pushed to `main`, the workflow stores the image plus deployment source bundle as a short-lived Actions artifact. It does not publish an image to a registry.

The production job runs only for `main` when the repository variable `PRODUCTION_DEPLOY_ENABLED` is exactly `true`. A manual `workflow_dispatch` also requires the `deploy_backend` input to be checked. The job uses the `production` environment, deploys only the backend service over pinned SSH, and checks container readiness plus the public HTTPS health endpoint.

Before replacing the backend container, the remote script:

1. Verifies the production environment file and secret files exist.
2. Runs `scripts/production-preflight.py`.
3. Requires the existing PostgreSQL container to be healthy.
4. Creates an encrypted PostgreSQL backup and verifies its SHA-256 checksum.
5. Loads the tested image and updates only the Compose `backend` service.

The job does not start, replace, or restore PostgreSQL. It does not automatically roll back application code after a failed readiness check because Flyway migrations may not be backward-compatible. Review migration compatibility and retain a tested restore plan before enabling production deployments.

## GitHub configuration

Set `PRODUCTION_DEPLOY_ENABLED=true` as a **repository Actions variable** only after production go/no-go checks, an off-server backup, and a restore test have passed. If it is unset or false, production deploys remain disabled while CI and image packaging continue.

Configure the existing `production` environment with a required reviewer and restrict it to `main`. Add these environment variables:

- `PRODUCTION_SSH_USER` — dedicated deployment account; do not use root.
- `PRODUCTION_DEPLOY_PATH` — existing absolute directory on the VM, such as `/opt/nummivio`.
- `PRODUCTION_SSH_HOST` — optional; defaults to `nummivio-api.eastasia.cloudapp.azure.com`.
- `PRODUCTION_HEALTH_URL` — optional; defaults to `https://nummivio-api.eastasia.cloudapp.azure.com/healthz`.

Add these environment secrets:

- `PRODUCTION_SSH_PRIVATE_KEY` — a dedicated key authorized for the deployment account.
- `PRODUCTION_SSH_KNOWN_HOSTS` — the verified host-key line for `PRODUCTION_SSH_HOST`.

Do not paste private keys or production secrets into chat or commit them. Verify the VM host key through a trusted Azure/administrator channel; the workflow deliberately does not trust a runtime `ssh-keyscan`.

## VM prerequisites

- Docker Engine, Docker Compose v2, Python 3, and `age` are installed.
- The deployment account can run Docker and write the configured deployment directory. Docker-group access is effectively root-equivalent; restrict the account and its SSH key.
- The deployment directory already contains `.env.production` and `secrets/{db_password,jwt_secret,invite_code,smtp_password}`. Provision them on the VM with the production setup scripts; the CI bundle never contains them.
- PostgreSQL is already running and healthy before a backend release. The workflow refuses to start production services if it is not.
- The VM can reach the production API through HTTPS after deployment. Its SSH firewall rule must admit the chosen runner securely; do not expose port 22 to the whole Internet. Use a reviewed GitHub Actions IP allowlist or a controlled runner/network design.
- Keep the age private key off the VM. Each deploy creates a local encrypted backup on the VM; off-server replication and isolated restore testing remain separate operational requirements.

The first production deployment is intentionally gated. After configuring the environment, validate the backup/restore and network prerequisites, then enable `PRODUCTION_DEPLOY_ENABLED`. To deploy the current `main` revision manually, run the `CI` workflow on `main` with `deploy_backend` enabled; the same production gate and environment approval still apply.

## Manual rollback

Images are retained locally on the VM under their full commit SHA. If readiness fails, inspect the service and database before changing anything. When the deployed schema is compatible with the previous code, restore the previous image by running this on the VM from the deployment directory:

```sh
BACKEND_IMAGE=nummivio-backend:<previous-good-commit-sha> \
  docker compose --env-file .env.production -f compose.production.yaml \
  up -d --no-build --pull never backend
```

Do not restore a production database automatically. Use the documented isolated restore procedure if a schema migration requires data recovery.

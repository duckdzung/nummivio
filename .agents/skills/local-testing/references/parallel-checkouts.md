# Parallel checkouts

Run each checkout's own `npm ci` from `mobile`. Keep separate `node_modules`, Expo output,
Maven targets and evidence directories. Use a fresh shell without production variables or
local environment files. Never copy `.env`, credentials or an existing ledger into a worktree.

## Automated checks

The [live contract](../../../../backend/src/test/java/com/nummivio/LiveContractIntegrationTest.java)
uses random ports and disposable PostgreSQL. It needs neither Compose nor a running Expo server.
Use the [app gates](../SKILL.md) directly. Avoid simultaneous Maven runs in one checkout because
they share test resources under `target/`.

## Local services

For interactive testing, [Compose](../../../../compose.yaml) uses fixed host ports. A distinct
project name separates volumes and networks but leaves the same host ports in use.

| Service | Default host port | Example second checkout |
| --- | --- | --- |
| postgres | 5432 | Internal only |
| otel-collector | 4318 | Internal only |
| backend | 8080 | 18080 on loopback |
| Expo web | 8081 | 18081 on loopback |

For a second web session use a Compose version that supports `!override`. Start in the repo root.
Choose free ports and keep the project name for cleanup. Use a fresh UTF-8 database. Migration
V5 fails on SQL_ASCII. Do not stop another checkout's services to free a port.

```sh
project="nummivio-$(openssl rand -hex 6)"
override=$(mktemp)
export DATABASE_PASSWORD="$(openssl rand -hex 24)"
export JWT_SECRET="$(openssl rand -hex 32)"
cat > "$override" <<'YAML'
services:
  postgres:
    ports: !override []
  otel-collector:
    ports: !override []
  backend:
    ports: !override ["127.0.0.1:18080:8080"]
YAML
nummivio_compose() {
  docker compose --env-file /dev/null -p "$project" -f compose.yaml -f "$override" "$@"
}
echo "$project"
nummivio_compose config --quiet
```

If validation passes, start the stack in the same shell. Wait for health to report `UP`.
Use `nummivio_compose ps` to diagnose startup or a port collision.

```sh
nummivio_compose up --build -d
curl -fsS http://127.0.0.1:18080/actuator/health
```

In a second terminal at the same repo root, run the [browser scenarios](live-tests.md)
at `http://localhost:18081`.

```sh
cd mobile
unset EXPO_PUBLIC_API_URL
NUMMIVIO_API_PROXY=http://127.0.0.1:18080 npm run web -- --localhost --port 18081
```

After reviewing the evidence, stop this Expo process. In the original shell confirm the
project is the disposable one created above. Only for that project, run
`nummivio_compose down --volumes` to discard its test data. Delete the temporary override
file and close the shell. Leave pre-existing projects and volumes untouched.

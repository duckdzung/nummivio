#!/usr/bin/env bash
set -euo pipefail

deploy_dir="${1:?Usage: deploy-backend-remote.sh DEPLOY_DIR COMMIT_SHA}"
commit_sha="${2:?Usage: deploy-backend-remote.sh DEPLOY_DIR COMMIT_SHA}"

[[ "$deploy_dir" =~ ^/[A-Za-z0-9._/-]+$ ]] || {
  echo "Deployment path must be an absolute path without spaces." >&2
  exit 1
}
[[ "$deploy_dir" != "/" ]] || {
  echo "Refusing to deploy into the filesystem root." >&2
  exit 1
}
[[ "$deploy_dir" != *//* && "$deploy_dir" != */ ]] || {
  echo "Deployment path must use canonical slash-separated segments." >&2
  exit 1
}
case "$deploy_dir" in
  *"/../"*|*/..|*"/./"*|*/.)
    echo "Deployment path must not contain dot-directory segments." >&2
    exit 1
    ;;
esac
[[ "$commit_sha" =~ ^[0-9a-f]{40}$ ]] || {
  echo "Expected a full Git commit SHA." >&2
  exit 1
}

source_archive="/tmp/nummivio-source-${commit_sha}.tar.gz"
image_archive="/tmp/nummivio-backend-${commit_sha}.tar.gz"
trap 'rm -f -- "$source_archive" "$image_archive"' EXIT

[[ -d "$deploy_dir" ]] || {
  echo "Production deployment directory does not exist." >&2
  exit 1
}
deploy_dir="$(python3 -c 'from pathlib import Path; import sys; print(Path(sys.argv[1]).resolve(strict=True))' "$deploy_dir")"
[[ "$deploy_dir" != "/" ]] || {
  echo "Refusing to deploy into the filesystem root." >&2
  exit 1
}
[[ -s "$deploy_dir/.env.production" ]] || {
  echo "Production .env.production is missing or empty." >&2
  exit 1
}
for secret in db_password jwt_secret invite_code smtp_password; do
  [[ -s "$deploy_dir/secrets/$secret" ]] || {
    echo "Production secret file is missing or empty: $secret" >&2
    exit 1
  }
done
[[ -s "$source_archive" && -s "$image_archive" ]] || {
  echo "Deployment bundle is incomplete." >&2
  exit 1
}

tar -xzf "$source_archive" -C "$deploy_dir"
cd "$deploy_dir"
python3 scripts/production-preflight.py

compose=(docker compose --env-file "$deploy_dir/.env.production" --project-directory "$deploy_dir" -f "$deploy_dir/compose.production.yaml")
"${compose[@]}" config --quiet
postgres_container="$("${compose[@]}" ps -q postgres)"
[[ -n "$postgres_container" ]] || {
  echo "Production PostgreSQL is not running; refusing to start or replace services." >&2
  exit 1
}
postgres_status="$(docker inspect --format='{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$postgres_container")"
[[ "$postgres_status" == healthy ]] || {
  echo "Production PostgreSQL is not healthy; refusing deployment." >&2
  exit 1
}

age_recipient="$(python3 - "$deploy_dir/.env.production" <<'PY'
from pathlib import Path
import sys

for raw_line in Path(sys.argv[1]).read_text(encoding="utf-8").splitlines():
    line = raw_line.strip()
    if not line or line.startswith("#") or "=" not in line:
        continue
    name, value = line.split("=", 1)
    if name.strip() == "AGE_RECIPIENT":
        value = value.strip()
        if value[:1] == value[-1:] and value[:1] in {"'", '"'}:
            value = value[1:-1]
        print(value)
        break
PY
)"
[[ "$age_recipient" == age1* ]] || {
  echo "AGE_RECIPIENT is missing from .env.production." >&2
  exit 1
}
backup_output="$(AGE_RECIPIENT="$age_recipient" bash scripts/backup-production.sh)"
printf '%s\n' "$backup_output"
backup_path="$(printf '%s\n' "$backup_output" | awk -F': ' '$1 == "Encrypted backup ready" { print $2 }')"
[[ -n "$backup_path" && -s "$backup_path" && -s "$backup_path.sha256" ]] || {
  echo "Encrypted database backup was not created." >&2
  exit 1
}
sha256sum -c "$backup_path.sha256"

docker load --input "$image_archive"
backend_image="nummivio-backend:${commit_sha}"
docker image inspect "$backend_image" >/dev/null
export BACKEND_IMAGE="$backend_image"
"${compose[@]}" up -d --no-build --pull never --no-deps backend

backend_container="$("${compose[@]}" ps -q backend)"
[[ -n "$backend_container" ]] || {
  echo "Production backend container was not created." >&2
  exit 1
}
for _ in {1..36}; do
  backend_status="$(docker inspect --format='{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$backend_container" 2>/dev/null || true)"
  case "$backend_status" in
    healthy)
      printf 'Backend container for %s is healthy.\n' "$commit_sha"
      exit 0
      ;;
    unhealthy|exited|dead)
      echo "Backend container failed its readiness check; inspect it on the server." >&2
      exit 1
      ;;
  esac
  sleep 5
done

echo "Backend container did not become healthy within 180 seconds." >&2
exit 1

#!/usr/bin/env bash
set -euo pipefail

deploy_dir="${1:?Usage: deploy-production-remote.sh DEPLOY_DIR COMMIT_SHA DEPLOY_BACKEND DEPLOY_WEB RUN_TOKEN}"
commit_sha="${2:?Usage: deploy-production-remote.sh DEPLOY_DIR COMMIT_SHA DEPLOY_BACKEND DEPLOY_WEB RUN_TOKEN}"
deploy_backend="${3:-false}"
deploy_web="${4:-false}"
run_token="${5:-}"

[[ "$deploy_dir" =~ ^/[A-Za-z0-9._/-]+$ ]] || {
  echo "Deployment path must be an absolute path without spaces." >&2
  exit 1
}
[[ "$deploy_dir" != "/" && "$deploy_dir" != *//* && "$deploy_dir" != */ ]] || {
  echo "Deployment path must be canonical and must not be the filesystem root." >&2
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
[[ "$deploy_backend" == "true" || "$deploy_backend" == "false" ]] || {
  echo "DEPLOY_BACKEND must be true or false." >&2
  exit 1
}
[[ "$deploy_web" == "true" || "$deploy_web" == "false" ]] || {
  echo "DEPLOY_WEB must be true or false." >&2
  exit 1
}
[[ "$deploy_backend" == "true" || "$deploy_web" == "true" ]] || {
  echo "At least one production component must be selected." >&2
  exit 1
}
if [[ "$deploy_web" == "true" ]]; then
  [[ "$run_token" =~ ^[0-9]+-[0-9]+$ ]] || {
    echo "Expected a numeric workflow run token for the web release." >&2
    exit 1
  }
fi

source_archive="/tmp/nummivio-source-${commit_sha}.tar.gz"
image_archive="/tmp/nummivio-backend-${commit_sha}.tar.gz"
web_archive="/tmp/nummivio-web-${commit_sha}.tar.gz"
web_checksum="/tmp/nummivio-web-${commit_sha}.sha256"
temporary_web_check="/tmp/nummivio-web-check-${commit_sha}.html"
rollback_dir=""
previous_web_target=""
source_applied=false
backend_deployed=false
web_deployed=false
caddy_restart_attempted=false
compose_ready=false

rollback_web() {
  if [[ "$deploy_web" != "true" || -z "$rollback_dir" || "$source_applied" != "true" || "$web_deployed" == "true" ]]; then
    return
  fi

  web_root="$deploy_dir/web"
  if [[ -n "$previous_web_target" ]]; then
    rollback_link="$web_root/current.rollback.$$"
    ln -s "$previous_web_target" "$rollback_link" || return
    mv -Tf "$rollback_link" "$web_root/current" || return
  else
    rm -f -- "$web_root/current"
  fi

  cp -p "$rollback_dir/Caddyfile" "$deploy_dir/infra/production/Caddyfile" || return
  if [[ "$backend_deployed" != "true" ]]; then
    cp -p "$rollback_dir/compose.production.yaml" "$deploy_dir/compose.production.yaml" || return
  fi

  if [[ "$caddy_restart_attempted" == "true" && "$compose_ready" == "true" ]]; then
    restore_compose=(
      docker compose
      --env-file "$deploy_dir/.env.production"
      --project-directory "$deploy_dir"
      -f "$deploy_dir/compose.production.yaml"
    )
    "${restore_compose[@]}" up -d --no-deps --force-recreate caddy || {
      echo "Automatic Caddy rollback failed; inspect the saved configuration at $rollback_dir." >&2
      return
    }
  fi
}

cleanup() {
  status=$?
  if [[ "$status" -ne 0 ]]; then
    rollback_web || echo "Web rollback needs manual inspection." >&2
  fi
  rm -f -- "$source_archive" "$image_archive" "$web_archive" "$web_checksum" "$temporary_web_check"
  exit "$status"
}
trap cleanup EXIT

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
for secret in db_password jwt_secret invite_code; do
  [[ -s "$deploy_dir/secrets/$secret" ]] || {
    echo "Production secret file is missing or empty: $secret" >&2
    exit 1
  }
done
[[ -f "$deploy_dir/secrets/smtp_password" ]] || {
  echo "Production smtp_password secret file is missing." >&2
  exit 1
}
[[ -s "$source_archive" ]] || {
  echo "Production source bundle is missing." >&2
  exit 1
}
if [[ "$deploy_backend" == "true" ]]; then
  [[ -s "$image_archive" ]] || {
    echo "Tested backend image bundle is missing." >&2
    exit 1
  }
fi
if [[ "$deploy_web" == "true" ]]; then
  [[ -s "$web_archive" && -s "$web_checksum" ]] || {
    echo "Production web bundle or checksum is missing." >&2
    exit 1
  }
  [[ -f "$deploy_dir/compose.production.yaml" && -f "$deploy_dir/infra/production/Caddyfile" ]] || {
    echo "Existing production Compose/Caddy configuration is missing." >&2
    exit 1
  }
  web_root="$deploy_dir/web"
  if [[ -e "$web_root/current" && ! -L "$web_root/current" ]]; then
    echo "Production web/current must be a symlink; refusing to replace it." >&2
    exit 1
  fi
  previous_web_target="$(readlink "$web_root/current" 2>/dev/null || true)"
  rollback_dir="$deploy_dir/.nummivio-web-rollback/${commit_sha}-${run_token}"
  mkdir -p "$rollback_dir"
  cp -p "$deploy_dir/compose.production.yaml" "$rollback_dir/compose.production.yaml"
  cp -p "$deploy_dir/infra/production/Caddyfile" "$rollback_dir/Caddyfile"
fi

tar -tzf "$source_archive" >/dev/null
if [[ "$deploy_web" == "true" ]]; then
  python3 - "$web_archive" "$web_checksum" <<'PY'
from pathlib import PurePosixPath
import hashlib
import sys
import tarfile

archive_path, checksum_path = sys.argv[1:]
expected = open(checksum_path, encoding="utf-8").read().strip()
if len(expected) != 64 or any(char not in "0123456789abcdef" for char in expected):
    raise SystemExit("Invalid web archive checksum.")
digest = hashlib.sha256()
with open(archive_path, "rb") as stream:
    for block in iter(lambda: stream.read(1024 * 1024), b""):
        digest.update(block)
if digest.hexdigest() != expected:
    raise SystemExit("Web archive checksum mismatch.")

total_size = 0
has_index = False
with tarfile.open(archive_path, "r:gz") as bundle:
    members = bundle.getmembers()
    if len(members) > 20000:
        raise SystemExit("Web archive contains too many entries.")
    for member in members:
        path = PurePosixPath(member.name)
        if path.is_absolute() or ".." in path.parts:
            raise SystemExit("Web archive contains an unsafe path.")
        if not (member.isfile() or member.isdir()):
            raise SystemExit("Web archive contains a link or special file.")
        if member.isfile():
            total_size += member.size
            if total_size > 256 * 1024 * 1024:
                raise SystemExit("Web archive exceeds the 256 MiB safety limit.")
            if path.name == "index.html" and path.parent == PurePosixPath("."):
                has_index = True
if not has_index:
    raise SystemExit("Web archive does not contain a root index.html.")
PY
fi

if [[ "$deploy_web" == "true" ]]; then
  mkdir -p "$deploy_dir/web/releases"
fi
tar --no-same-owner --no-same-permissions -xzf "$source_archive" -C "$deploy_dir"
source_applied=true
cd "$deploy_dir"
python3 scripts/production-preflight.py

compose=(
  docker compose
  --env-file "$deploy_dir/.env.production"
  --project-directory "$deploy_dir"
  -f "$deploy_dir/compose.production.yaml"
)
"${compose[@]}" config --quiet
compose_ready=true

backend_container="$("${compose[@]}" ps -q backend)"
[[ -n "$backend_container" ]] || {
  echo "Production backend is not running; refusing to deploy." >&2
  exit 1
}
backend_status="$(docker inspect --format='{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$backend_container")"
[[ "$backend_status" == "healthy" ]] || {
  echo "Production backend is not healthy; refusing to deploy." >&2
  exit 1
}

if [[ "$deploy_backend" == "true" ]]; then
  postgres_container="$("${compose[@]}" ps -q postgres)"
  [[ -n "$postgres_container" ]] || {
    echo "Production PostgreSQL is not running; refusing to deploy." >&2
    exit 1
  }
  postgres_status="$(docker inspect --format='{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$postgres_container")"
  [[ "$postgres_status" == "healthy" ]] || {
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
        backend_deployed=true
        printf 'Backend container for %s is healthy.\n' "$commit_sha"
        break
        ;;
      unhealthy|exited|dead)
        echo "Backend container failed its readiness check; inspect it on the server." >&2
        exit 1
        ;;
    esac
    sleep 5
  done
  [[ "$backend_status" == "healthy" ]] || {
    echo "Backend container did not become healthy within 180 seconds." >&2
    exit 1
  }
fi

if [[ "$deploy_web" == "true" ]]; then
  web_release="releases/${commit_sha}-${run_token}"
  web_release_dir="$deploy_dir/web/$web_release"
  web_stage="$deploy_dir/web/releases/.${commit_sha}-${run_token}.tmp"
  if [[ -e "$web_release_dir" || -e "$web_stage" ]]; then
    echo "A web release directory for this workflow run already exists." >&2
    exit 1
  fi
  mkdir -m 0755 "$web_stage"
  tar --no-same-owner --no-same-permissions -xzf "$web_archive" -C "$web_stage"
  [[ -s "$web_stage/index.html" ]] || {
    echo "Production web bundle is missing index.html." >&2
    exit 1
  }
  chmod -R a+rX,go-w "$web_stage"
  mv "$web_stage" "$web_release_dir"

  web_link="$deploy_dir/web/current.new.$$"
  ln -s "$web_release" "$web_link"
  mv -Tf "$web_link" "$deploy_dir/web/current"

  "${compose[@]}" run --rm --no-deps caddy \
    caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
  caddy_restart_attempted=true
  "${compose[@]}" up -d --no-deps --force-recreate caddy

  api_domain="$(python3 - "$deploy_dir/.env.production" <<'PY'
from pathlib import Path
import sys

for raw_line in Path(sys.argv[1]).read_text(encoding="utf-8").splitlines():
    line = raw_line.strip()
    if not line or line.startswith("#") or "=" not in line:
        continue
    name, value = line.split("=", 1)
    if name.strip() == "API_DOMAIN":
        print(value.strip().strip("\"'"))
        break
PY
)"
  [[ "$api_domain" =~ ^[A-Za-z0-9.-]+$ ]] || {
    echo "API_DOMAIN is missing or invalid." >&2
    exit 1
  }
  python3 - "$api_domain" "$temporary_web_check" <<'PY'
import http.client
import json
import socket
import ssl
import sys

host, output_path = sys.argv[1:]
context = ssl.create_default_context()

class LoopbackHTTPSConnection(http.client.HTTPSConnection):
    def connect(self):
        raw = socket.create_connection(("127.0.0.1", self.port), self.timeout)
        self.sock = self._context.wrap_socket(raw, server_hostname=self.host)

def request(path):
    connection = LoopbackHTTPSConnection(host, port=443, timeout=20, context=context)
    connection.request("GET", path, headers={"Host": host})
    response = connection.getresponse()
    body = response.read(2 * 1024 * 1024)
    content_type = response.getheader("Content-Type", "")
    status = response.status
    connection.close()
    return status, content_type, body

status, _, body = request("/healthz")
try:
    healthy = json.loads(body).get("status") == "UP"
except (UnicodeDecodeError, json.JSONDecodeError):
    healthy = False
if status != 200 or not healthy:
    raise SystemExit("Local HTTPS readiness check failed.")

status, _, _ = request("/api/v1/transactions")
if status not in (401, 403):
    raise SystemExit("Local HTTPS API proxy/auth check failed.")

status, content_type, body = request("/")
if status != 200 or not content_type.lower().startswith("text/html") or b"<html" not in body.lower():
    raise SystemExit("Local HTTPS web-root check failed.")
with open(output_path, "wb") as stream:
    stream.write(body)
PY
  web_deployed=true
  printf 'Same-origin web release for %s is healthy.\n' "$commit_sha"
fi

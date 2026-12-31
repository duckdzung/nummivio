#!/usr/bin/env bash
set -euo pipefail
umask 077

[[ "${REPOSITORY:-}" =~ ^[A-Za-z0-9_-]+/[A-Za-z0-9._-]+$ && "${ARTIFACT_ID:-}" =~ ^[0-9]+$ \
  && "${JAR_SHA256:-}" =~ ^[0-9a-f]{64}$ && "${RELEASE:-}" =~ ^[0-9]+-[0-9]+$ \
  && "${ARTIFACT_TOKEN:-}" =~ ^[A-Za-z0-9_.-]+$ ]] || {
  echo "Invalid release coordinates." >&2
  exit 1
}
artifact_token="$ARTIFACT_TOKEN"
unset ARTIFACT_TOKEN

jar=/opt/nummivio/backend.jar
[[ "$EUID" == 0 && -f "$jar" && ! -L "$jar" ]] || {
  echo "Expected the existing Nummivio JAR and root access." >&2
  exit 1
}

exec 9>/run/lock/nummivio-backend-deploy.lock
flock -n 9 || {
  echo "Another backend deployment is running." >&2
  exit 1
}
unit_command="$(systemctl show --property=ExecStart --value nummivio.service)"
[[ "$unit_command" == *" -jar $jar "* ]] || {
  echo "nummivio.service does not use the expected JAR." >&2
  exit 1
}
pg_isready -q -h /var/run/postgresql -d nummivio

staging="$(mktemp -d /opt/nummivio/.deploy.XXXXXXXX)"
proxy_staging=""
proxy_changed=false
caddyfile=/etc/caddy/Caddyfile
cleanup() {
  status=$?
  if [[ -n "$proxy_staging" ]]; then
    if (( status != 0 )) && [[ "$proxy_changed" == true ]]; then
      if mv -Tf -- "$proxy_staging/original" "$caddyfile"; then
        systemctl restart caddy.service || echo "Caddy did not restart with its previous configuration." >&2
      else
        echo "Could not restore Caddy; inspect $proxy_staging and $caddyfile." >&2
        exit "$status"
      fi
    fi
    rm -f -- "$proxy_staging/original" "$proxy_staging/Caddyfile"
    rmdir -- "$proxy_staging"
  fi
  rm -f -- "$staging/backend.jar" "$staging/artifact.zip"
  rmdir -- "$staging"
  exit "$status"
}
trap cleanup EXIT

# curl drops Authorization when GitHub redirects to a different host.
printf 'Authorization: Bearer %s\n' "$artifact_token" \
  | curl -q --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
      --max-time 120 --header @- "https://api.github.com/repos/$REPOSITORY/actions/artifacts/$ARTIFACT_ID/zip" \
      --output "$staging/artifact.zip"
unset artifact_token
python3 - "$staging/artifact.zip" > "$staging/backend.jar" <<'PY'
import shutil
import sys
import zipfile

with zipfile.ZipFile(sys.argv[1]) as artifact, artifact.open("backend.jar") as jar:
    shutil.copyfileobj(jar, sys.stdout.buffer)
PY
printf '%s  %s\n' "$JAR_SHA256" "$staging/backend.jar" | sha256sum --check --status || {
  echo "Downloaded JAR SHA-256 does not match the tested artifact." >&2
  exit 1
}

chown --reference="$jar" "$staging/backend.jar"
chmod --reference="$jar" "$staging/backend.jar"
mv -T -- "$staging/backend.jar" "$jar"
systemctl restart nummivio.service

for _ in {1..30}; do
  if systemctl is-active --quiet nummivio.service \
    && curl --fail --silent --show-error --max-time 3 \
      http://127.0.0.1:8080/actuator/health/readiness 2>/dev/null \
      | python3 -c 'import json, sys; sys.exit(json.load(sys.stdin).get("status") != "UP")' 2>/dev/null; then
    break
  fi
  sleep 3
done
if ! curl -q --fail --silent --show-error --max-time 3 \
    http://127.0.0.1:8080/.well-known/oauth-protected-resource/mcp >/dev/null; then
  echo "Backend MCP discovery is not ready; inspect the service and Flyway before rolling back." >&2
  exit 1
fi

# Share Caddy's lock with the web deployer; preserve its live static and TLS settings.
exec 8>/run/lock/nummivio-web-deploy.lock
flock -w 60 8
[[ -f "$caddyfile" && ! -L "$caddyfile" ]]
caddy_command="$(systemctl show --property=ExecStart --value caddy.service)"
[[ "$caddy_command" == *" --config $caddyfile "* ]]
if ! grep -Eq '^[[:space:]]*handle @nummivio_mcp \{' "$caddyfile"; then
  proxy_staging="$(mktemp -d /etc/caddy/.nummivio-mcp.XXXXXXXX)"
  cp -p -- "$caddyfile" "$proxy_staging/original"
  cp -p -- "$caddyfile" "$proxy_staging/Caddyfile"
  python3 - "$caddyfile" > "$proxy_staging/Caddyfile" <<'PY'
from pathlib import Path
import re
import sys

config = Path(sys.argv[1]).read_text()
before_api = list(re.finditer(r"(?m)^[ \t]*handle /api/v1/auth/\* \{[ \t]*$", config))
if len(before_api) != 1:
    raise SystemExit("Expected exactly one Nummivio authentication handler in Caddy.")
offset = before_api[0].start()
routes = """ @nummivio_mcp path /mcp /mcp/login /mcp/consent /mcp/connections /oauth2/authorize /oauth2/token /.well-known/oauth-authorization-server /.well-known/oauth-protected-resource/mcp
 handle @nummivio_mcp {
  request_body {
   max_size 256KB
  }
  reverse_proxy 127.0.0.1:8080 {
   header_up X-Real-IP {remote_host}
   header_up -Forwarded
  }
 }
"""
sys.stdout.write(config[:offset] + routes + config[offset:])
PY
  /usr/local/bin/caddy validate --config "$proxy_staging/Caddyfile" --adapter caddyfile
  mv -Tf -- "$proxy_staging/Caddyfile" "$caddyfile"
  proxy_changed=true
  systemctl restart caddy.service
fi

host=nummivio-api.eastasia.cloudapp.azure.com
origin="https://$host"
local_https=(curl -q --silent --show-error --max-time 5 --resolve "$host:443:127.0.0.1")
for _ in {1..12}; do
  if systemctl is-active --quiet nummivio.service && systemctl is-active --quiet caddy.service &&
    "${local_https[@]}" --fail "$origin/healthz" \
      | python3 -c 'import json, sys; sys.exit(json.load(sys.stdin).get("status") != "UP")' &&
    "${local_https[@]}" --fail "$origin/.well-known/oauth-protected-resource/mcp" \
      | python3 -c 'import json, sys; sys.exit(json.load(sys.stdin).get("resource") != sys.argv[1])' "$origin/mcp"; then
    printf 'Backend ready: %s\n' "$RELEASE"
    exit 0
  fi
  sleep 2
done
echo "Caddy did not serve the healthy API and MCP discovery route." >&2
exit 1

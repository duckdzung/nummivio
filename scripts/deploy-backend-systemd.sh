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
cleanup() {
  rm -f -- "$staging/backend.jar" "$staging/artifact.zip"
  rmdir -- "$staging"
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
    printf 'Backend ready: %s\n' "$RELEASE"
    exit 0
  fi
  sleep 3
done
echo "Backend did not become ready; inspect the service and Flyway before rolling back." >&2
exit 1

#!/usr/bin/env bash
set -euo pipefail
umask 077

[[ "$EUID" == 0 && "${REPOSITORY:-}" =~ ^[A-Za-z0-9_-]+/[A-Za-z0-9._-]+$ \
  && "${ARTIFACT_ID:-}" =~ ^[0-9]+$ && "${BUNDLE_SHA256:-}" =~ ^[0-9a-f]{64}$ \
  && "${RELEASE:-}" =~ ^[0-9]+-[0-9]+$ && "${ARTIFACT_TOKEN:-}" =~ ^[A-Za-z0-9_.-]+$ ]] || {
  echo "Expected root access and valid web release coordinates." >&2
  exit 1
}
artifact_token="$ARTIFACT_TOKEN"
unset ARTIFACT_TOKEN

web_root=/srv/nummivio-web
caddyfile=/etc/caddy/Caddyfile
host=nummivio-api.eastasia.cloudapp.azure.com
origin="https://$host"
local_https=(curl -q --silent --show-error --max-time 5 --resolve "$host:443:127.0.0.1")

exec 9>/run/lock/nummivio-web-deploy.lock
flock -n 9
[[ -f "$caddyfile" && ! -L "$caddyfile" ]]
unit_command="$(systemctl show --property=ExecStart --value caddy.service)"
[[ "$unit_command" == *" --config $caddyfile "* ]]

api_ready() {
  "${local_https[@]}" --fail "$origin/healthz" \
    | python3 -c 'import json, sys; sys.exit(json.load(sys.stdin).get("status") != "UP")' &&
    [[ "$("${local_https[@]}" -o /dev/null -w '%{http_code}' "$origin/api/v1/transactions")" == 401 ]]
}

api_ready || { echo "Production API is not ready before web deployment." >&2; exit 1; }
install -d -m 0755 "$web_root/releases"
previous=""
if [[ -L "$web_root/current" ]]; then
  previous="$(readlink "$web_root/current")"
  [[ "$previous" =~ ^releases/[0-9]+-[0-9]+$ && -s "$web_root/$previous/index.html" ]]
else
  [[ ! -e "$web_root/current" ]]
fi
target="releases/$RELEASE"
[[ ! -e "$web_root/$target" && ! -L "$web_root/$target" ]]

staging="$(mktemp -d "$web_root/.deploy.XXXXXXXX")"
config_staging=""
config_changed=false
link_changed=false
cleanup() {
  status=$?
  preserve_config_staging=false
  if (( status != 0 )); then
    if [[ "$link_changed" == true ]]; then
      if [[ -n "$previous" ]]; then
        ln -s -- "$previous" "$staging/rollback" &&
          mv -Tf -- "$staging/rollback" "$web_root/current" ||
          echo "Could not restore the previous web release link." >&2
      else
        rm -f -- "$web_root/current"
      fi
    fi
    if [[ "$config_changed" == true ]]; then
      if mv -Tf -- "$config_staging/original" "$caddyfile"; then
        systemctl restart caddy.service || echo "Caddy did not restart with its restored configuration." >&2
      else
        preserve_config_staging=true
        echo "Could not restore Caddy; inspect $config_staging and $caddyfile." >&2
      fi
    fi
  fi
  rm -rf -- "$staging"
  if [[ -n "$config_staging" && "$preserve_config_staging" == false ]]; then
    rm -rf -- "$config_staging"
  fi
  exit "$status"
}
trap cleanup EXIT

printf 'Authorization: Bearer %s\n' "$artifact_token" \
  | curl -q --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
      --max-time 120 --max-filesize 268435456 --header @- \
      "https://api.github.com/repos/$REPOSITORY/actions/artifacts/$ARTIFACT_ID/zip" \
      --output "$staging/artifact.zip"
unset artifact_token
python3 - "$staging/artifact.zip" > "$staging/web.tar.gz" <<'PY'
import shutil
import sys
import zipfile

with zipfile.ZipFile(sys.argv[1]) as artifact:
    entry = artifact.getinfo("nummivio-web.tar.gz")
    if entry.file_size > 256 * 1024 * 1024:
        raise SystemExit("Web bundle exceeds the 256 MiB safety limit.")
    with artifact.open(entry) as bundle:
        shutil.copyfileobj(bundle, sys.stdout.buffer)
PY
printf '%s  %s\n' "$BUNDLE_SHA256" "$staging/web.tar.gz" | sha256sum --check --status
python3 - "$staging/web.tar.gz" "$staging/site" <<'PY'
from pathlib import PurePosixPath
import sys
import tarfile

archive, destination = sys.argv[1:]
with tarfile.open(archive, "r:gz") as bundle:
    size = 0
    for count, entry in enumerate(bundle, 1):
        path = PurePosixPath(entry.name)
        size += entry.size
        if (count > 20000 or size > 256 * 1024 * 1024 or path.is_absolute()
                or ".." in path.parts or not (entry.isfile() or entry.isdir())):
            raise SystemExit("Web bundle contains an unsafe entry or exceeds its size limit.")
    bundle.extractall(destination, filter="data")
PY
test -s "$staging/site/index.html"
printf '%s\n' "$RELEASE" > "$staging/site/nummivio-release.txt"
chmod -R u=rwX,go=rX "$staging/site"

# Install only the static fallback; preserve the live Caddy API and TLS settings.
if ! grep -Fxq $'\t\troot * /srv/nummivio-web/current' "$caddyfile"; then
  config_staging="$(mktemp -d /etc/caddy/.nummivio-web.XXXXXXXX)"
  cp -p -- "$caddyfile" "$config_staging/original"
  cp -p -- "$caddyfile" "$config_staging/Caddyfile"
  python3 - "$caddyfile" > "$config_staging/Caddyfile" <<'PY'
from pathlib import Path
import re
import sys

config = Path(sys.argv[1]).read_text()
config, count = re.subn(
    r"(?m)^[ \t]*handle[ \t]+\{[ \t]*\n[ \t]*respond[ \t]+404[ \t]*\n[ \t]*\}[ \t]*$",
    "\thandle {\n\t\troot * /srv/nummivio-web/current\n\t\tfile_server\n\t}",
    config,
)
if count != 1:
    raise SystemExit("The existing Caddyfile does not have exactly one default 404 handler.")
sys.stdout.write(config)
PY
  /usr/local/bin/caddy validate --config "$config_staging/Caddyfile" --adapter caddyfile
fi

mv -T -- "$staging/site" "$web_root/$target"
ln -s -- "$target" "$staging/current"
mv -Tf -- "$staging/current" "$web_root/current"
link_changed=true
if [[ -n "$config_staging" ]]; then
  mv -Tf -- "$config_staging/Caddyfile" "$caddyfile"
  config_changed=true
  systemctl restart caddy.service
fi

for _ in {1..12}; do
  if systemctl is-active --quiet caddy.service && api_ready &&
    [[ "$("${local_https[@]}" --fail "$origin/nummivio-release.txt")" == "$RELEASE" ]] &&
    "${local_https[@]}" --fail "$origin/" | cmp -s - "$web_root/$target/index.html"; then
    for old in "$web_root"/releases/*; do
      name="${old##*/}"
      if [[ "$name" =~ ^[0-9]+-[0-9]+$ && "releases/$name" != "$target" && "releases/$name" != "$previous" ]]; then
        rm -rf -- "$old" || echo "Could not remove superseded web release $name." >&2
      fi
    done
    printf 'Web ready: %s\n' "$RELEASE"
    exit 0
  fi
  sleep 2
done
echo "Caddy did not serve the new web release and healthy API; restoring the previous state." >&2
exit 1

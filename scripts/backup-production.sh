#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
: "${AGE_RECIPIENT:?Export public age recipient; private key must stay off server}"
[[ "$AGE_RECIPIENT" == age1* ]] || { echo "Expect age public recipient" >&2; exit 1; }
command -v age >/dev/null
install -d -m 700 backups
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
dest="backups/nummivio-$stamp.pgdump.age"
tmp="$(mktemp backups/.nummivio.XXXXXX)"
trap 'rm -f "$tmp"' EXIT
docker compose --env-file .env.production -f compose.production.yaml exec -T postgres \
  pg_dump --format=custom --no-owner -U nummivio -d nummivio | age -r "$AGE_RECIPIENT" > "$tmp"
test -s "$tmp"
if [ -e "$dest" ]; then echo "Backup destination already exists" >&2; exit 1; fi
mv "$tmp" "$dest"
sha256sum "$dest" > "$dest.sha256"
printf 'Encrypted backup ready: %s\n' "$dest"

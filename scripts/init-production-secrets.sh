#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
install -d -m 700 secrets
for name in db_password jwt_secret invite_code; do
  if [ ! -e "secrets/$name" ]; then
    # noclobber: never rotate an existing secret on a repeated run.
    (set -C; openssl rand -hex 32 | tr -d '\n' > "secrets/$name")
  fi
done
if [ ! -e secrets/smtp_password ]; then (set -C; : > secrets/smtp_password); fi
# Directory is private. Files need to be readable by nonroot container UIDs for local Compose bind mounts.
chmod 700 secrets
chmod 444 secrets/{db_password,jwt_secret,invite_code,smtp_password}
printf 'Secrets prepared. No values printed. Keep a secure offline copy of the signing/backup material.\n'

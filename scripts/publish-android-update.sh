#!/usr/bin/env bash
# Root-only publisher: manual verified directory or trusted CI artifact.
set -euo pipefail
umask 077
[[ "$EUID" == 0 ]] || { echo "Root required." >&2; exit 1; }
destination=/var/lib/nummivio-updates/android
exec 9>/run/lock/nummivio-android-update.lock
flock -w 60 9
staging="$(mktemp -d /tmp/nummivio-android-update.XXXXXXXX)"
trap 'rm -rf -- "$staging"' EXIT

if [[ $# == 1 ]]; then
  src="$(realpath "$1")"
elif [[ $# == 0 ]]; then
  [[ "${REPOSITORY:-}" =~ ^[A-Za-z0-9_-]+/[A-Za-z0-9._-]+$ &&
     "${ARTIFACT_ID:-}" =~ ^[0-9]+$ &&
     "${APK_SHA:-}" =~ ^[0-9a-f]{64}$ &&
     "${MANIFEST_SHA:-}" =~ ^[0-9a-f]{64}$ &&
     "${VERSION_CODE:-}" =~ ^[1-9][0-9]{0,9}$ &&
     "${VERSION_TAG:-}" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ &&
     "${ARTIFACT_TOKEN:-}" =~ ^[A-Za-z0-9_.-]+$ ]] || { echo "Invalid CI artifact coordinates." >&2; exit 1; }
  token="$ARTIFACT_TOKEN"
  unset ARTIFACT_TOKEN
  printf 'Authorization: Bearer %s\n' "$token" |
    curl -q --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
      --max-time 180 --max-filesize 105000000 --header @- \
      "https://api.github.com/repos/$REPOSITORY/actions/artifacts/$ARTIFACT_ID/zip" \
      --output "$staging/artifact.zip"
  unset token
  python3 - "$staging" <<'EXTRACT'
from pathlib import Path
import shutil, sys, zipfile
root = Path(sys.argv[1])
with zipfile.ZipFile(root / "artifact.zip") as archive:
    for name, cap in (("nummivio.apk", 100_000_000), ("latest.properties", 1024)):
        entries = [x for x in archive.infolist() if x.filename == name]
        if len(entries) != 1 or not 0 < entries[0].file_size <= cap:
            raise ValueError("Missing, duplicated or oversized update asset")
        with archive.open(entries[0]) as src, (root / name).open("xb") as dst:
            shutil.copyfileobj(src, dst)
EXTRACT
  src="$staging"
  printf '%s  %s\n' "$APK_SHA" "$src/nummivio.apk" | sha256sum --check --status
  printf '%s  %s\n' "$MANIFEST_SHA" "$src/latest.properties" | sha256sum --check --status
else
  echo "Usage: sudo $0 [verified-release-directory]" >&2
  exit 2
fi

systemctl is-active --quiet nummivio.service
service_user="$(systemctl show --property=User --value nummivio.service)"
[[ -n "$service_user" && "$service_user" != root ]] || { echo "Expected unprivileged backend service." >&2; exit 1; }
# Never follow a symlink or loosen ownership of any existing data directory.
for dir in /var/lib/nummivio-updates "$destination"; do
  [[ ! -L "$dir" ]]
  if [[ ! -e "$dir" ]]; then install -d -m 0755 "$dir"; fi
  [[ -d "$dir" && "$(stat -c %u "$dir")" == 0 ]]
  if runuser -u "$service_user" -- test -w "$dir"; then
    echo "Backend must not have write access to update path: $dir" >&2
    exit 1
  fi
  runuser -u "$service_user" -- test -x "$dir"
done

python3 - "$src" "$destination" "${VERSION_CODE:-}" "${VERSION_TAG:-}" <<'PUBLISH'
import hashlib, os, pathlib, re, shutil, sys, tempfile
src, dest = map(pathlib.Path, sys.argv[1:3])
expected_code, expected_tag = sys.argv[3:5]

def require(condition, message):
    if not condition:
        raise ValueError(message)

def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()

def manifest(path):
    require(path.is_file() and not path.is_symlink() and 0 < path.stat().st_size <= 1024,
            "Invalid manifest file")
    pairs = [line.split("=", 1) for line in path.read_text().splitlines()]
    data = dict(pairs)
    require(len(pairs) == len(data) == 4 and set(data) == {"versionCode", "versionName", "size", "sha256"},
            "Unexpected manifest fields")
    code, name, size, sha = (data[k] for k in ("versionCode", "versionName", "size", "sha256"))
    require(bool(re.fullmatch(r"[1-9][0-9]{0,9}", code)) and int(code) <= 2100000000, "Invalid versionCode")
    require(bool(re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", name)), "Invalid versionName")
    require(bool(re.fullmatch(r"[1-9][0-9]{0,8}", size)) and int(size) <= 100000000, "Invalid APK size")
    require(bool(re.fullmatch(r"[a-f0-9]{64}", sha)), "Invalid checksum")
    return data

def check_apk(path, data):
    require(path.is_file() and not path.is_symlink() and path.stat().st_size == int(data["size"])
            and digest(path) == data["sha256"], "APK checksum/size mismatch")

def sync_directory(path):
    fd = os.open(path, os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)

data = manifest(src / "latest.properties")
code = data["versionCode"]
require(not expected_code or code == expected_code, "Unexpected CI version code")
require(not expected_tag or "v" + data["versionName"] == expected_tag, "Unexpected CI version name")
apk = src / "nummivio.apk"
check_apk(apk, data)
require(dest.is_dir() and not dest.is_symlink(), "Unsafe update directory")
pointer = dest / "latest.properties"
if pointer.exists() or pointer.is_symlink():
    previous = manifest(pointer)
    require(int(code) >= int(previous["versionCode"]), "Refusing to roll back update channel")
    if code == previous["versionCode"]:
        require(previous == data, "Cannot replace a published build with different bytes")
        require(not (dest / code).is_symlink(), "Unsafe release directory")
        check_apk(dest / code / "nummivio.apk", data)
        print("Android update ready: " + code)
        sys.exit(0)

target = dest / code
require(not target.is_symlink(), "Unsafe release directory")
with tempfile.TemporaryDirectory(dir=dest) as temp:
    temp = pathlib.Path(temp)
    if target.exists():
        # Recover an interrupted publication only if the existing bytes match.
        require(target.is_dir(), "Version path is not a directory")
        check_apk(target / "nummivio.apk", data)
    else:
        stage = temp / code
        stage.mkdir(mode=0o755)
        stage.chmod(0o755)
        with apk.open("rb") as source, (stage / "nummivio.apk").open("xb") as output:
            shutil.copyfileobj(source, output)
            output.flush()
            os.fsync(output.fileno())
        (stage / "nummivio.apk").chmod(0o644)
        sync_directory(stage)
        os.rename(stage, target)
        sync_directory(dest)
    pending = temp / "latest.properties"
    with pending.open("x") as output:
        output.write("".join(f"{key}={data[key]}\n" for key in ("versionCode", "versionName", "size", "sha256")))
        output.flush()
        os.fsync(output.fileno())
    pending.chmod(0o644)
    os.replace(pending, pointer)
    sync_directory(dest)
print("Android update ready: " + code)
PUBLISH

code="$(sed -n 's/^versionCode=//p' "$destination/latest.properties")"
runuser -u "$service_user" -- test -r "$destination/latest.properties"
runuser -u "$service_user" -- test -r "$destination/$code/nummivio.apk"
for path in "$destination/$code" "$destination/$code/nummivio.apk" "$destination/latest.properties"; do
  if runuser -u "$service_user" -- test -w "$path"; then
    echo "Backend must not have write access to published asset." >&2; exit 1
  fi
done
host=nummivio-api.eastasia.cloudapp.azure.com
origin="https://$host"
local_https=(curl -q --silent --show-error --max-time 5 --resolve "$host:443:127.0.0.1")
"${local_https[@]}" --fail "$origin/healthz" | python3 -c 'import json, sys; sys.exit(json.load(sys.stdin).get("status") != "UP")'
for path in /api/v1/app-updates/android "/api/v1/app-updates/android/$code/apk"; do
  [[ "$("${local_https[@]}" -o /dev/null -w '%{http_code}' "$origin$path")" == 401 ]]
done
echo "Android update verified: $code"

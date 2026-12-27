#!/usr/bin/env bash
# Run on the server as root after securely transferring a CI-verified release directory.
# Only the release operator may write to the destination. Backend process has read-only access.
set -euo pipefail
[[ $# == 1 && $(id -u) == 0 ]] || { echo "Usage: sudo $0 <verified-release-directory>" >&2; exit 2; }
src="$(realpath "$1")"
destination=/var/lib/nummivio/updates/android
[[ -f "$src/nummivio.apk" && -f "$src/latest.properties" ]]
python3 - "$src" "$destination" <<'PY'
import hashlib, os, pathlib, re, shutil, sys, tempfile
src, dest = map(pathlib.Path, sys.argv[1:])
data = dict(line.split("=", 1) for line in (src / "latest.properties").read_text().splitlines())
code, name, size, sha = data["versionCode"], data["versionName"], data["size"], data["sha256"]
assert re.fullmatch(r"[1-9][0-9]{0,9}", code) and 0 < int(code) <= 2100000000
assert re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", name)
assert re.fullmatch(r"[1-9][0-9]{0,8}", size) and 0 < int(size) <= 100000000
assert re.fullmatch(r"[a-f0-9]{64}", sha)
apk = src / "nummivio.apk"
assert apk.stat().st_size == int(size)
with apk.open("rb") as f:
    assert hashlib.file_digest(f, "sha256").hexdigest() == sha
dest.mkdir(parents=True, exist_ok=True, mode=0o755)
# Never replace a previously published version, or roll back the update pointer.
pointer = dest / "latest.properties"
if pointer.exists():
    old_code = int(dict(line.split("=", 1) for line in pointer.read_text().splitlines())["versionCode"])
    assert int(code) > old_code, "release version must increase"
target = dest / code
assert not target.exists(), "version directory already exists"
with tempfile.TemporaryDirectory(dir=dest) as temp:
    stage = pathlib.Path(temp) / code
    stage.mkdir(mode=0o755)
    shutil.copyfile(apk, stage / "nummivio.apk")
    os.chmod(stage / "nummivio.apk", 0o644)
    os.rename(stage, target)
    pending = pathlib.Path(temp) / "latest.properties"
    pending.write_text(f"versionCode={code}\nversionName={name}\nsize={size}\nsha256={sha}\n")
    os.chmod(pending, 0o644)
    os.replace(pending, pointer)
print("Published verified release", code)
PY

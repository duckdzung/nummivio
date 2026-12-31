#!/usr/bin/env python3
"""Prepare a version release only from successful, exact-SHA main builds."""
import argparse
import hashlib
import json
import plistlib
import re
import shutil
import subprocess
import time
import zipfile
from pathlib import Path

PACKAGE = "app.nummivio.mobile"
# Public fingerprint of the existing owner-managed production certificate.
SIGNER = "881c83478f764bbe381231cd65964a0771d193369fddf8492a82c5d7d2bd54e8"
SEMVER = re.compile(r"v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)")
BUILDS = {
    "android": ("android-production.yml", "nummivio-production-android-"),
    "ios": ("ios-production.yml", "nummivio-ios-device-unsigned-"),
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def version_for(tag, config):
    require(SEMVER.fullmatch(tag), "Expected a stable tag vX.Y.Z")
    require(config["expo"]["version"] == tag[1:], "Tag must match mobile/app.json version")
    return tag[1:]


def gh_json(path):
    return json.loads(subprocess.check_output(["gh", "api", path], text=True))


def successful_runs(repo, sha, workflow):
    runs = gh_json(
        f"repos/{repo}/actions/workflows/{workflow}/runs"
        f"?branch=main&head_sha={sha}&per_page=30"
    )["workflow_runs"]
    for run in runs:
        if (run["head_sha"] != sha or run["head_branch"] != "main"
                or run["event"] not in ("push", "workflow_dispatch")
                or run["conclusion"] != "success"):
            continue
        yield run


def find_artifact(repo, sha, workflow, prefix):
    for run in successful_runs(repo, sha, workflow):
        artifacts = gh_json(f"repos/{repo}/actions/runs/{run['id']}/artifacts?per_page=100")["artifacts"]
        matches = [a for a in artifacts if not a["expired"]
                   and re.fullmatch(re.escape(prefix) + r"[0-9]+", a["name"])]
        if len(matches) == 1:
            return run["id"], matches[0]["name"]
    return None


def wait_for_builds(repo, sha, wait_minutes=55):
    deadline = time.monotonic() + wait_minutes * 60
    found = {}
    ci_passed = False
    while True:
        if not ci_passed:
            ci_passed = next(successful_runs(repo, sha, "ci.yml"), None) is not None
        for platform, (workflow, prefix) in BUILDS.items():
            if platform not in found:
                result = find_artifact(repo, sha, workflow, prefix)
                if result:
                    found[platform] = result
                    print(f"{platform}: trusted main run {result[0]}, {result[1]}", flush=True)
        if len(found) == len(BUILDS) and ci_passed:
            return found
        if time.monotonic() >= deadline:
            raise ValueError("Missing successful main CI or unexpired native builds for this exact commit. "
                             "Run the required native workflows on main at this SHA and rerun.")
        print("Waiting for exact-commit main build artifacts...", flush=True)
        time.sleep(60)


def digest(path):
    result = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            result.update(chunk)
    return result.hexdigest()


def verify_checksum(directory, name):
    path = directory / name
    require(path.is_file() and path.stat().st_size > 0, f"Missing {name}")
    expected = (directory / "SHA256SUMS").read_text().split()
    require(len(expected) == 2 and expected[1] == name and expected[0] == digest(path),
            f"Checksum mismatch: {name}")
    return expected[0]


def validate_android(directory, version, name):
    sha = verify_checksum(directory, "nummivio.apk")
    info = (directory / "apk-info.txt").read_text()
    code = name.rsplit("-", 1)[1]
    require(f"package: name='{PACKAGE}'" in info, "Unexpected Android package")
    require(f"versionName='{version}'" in info, "APK version does not match tag")
    require(f"versionCode='{code}'" in info, "APK build code does not match artifact")
    signer = (directory / "signer.txt").read_text()
    require(re.search(r"(?m)^Signer #1 certificate SHA-256 digest: " + SIGNER + r"$", signer),
            "Unexpected Android signer")
    props = dict(line.split("=", 1) for line in (directory / "latest.properties").read_text().splitlines())
    require(props == {"versionCode": code, "versionName": version,
                      "size": str((directory / "nummivio.apk").stat().st_size), "sha256": sha},
            "Android updater metadata does not match APK")


def validate_ios(directory, version, name):
    verify_checksum(directory, "nummivio-device-unsigned.ipa")
    with zipfile.ZipFile(directory / "nummivio-device-unsigned.ipa") as ipa:
        info = plistlib.loads(ipa.read("Payload/Nummivio.app/Info.plist"))
        require(info["CFBundleIdentifier"] == PACKAGE, "Unexpected iOS bundle identifier")
        require(info["CFBundleShortVersionString"] == version, "IPA version does not match tag")
        require(info["CFBundleVersion"] == name.rsplit("-", 1)[1], "IPA build does not match artifact")
        require("iPhoneOS" in info["CFBundleSupportedPlatforms"], "IPA is not a device build")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo", required=True)
    parser.add_argument("--sha", required=True)
    parser.add_argument("--tag", required=True)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    require(re.fullmatch(r"[0-9a-f]{40}", args.sha), "Expected a full commit SHA")
    version = version_for(args.tag, json.loads(Path("mobile/app.json").read_text()))
    builds = wait_for_builds(args.repo, args.sha)
    args.output.mkdir(parents=True, exist_ok=False)
    for platform, (run_id, name) in builds.items():
        directory = args.output / platform
        subprocess.run(["gh", "run", "download", str(run_id), "--repo", args.repo,
                        "--name", name, "--dir", str(directory)], check=True)
        if platform == "android":
            validate_android(directory, version, name)
        else:
            validate_ios(directory, version, name)
    # Name checksum/metadata assets distinctly so both can be attached to one release.
    for platform, filenames in {
        "android": ("nummivio.apk", "SHA256SUMS", "signer.txt", "apk-info.txt", "latest.properties"),
        "ios": ("nummivio-device-unsigned.ipa", "SHA256SUMS", "INSTALL-NOTE.txt", "device-build-info.txt"),
    }.items():
        for filename in filenames:
            dest = f"{platform}-SHA256SUMS" if filename == "SHA256SUMS" else filename
            shutil.copyfile(args.output / platform / filename, args.output / dest)
        shutil.rmtree(args.output / platform)
    print(f"Verified Android and unsigned iPhone artifacts for {args.tag} at {args.sha}")


if __name__ == "__main__":
    main()

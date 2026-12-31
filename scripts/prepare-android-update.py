#!/usr/bin/env python3
"""Select Android assets from the successful official release workflow, not main builds."""
import argparse
import hashlib
import importlib.util
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

spec = importlib.util.spec_from_file_location("version_release", Path(__file__).with_name("prepare-version-release.py"))
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)

def gh(path):
    return json.loads(subprocess.check_output(["gh", "api", path], text=True))

def require(condition, message):
    if not condition:
        raise ValueError(message)

def trusted_run(run, repo, workflow_id, tag, sha):
    return (run["workflow_id"] == workflow_id and run["event"] == "push"
            and run["head_branch"] == tag and run["head_sha"] == sha
            and run["conclusion"] == "success"
            and run["head_repository"]["full_name"] == repo
            and run["repository"]["full_name"] == repo)

def prepare(repo, tag, run_id, out):
    require(bool(re.fullmatch(r"[A-Za-z0-9_-]+/[A-Za-z0-9._-]+", repo)), "Invalid repo")
    require(bool(release.SEMVER.fullmatch(tag)), "Expected a stable release tag")
    sha = gh(f"repos/{repo}/commits/{tag}")["sha"]
    require(bool(re.fullmatch(r"[0-9a-f]{40}", sha)), "Invalid tag commit")
    workflow_id = gh(f"repos/{repo}/actions/workflows/version-release.yml")["id"]
    if run_id:
        runs = [gh(f"repos/{repo}/actions/runs/{run_id}")]
    else:
        runs = gh(f"repos/{repo}/actions/workflows/version-release.yml/runs?head_sha={sha}&event=push&per_page=100")["workflow_runs"]
    matches = [r for r in runs if trusted_run(r, repo, workflow_id, tag, sha)]
    require(matches, "No successful official release workflow for the exact tag")
    published = gh(f"repos/{repo}/releases/tags/{tag}")
    require(published["tag_name"] == tag and not published["draft"] and not published["prerelease"],
            "Expected a published stable release")
    require(gh(f"repos/{repo}/releases/latest")["tag_name"] == tag, "Not the latest official release")
    assets = {x["name"]: x for x in published["assets"]}
    run = matches[0]
    artifacts = gh(f"repos/{repo}/actions/runs/{run['id']}/artifacts?per_page=100")["artifacts"]
    require(sum(a["name"] == "verified-version-assets" and not a["expired"] for a in artifacts) == 1,
            "Exact verified release artifact is unavailable")
    downloads = out.parent / "verified-version-assets"
    subprocess.run(["gh", "run", "download", str(run["id"]), "--repo", repo,
                    "--name", "verified-version-assets", "--dir", str(downloads)], check=True, stdout=sys.stderr)
    for name in ("nummivio.apk", "latest.properties", "android-SHA256SUMS", "apk-info.txt", "signer.txt"):
        file = downloads / name
        asset = assets[name]
        require(file.is_file() and file.stat().st_size == asset["size"]
                and asset.get("digest") == "sha256:" + release.digest(file),
                f"Published release asset is not identical to the verified build: {name}")
    props = dict(x.split("=", 1) for x in (downloads / "latest.properties").read_text().splitlines())
    code = props["versionCode"]
    require(bool(re.fullmatch(r"[1-9][0-9]{0,9}", code)) and int(code) <= 2100000000, "Invalid versionCode")
    # Re-run existing APK metadata/signature/checksum verification.
    shutil.copyfile(downloads / "android-SHA256SUMS", downloads / "SHA256SUMS")
    release.validate_android(downloads, tag[1:], "nummivio-production-android-" + code)
    require(0 < int(props["size"]) <= 100000000, "APK size outside supported range")
    out.mkdir(parents=True, exist_ok=False)
    for name in ("nummivio.apk", "latest.properties"):
        shutil.copyfile(downloads / name, out / name)
    return {"tag": tag, "sha": sha, "code": code, "apk_sha": props["sha256"],
            "manifest_sha": release.digest(out / "latest.properties"), "size": props["size"]}

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--repo", required=True)
    p.add_argument("--tag", required=True)
    p.add_argument("--run-id", type=int)
    p.add_argument("--output", type=Path, required=True)
    a = p.parse_args()
    result = prepare(a.repo, a.tag, a.run_id, a.output)
    print(json.dumps(result))

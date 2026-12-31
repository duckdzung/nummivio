#!/usr/bin/env python3
"""Offline fixtures for the release gates; never contact GitHub or publish."""
import hashlib
import importlib.util
import plistlib
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("release", Path(__file__).with_name("prepare-version-release.py"))
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)


class ReleaseTests(unittest.TestCase):
    def test_tag_validation(self):
        config = {"expo": {"version": "0.1.19"}}
        self.assertEqual(release.version_for("v0.1.19", config), "0.1.19")
        for tag in ("android-100010", "v0.1.18", "v0.01.19", "v0.1.19-beta", "v0.1"):
            with self.subTest(tag=tag), self.assertRaises(ValueError):
                release.version_for(tag, config)

    def test_artifact_selection(self):
        sha = "a" * 40
        good = dict(id=42, head_sha=sha, head_branch="main", conclusion="success", event="push")
        runs = {"workflow_runs": [
            dict(good, id=1, head_sha="b" * 40),
            dict(good, id=2, head_branch="feature"),
            dict(good, id=3, event="pull_request"),
            dict(good, id=4, conclusion="failure"),
            dict(good, id=5), good,
        ]}
        expired = {"artifacts": [{"expired": True, "name": "nummivio-production-android-100010"}]}
        available = {"artifacts": [{"expired": False, "name": "nummivio-production-android-100011"}]}
        with patch.object(release, "gh_json", side_effect=[runs, expired, available]) as gh:
            self.assertEqual(release.find_artifact("owner/repo", sha, "android-production.yml",
                                                   "nummivio-production-android-"),
                             (42, "nummivio-production-android-100011"))
            self.assertEqual(gh.call_count, 3)

    def test_android_checks(self):
        with tempfile.TemporaryDirectory() as tmp:
            d = Path(tmp)
            apk = b"fixture only"
            sha = hashlib.sha256(apk).hexdigest()
            (d / "nummivio.apk").write_bytes(apk)
            (d / "SHA256SUMS").write_text(f"{sha}  nummivio.apk\n")
            (d / "apk-info.txt").write_text("package: name='app.nummivio.mobile' versionCode='100011' versionName='0.1.19'\n")
            (d / "signer.txt").write_text(f"Signer #1 certificate SHA-256 digest: {release.SIGNER}\n")
            (d / "latest.properties").write_text(f"versionCode=100011\nversionName=0.1.19\nsize={len(apk)}\nsha256={sha}\n")
            release.validate_android(d, "0.1.19", "nummivio-production-android-100011")
            with self.assertRaises(ValueError):
                release.validate_android(d, "0.1.20", "nummivio-production-android-100011")
            (d / "signer.txt").write_text("Signer #1 certificate SHA-256 digest: " + "0" * 64)
            with self.assertRaises(ValueError):
                release.validate_android(d, "0.1.19", "nummivio-production-android-100011")
            (d / "signer.txt").write_text(f"Signer #1 certificate SHA-256 digest: {release.SIGNER}\n")
            (d / "latest.properties").write_text("versionCode=1\n")
            with self.assertRaises(ValueError):
                release.validate_android(d, "0.1.19", "nummivio-production-android-100011")
            (d / "nummivio.apk").write_bytes(b"wrong")
            with self.assertRaises(ValueError):
                release.validate_android(d, "0.1.19", "nummivio-production-android-100011")

    def test_ios_checks(self):
        with tempfile.TemporaryDirectory() as tmp:
            d = Path(tmp)
            ipa = d / "nummivio-device-unsigned.ipa"
            info = {"CFBundleIdentifier": release.PACKAGE, "CFBundleShortVersionString": "0.1.19",
                    "CFBundleVersion": "100011", "CFBundleSupportedPlatforms": ["iPhoneOS"]}
            with zipfile.ZipFile(ipa, "w") as archive:
                archive.writestr("Payload/Nummivio.app/Info.plist", plistlib.dumps(info))
            (d / "SHA256SUMS").write_text(f"{release.digest(ipa)}  {ipa.name}\n")
            release.validate_ios(d, "0.1.19", "nummivio-ios-device-unsigned-100011")
            with self.assertRaises(ValueError):
                release.validate_ios(d, "0.1.19", "nummivio-ios-device-unsigned-100012")
            with self.assertRaises(ValueError):
                release.validate_ios(d, "0.1.20", "nummivio-ios-device-unsigned-100011")


if __name__ == "__main__":
    unittest.main()

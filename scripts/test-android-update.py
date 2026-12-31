#!/usr/bin/env python3
"""Isolated publisher tests; never touch production paths or request credentials."""
import hashlib
import importlib.util
import pathlib
import subprocess
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("prepare_update", ROOT / "prepare-android-update.py")
prepare = importlib.util.module_from_spec(spec)
spec.loader.exec_module(prepare)

PUBLISH = (ROOT / "publish-android-update.sh").read_text().split("<<'PUBLISH'\n", 1)[1].split("\nPUBLISH\n", 1)[0]

class PublisherTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = pathlib.Path(self.tmp.name)
        self.src = self.root / "src"
        self.dest = self.root / "dest"
        self.src.mkdir()
        self.dest.mkdir()

    def manifest(self, code=100017, version="0.1.19", apk=b"fake apk fixture"):
        (self.src / "nummivio.apk").write_bytes(apk)
        content = f"versionCode={code}\nversionName={version}\nsize={len(apk)}\nsha256={hashlib.sha256(apk).hexdigest()}\n"
        (self.src / "latest.properties").write_text(content)
        return content

    def publish(self, expected_code="", expected_tag="", success=True):
        result = subprocess.run([sys.executable, "-", str(self.src), str(self.dest), expected_code, expected_tag],
                                input=PUBLISH, text=True, capture_output=True)
        self.assertEqual(result.returncode == 0, success, result.stderr)
        return result

    def test_publish_and_idempotent_retry(self):
        content = self.manifest()
        self.assertIn("Android update ready: 100017", self.publish("100017", "v0.1.19").stdout)
        self.assertEqual((self.dest / "latest.properties").read_text(), content)
        self.assertEqual((self.dest / "100017/nummivio.apk").read_bytes(), b"fake apk fixture")
        self.publish("100017", "v0.1.19")
        self.manifest(100018, "0.1.20", b"new fixture")
        self.publish("100018", "v0.1.20")
        self.assertTrue((self.dest / "100017/nummivio.apk").exists())
        self.manifest()
        self.publish(success=False)
        self.assertIn("versionCode=100018", (self.dest / "latest.properties").read_text())

    def test_mismatch_does_not_publish(self):
        self.manifest()
        self.publish("100018", "v0.1.19", success=False)
        self.publish("100017", "v0.1.20", success=False)
        (self.src / "nummivio.apk").write_bytes(b"tampered")
        self.publish(success=False)
        self.assertFalse((self.dest / "latest.properties").exists())

    def test_published_code_cannot_be_replaced(self):
        content = self.manifest()
        self.publish()
        self.manifest(apk=b"different bytes")
        self.publish(success=False)
        self.assertEqual((self.dest / "latest.properties").read_text(), content)

    def test_interruption_after_version_directory_move(self):
        self.manifest()
        version = self.dest / "100017"
        version.mkdir()
        (version / "nummivio.apk").write_bytes(b"fake apk fixture")
        self.publish()
        self.assertTrue((self.dest / "latest.properties").is_file())

    def test_reject_symlink_and_bad_manifest(self):
        self.manifest()
        (self.dest / "100017").symlink_to(self.src, target_is_directory=True)
        self.publish(success=False)
        (self.dest / "100017").unlink()
        with (self.src / "latest.properties").open("a") as f:
            f.write("versionCode=100019\n")
        self.publish(success=False)
        self.assertFalse((self.dest / "latest.properties").exists())

class ProvenanceTests(unittest.TestCase):
    def test_backend_and_publisher_share_root_owned_store(self):
        store = "/var/lib/nummivio-updates/android"
        java = ROOT.parent / "backend/src/main/java/com/nummivio/delivery/AppUpdatesApi.java"
        self.assertIn("app.updates.directory:" + store, java.read_text())
        self.assertIn("destination=" + store, (ROOT / "publish-android-update.sh").read_text())
        self.assertNotIn("destination=/var/lib/nummivio/", (ROOT / "publish-android-update.sh").read_text())

    def test_only_successful_exact_tag_workflow(self):
        repo, tag, sha = "owner/repo", "v0.1.19", "a" * 40
        r = dict(workflow_id=3, event="push", head_branch=tag, head_sha=sha, conclusion="success",
                 head_repository={"full_name":repo}, repository={"full_name":repo})
        self.assertTrue(prepare.trusted_run(r, repo, 3, tag, sha))
        for change in [dict(conclusion="failure"), dict(event="pull_request"), dict(head_branch="main"),
                       dict(head_sha="b"*40), dict(workflow_id=4), dict(head_repository={"full_name":"fork/repo"})]:
            self.assertFalse(prepare.trusted_run(dict(r, **change), repo, 3, tag, sha))

if __name__ == "__main__":
    unittest.main()

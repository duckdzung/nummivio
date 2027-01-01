# Delivery checks

Use offline fixtures and disposable environments. Do not dispatch a workflow, publish a
release, tag or deploy to verify a local change.

| Area | Root command | Expected result |
| --- | --- | --- |
| [CI](../../../../.github/workflows/ci.yml) | `actionlint .github/workflows/ci.yml` | The workflow passes validation |
| [Backend deployment](../../../../docs/backend-cicd.md) | `bash -n scripts/deploy-backend-systemd.sh` | The script parses |
| [Web deployment](../../../../docs/web-cicd.md) | `bash -n scripts/deploy-web-caddy.sh` | The script parses |
| [Version release](../../../../docs/VERSION-RELEASE.md) | `python3 -B scripts/test-prepare-version-release.py` | Version and artifact fixtures pass |
| [Android update](../../../../docs/ANDROID-IN-APP-UPDATE.md) | `python3 -B scripts/test-android-update.py` | Publisher fixtures pass, including repeat publication |

For delivery changes test behavior in an isolated Linux fixture. Syntax checks only cover parsing.

- Backend — An unavailable artifact or bad JAR checksum leaves the installed JAR and service
  intact. A valid artifact retains permissions and passes readiness after restart.
- Web — After the mobile gate, run
  `npx expo export --platform web --clear --output-dir dist/web-production` in `mobile`
  with the production packaging settings from CI. Use a disposable origin for browser tests.
  Reject invalid archives without touching the live site. Check first installation, a later
  web-only switch and rollback after a failed readiness check.
- Native — Follow [native checks](../../../../.github/workflows/native-checks.yml) and the
  [device procedure](live-tests.md) for affected platforms.

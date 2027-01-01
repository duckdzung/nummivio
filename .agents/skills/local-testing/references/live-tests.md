# Live scenarios and evidence

Use the updated build and a new test profile. For a signed-in flow use a disposable backend
from [parallel checkouts](parallel-checkouts.md) or the [local setup](../../../../README.md)
with a fresh development database. Register fictional accounts. Do not reuse credentials.
For interactive development, run `npm start` in `mobile` with a compatible Expo client.

## Browser

Run `npm run web` in `mobile` with `EXPO_PUBLIC_API_URL` unset. Open `http://localhost:8081`.
[Metro](../../../../mobile/metro.config.js) forwards `/api/v1/` to `http://localhost:8080` by
default. Set `NUMMIVIO_API_PROXY` to the disposable backend origin when its port differs.
If the browser gets a 502, check the backend health and proxy target from the same checkout.

Check a phone width, around 1000 px and around 1360 px. The [layout](../../../../mobile/src/layout.ts)
switches to the sidebar at 900 px and side-by-side panels at 1120 px. Exercise the affected cases.

- Create a first wallet. Check that the new entry editor opens. Enter an amount with the keyboard,
  save, edit, delete and undo. Check balances after each action.
- Open stacked layers. Escape and browser Back should each close only the top layer.
  Refresh the tab and confirm the session survives. Verify logout.
- For restored data, check that references resolve to new IDs. An older CSV still has the old IDs.
  Only replace the disposable account's data.

## Android and iOS

Follow [native checks](../../../../.github/workflows/native-checks.yml) on the matching host in
a disposable checkout. Use disposable signing material. For a signed-in check, build against a
development API reachable from the target. The Android QA workflow's placeholder origin cannot
serve a real login. Install on a fresh emulator or simulator with
`adb -s SERIAL install APK_PATH` or `xcrun simctl install UDID APP_PATH`.

[The Maestro flow](../../../../mobile/tests/signed-out-flow.yaml) clears app state. Run it
from `mobile` with only the isolated target connected and a current standalone build.

```sh
flow="$PWD/tests/signed-out-flow.yaml"
evidence=$(mktemp -d)
echo "$evidence"
(cd "$evidence" && maestro test "$flow")
```

A fresh launch stays on sign-in without a sample ledger. For signed-in changes, exercise the
affected controls with synthetic entries. Check clipping, keyboard overlap and contrast on a
small screen, large text and dark mode. Check native Back, gestures and permissions as relevant.

## Evidence

For each changed behavior, record inputs, expected and actual results, build and platform in the
[plan](../../../../docs/plans/TEMPLATE.md). Save synthetic captures to `docs/evidence/NNN/`
or the private directory above. Give each file a scenario name. Review each screenshot at
full size. Exclude secrets and personal data. Link local evidence in the handoff, keep it out
of the public PR body and record any missing target. Add a regression case for bugs found
during the run.

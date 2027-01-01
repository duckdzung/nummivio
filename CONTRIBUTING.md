# Contributing to Nummivio

Start with the [repository map](AGENTS.md), [architecture](docs/architecture.md) and
[local setup](README.md). Use fictional data. The app shares one Expo client across Android,
iOS and web, and one Spring backend across the client and MCP.

## Set up and verify

Use Node 22, JDK 21, Maven 3.9+ and a non-root account. From the repository root, run
the setup once per checkout or lockfile change, then the affected checks.

```sh
(cd mobile && npm ci)
(cd mobile && npm run verify)
(cd backend && mvn -B verify -Dnummivio.mobileContract=true)
```

Use the [focused checks](.agents/skills/local-testing/references/focused-checks.md) while
developing. The backend gate starts its own PostgreSQL instance and runs the actual client.
Docker is optional for those tests. Use [isolated local services](.agents/skills/local-testing/references/parallel-checkouts.md)
for a second checkout. Verify UI changes on the [updated app](.agents/skills/local-testing/references/live-tests.md).
A successful export alone cannot verify a screen or native permission.

For agent workflow changes run `node --test scripts/agent-guides.test.cjs` from the root.
It needs only Node and Git. Update [local-testing](.agents/skills/local-testing/SKILL.md)
when commands, fixtures or coverage change.

## Plan and document a change

Keep small fixes focused. For larger work, copy the [plan template](docs/plans/TEMPLATE.md)
to an unused `docs/plans/NNN-feature.md` in the current checkout. Write acceptance cases
and identify the affected contracts before coding. Record actual results in the Live test
section, including evidence and blocked platforms. Keep plans, synthetic captures in
`docs/evidence/NNN/` and drafts in `gdb/` [local](docs/decisions/001-local-working-files.md).

| Change | Review and update |
| --- | --- |
| Ledger rules, privacy, data ownership or architecture | [Architecture](docs/architecture.md), [decisions](docs/decisions/README.md) and regression tests |
| Requests, persistence or restore | [REST](docs/api-contract.md), [backup](docs/backup.md), [MCP](docs/mcp.md), existing client behavior and migration tests |
| UI and assets | [UX](docs/ux-clarity-02.md), [brand usage](mobile/assets/brand/USAGE.vi.md), keyboard, accessibility and device checks |
| Delivery or release | [Delivery checks](.agents/skills/local-testing/references/delivery.md), [backend](docs/backend-cicd.md), [web](docs/web-cicd.md) and [release guide](docs/VERSION-RELEASE.md) |

## Branches and commits

Follow the existing short branch names such as `feat/budget-identity`, `fix/refresh-token`
or `ci/web-build`. Use an imperative subject such as `fix: reuse the request key on retry`.
Keep related behavior and tests together. Check the staged diff for generated files,
secrets and unrelated edits. Agents need explicit authorization for commits and pushes.

## Pull requests

Target the intended base, normally `main`. State any dependency on another unmerged branch.
Use the [PR template](.github/pull_request_template.md). Describe the user effect, summarize
decisions and list actual checks, gaps and compatibility risks. Use the
[create-pr skill](.agents/skills/create-pr/SKILL.md) to draft from the diff locally.
Share only reviewed, explicitly authorized synthetic evidence.

Merging to `main` can deploy the server and web app and start native builds. A version tag
can trigger a [private release](docs/VERSION-RELEASE.md) followed by
[Android update publication](docs/ANDROID-IN-APP-UPDATE.md). Keep release and deployment
actions separate from review.

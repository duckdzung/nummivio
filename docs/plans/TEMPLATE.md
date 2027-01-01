# Plan template

Copy to `docs/plans/NNN-feature.md` with an unused local number. If concurrent sessions pick
the same number, use the full plan name in handoffs and separate `docs/evidence/NNN/feature/`
subdirectories. Replace the guidance and update the same file as the work evolves. Keep the
plan and synthetic evidence local. Link lasting decisions from the [index](../decisions/README.md).

# _Describe the observable change_

_One sentence on who benefits and what they should be able to do._

## Current behavior

_Give a minimal reproduction and expected result. Cite the relevant caller, implementation
and existing test with file:line. Separate observed behavior from assumptions._

## Changes

### Before and after

```text
User action → Shared entry point
                   ├ [OLD] → Current result
                   └ [NEW] → Decision
                                ├ Valid input → Observable result
                                └ Rejection → Error and unchanged state
```

### Decisions and consequences

_Explain the choices, including defaults chosen without user input. Identify affected clients,
contract fields, migration or restore compatibility and ownership boundaries. Include rollout
and rollback only where needed._

### Phase 1 — _First independently verifiable outcome_

_Name the behavior, entry points, fixtures, tests and docs that change together. List the
acceptance cases and commands that must pass before the next phase. Repeat for each phase._

## Verification

_Use [local-testing](../../.agents/skills/local-testing/SKILL.md). State the working directory
for each command. Record baseline failures before attributing a regression to this work._

### Unit tests

| Test name | Inputs and action | Expected result |
| --- | --- | --- |
| _Named case_ | _Boundary or normal case_ | _Observable outcome_ |

### Integration checks

| Route and fixture | Scenario | Expected state |
| --- | --- | --- |
| _Entry point_ | _Success, rejection, retry or second owner_ | _Writes or absence of writes_ |

### Live test

_Exercise each changed user flow on the updated build. Record the platform, build and inputs.
Review a capture per visual change in `docs/evidence/NNN/`. For tooling use the actual command
and a disposable fixture. Record skipped checks with the reason._

| Scenario and platform | Expected | Actual result and exit status | Evidence or blocker |
| --- | --- | --- | --- |
| _Steps_ | _Acceptance criterion_ | _Observed behavior_ | _Local path or reason_ |

## Outcome and deviations

_Record phase and gate results, any regression test added after a failure, decisions that
changed and why, and outstanding gaps. Do not claim a skipped scenario passed._

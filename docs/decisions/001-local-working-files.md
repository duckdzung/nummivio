# 001 — Keep plans, test evidence and PR drafts local

**Status** — Accepted

## Decision

Share the [plan template](../plans/TEMPLATE.md), [PR template](../../.github/pull_request_template.md),
decision records, tests and behavior docs. Git ignores individual plans under `docs/plans/`,
synthetic captures and logs under `docs/evidence/`, and PR drafts under `gdb/`.

## Rationale

An implementation plan changes as evidence arrives. Screenshots and logs can expose account
details and make every checkout larger. Reviewers need reproducible scenarios, test results and
the reasons for durable decisions.

## Consequences

A second worktree has its own plans and evidence. Provide local paths in the handoff. Record
lasting behavior in the contract, tests and decision index before retiring a worktree.
Use synthetic data even for ignored files. Publishing a PR or sharing a capture needs explicit
authorization. Existing release records under `docs/release-evidence/` remain tracked.

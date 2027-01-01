# 002 — Check agent instructions separately from deployment

**Status** — Accepted

## Decision

Keep the repository map and common commands in [AGENTS.md](../../AGENTS.md). Load testing
procedures and PR instructions from project skills as needed. Run
`node --test scripts/agent-guides.test.cjs` from the root in a dedicated
[read-only workflow](../../.github/workflows/agent-guides.yml).

## Rationale

A renamed suite or a moved test fixture can leave a plausible but unusable instruction.
The [delivery workflow](../../.github/workflows/ci.yml) treats edits to itself as release
inputs for both backend and web on main. A separate check can verify the guides on a fresh
checkout using Node and Git without installing or releasing either app.

## Consequences

Update the relevant reference alongside changes to test commands and fixtures. Run the guide
check locally. The check can catch a missing test class or a broken link. Exercise the command
itself to verify behavior. App gates and deployment conditions remain independent.

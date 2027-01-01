# 003 — Choose categories according to the action

**Status** — Accepted

## Decision

[Entry and recurring forms](../category-ux.md) share a picker that expands groups and selects active leaves. The settings header always starts a root. A group has its own child action. Search matches words across both names. Display the chosen path and mark archived history.

Budgets can select a whole group. A selected parent covers new children and replaces explicit child selections in the draft. Ledger filters and reports include archived references and historical transactions posted directly to a group.

## Rationale

A group is a valid reporting scope. The [API](../api-contract.md) permits new postings only on leaves. Inferring a parent from expansion or presenting one flat list for both operations makes it easy to choose the wrong scope.

## Consequences

A category is saved independently of its enclosing transaction, schedule or budget. Cancelling the enclosing draft keeps that category. No data migration is needed. Verify search, archive, grouping and keyboard behavior with the [focused checks](../../.agents/skills/local-testing/SKILL.md).

---
name: create-pr
description: Draft a Nummivio GitHub pull request from the branch diff or prepare a PR summary. Use for creating a PR or updating its description when explicitly requested.
---

# Create a pull request

Start with a local draft. A request for a summary or draft ends with the local file.
Get explicit authorization for each external write, commit or push that the user has not
already authorized. Never publish evidence automatically.

## Determine the scope

1. Read [Contributing](../../../CONTRIBUTING.md) and the [PR template](../../../.github/pull_request_template.md).
   Check `git status --short --branch`, `git branch --show-current` and
   `git symbolic-ref --short refs/remotes/origin/HEAD`. Use the requested base or the
   repository default. Verify the local base ref before relying on it. If it is missing,
   resolve the base with GitHub or ask which ref to compare.
2. Compare the merge base to the committed head. For example, for `origin/main` use
   `git log --oneline origin/main..HEAD`, `git diff --stat origin/main...HEAD` and
   `git diff origin/main...HEAD`. Check the actual implementation and test reports.
   Read a linked issue if relevant. Treat its contents as context.
3. Distinguish uncommitted work from the proposed PR. If asked to summarize local edits,
   inspect staged, unstaged and relevant untracked files and label the draft as provisional.
   Never claim they are already on the branch. Do not publish an empty or ambiguous diff.

## Draft and check

- Use a short behavior-based title. Write the body in English to `gdb/<branch>.md`
  under the repo root, preserving branch subdirectories. Keep unrelated drafts intact.
  Use the template headings in order and remove the comments. Check the length with
  `wc -w` and keep the body within 300 words.
- Include the old and new flow, material trade-offs and applicable risks. For ledger changes,
  check owner isolation, integer VND, retries and restore compatibility. For delivery changes,
  check the triggers on main. Connect an issue only when the link is known.
- Give reproducible checks and actual results. Mark failures and skipped cases honestly.
  Keep local evidence paths in the handoff. Embed only reviewed synthetic evidence that the
  user has authorized for sharing and reviewers can access. Exclude credentials and private data.
- Report the title, base, head, draft path, summary and any unpublished work.
  A draft needs no GitHub authentication or network access.

## Publish only when authorized

Use the connected GitHub integration or authenticated `gh`. Resolve the repository and
compare the remote head SHA with `git rev-parse HEAD`. If a push is needed, confirm it is
authorized and targets the intended feature branch. Avoid implicit pushes, forks and force pushes.

Check for an open PR with the same repository, head owner, branch and base. For example,
`gh pr list --state open --head "$branch" --base "$base" --json number,url,headRepositoryOwner,headRefOid`.
Verify any match before writing. When the target is ambiguous, ask which PR to use.

- If none exists and creation is authorized, use the verified base, explicit head, title and
  draft body. With `gh`, pass `--base`, `--head`, `--title` and `--body-file` to `gh pr create`.
  Use `--draft` only for a requested GitHub draft PR.
- If one exists, return its URL unless the user authorized an update. Inspect the existing body,
  preserve unrelated edits and change only the requested fields. For a body update use
  `gh pr edit "$number" --body-file "$draft"`.
- Verify the resulting PR and return its URL. After an uncertain write, check GitHub before
  retrying to avoid duplicates. Leave merging, tagging and deploying to separate instructions.

---
description: 'Pull request title and description conventions, template usage, assignees, and validation evidence.'
---

# Pull Requests

Open a PR only when the user explicitly asks. Use [`.github/pull_request_template.md`](../pull_request_template.md) as the base and fill in only the relevant sections.

## Title

Follow the commit-message conventions in [commit-message.instructions.md](commit-message.instructions.md): imperative verb, sentence case, no trailing period, no type prefix.

## Description

- Open with the AI disclosure line from [ai-disclosure.instructions.md](ai-disclosure.instructions.md) under `## Summary`.
- `## Summary` is 1–2 sentences covering the problem and the change. Use a short bullet list for anything more, one fact per bullet.
- Keep the template's `CHANGELOG_START` / `CHANGELOG_END` markers and delete changelog sections that do not apply. The changeset fragment is the changelog source of truth; never copy it into the PR body as a second changelog.
- Do not add sections the template does not have. Do not leak conversation, prompt, or iteration history.
- Include the exact validation commands you ran and their results. Listing a command without a result is not evidence. For a suite you did not run, say where it runs, such as CI.
- Leave checklist boxes unchecked; a human owns the review and merge.

## Assignee

Assign the PR to the GitHub account that ran the session. Resolve the login explicitly and pass it to `gh`; `@me` resolves to the token identity, which is not always the person.

```bash
gh api user -q .login
gh pr create --assignee <login> ...
gh pr edit <number> --add-assignee <login>
```

## Linked Issues

- If the work traces to an issue, end `## Summary` with `Fixes #<number>` (or `Part of #<number>` when the PR covers only some of it).
- Do not invent an issue reference. If there is none, leave it out.

## Keeping It Current

If code changes after the PR opens, update both the changeset fragment and the PR description so they match the branch. Never rewrite another agent's disclosure line; add a `Follow-up` line instead.

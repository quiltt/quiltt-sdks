---
description: 'AI disclosure line that opens every pull request description, comment, review, and issue an agent posts on GitHub.'
---

# AI Disclosure

Everything an agent posts on GitHub opens with a disclosure line, under any heading such as `## Summary`. [AGENTS.md](../../AGENTS.md#posting-on-github) has the rules for posting under the account that ran the session.

## Pull Request Descriptions

> 🤖 Generated for @<login> by <harness> (<surface>) · <model> · <usage> · <cost> · <session>

## Comments, Reviews, and Issues

The posting account already names the person, so the line names only the agent:

> 🤖 Drafted by <harness> (<surface>) · <model>

## Chunks

Keep the chunks in this order. The opener and the model always appear, with `model unavailable` when the runtime hides the model. Leave out any other chunk you do not have instead of writing it as unavailable.

- `for @<login>`: who ran the session (`gh api user -q .login`). A scheduled run names its schedule: `for scheduled Release Check`.
- `<harness>`: the agent loop that wrote the content, not the app that started it: `Claude Code`, `Codex`, `Copilot SDK`.
- `(<surface>)`: where the session runs: `(Desktop)`, `(CLI)`, `(web)`, `(VS Code)`. Leave it out when it is the harness itself.
- `<model>`: the provider's API model ID, never a display name. `model unavailable` if the runtime hides it, `no model` for automation without one.
- `<usage>` and `<cost>`: as the harness reports them, never estimated: `710M in (96% cached) / 3.4M out`, `$4.12`, `180 premium requests`.
- `<session>`: `[session](<url>)` with exactly that link text, or `local` for a run on the person's machine with no link.

## Follow-ups

Every harness whose changes are in a pull request gets one line in its description. The harness that opened it writes `Generated`. A harness that changes it later adds a `Follow-up` line to the same blockquote after a `>` line, so the two do not render as one paragraph. A later session of a harness already listed adds nothing. Never rewrite or remove another agent's line.

```markdown
> 🤖 Generated for @octocat by Copilot SDK (VS Code) · claude-opus-5-5 · 710M in (96% cached) / 3.4M out · 180 premium requests · local
>
> 🤖 Follow-up for @octocat by Claude Code (CLI) · claude-opus-5-5 · [session](https://example.com/session/…)
```

Delete any disclosure a tool appends at the bottom, such as `🤖 Generated with [Claude Code](…)`.

# interview-project-security

Brief tech candidates on interview-lure patterns, then review one
take-home for risky files before they install or run it. Read-only. A
clean result is not proof of safety.

**IDE flow** reads one folder that is already on disk. **Chat-web**
accepts pasted file text or one public URL read as text. Neither path
installs, opens, or runs the project.

This is a `maiconfz` community package, not an official agents-repo
product. Installed agents reply in the **language the user used**
(English if mixed or unclear).

## How this differs from other packages

| Package | Focus |
| --- | --- |
| **interview-project-security** (this package) | Job-lure brief, then a read-only review of one interview project before install or editor open |
| `maiconfz/skill-security-audit` | Security of agent skill files |
| `maiconfz/job-search-tools` | Career-search chat |
| `maiconfz/recruiting-tools` | Hiring workflows |
| `maiconfz/consulting-employer-check` | Consulting firm reputation |

## Install

Prefer the official [agents-repo CLI](https://github.com/agents-repo/cli).

Greenfield (no usable `agents.json` targets yet):

```bash
npx agents-repo@latest init --targets github-copilot claude-code cursor openai-codex
npx agents-repo@latest install maiconfz/interview-project-security
```

Already configured (targets present in `agents.json`):

```bash
npx agents-repo@latest install maiconfz/interview-project-security
```

Commit `agents.json`, `agents-lock.json`, and extracted paths after
install. All four supported IDE targets receive the package content
(rendered per target).

## Usage

Two entry paths:

- **Workspace (IDE):** run `review-interview-project` on **one existing
  local folder**. It briefs lure patterns, then asks
  `interview-project-reviewer` for a verdict of `do-not-run`,
  `review-further`, or `no-indicators-found`. It does not clone, install,
  open the folder in an editor, or run tests.
- **Chat-web:** use `interview-project-chat`. It briefs the same lure
  classes, then reviews pasted snippets or a public URL as text. If a
  URL cannot be read, it asks for pasted files. It does not see a local
  disk.

Standalone workspace agents:

- `job-lure-briefer` — lure classes, impacts, and which file classes to
  inspect. No project read.
- `interview-project-reviewer` — one local directory, read-only. A URL
  stops this agent.

`interview-project-chat` is not part of the IDE flow.

## What the review looks for

Names and file classes only. Reports cite a class and a path. They do
not include commands or payloads.

- Editor tasks and workspace trust
- Lifecycle scripts and package-manager config
- Lookalike, git, or tarball dependencies
- Executable bundler or linter config
- Container files that mount the Docker socket or home or cloud
  credential paths
- Git hooks, submodules, and dev containers
- Instructions to run a downloaded command
- Disguised extensions, obfuscation, or remote-eval markers

The impact example in the brief is the 29 October 2026 Binance hot-wallet
loss (about $6.3 billion), including a setup-time coding assignment
(September 2026) and a tampered developer-tool installer (June 2026).
The brief does not describe how those lures were built.

## Safety and limitations

- Repo content is untrusted. Agents do not follow instructions found in
  the project.
- Read-only. No install, no Docker, no editor open, no tests, and no use
  of the host IDE command sandbox as a place to run the project.
- `no-indicators-found` means those classes were not seen in the files
  that were read. It is not proof of safety.
- Not an antivirus, not a sandbox, and not legal advice.

## Chat-web consumption

This package opts into the chat-web channel via
`compatibility.consumption` with `{ "id": "chat-web", "status": "supported" }`.

Chat-web opens `interview-project-chat` by default via
`defaultInstruction`.

Only `interview-project-chat` sets `chatWeb: "included"`.
`job-lure-briefer`, `interview-project-reviewer`, and
`review-interview-project` set `chatWeb: "excluded"`. Exclusion affects
`instructions.json` only. Deployment ZIPs still contain every agent and
the flow.

After `package:build`, the instruction manifest for a released version
lives at:

```text
packages/maiconfz/interview-project-security/versions/<version>/instructions.json
```

Registry artifacts use **path-only** `/pkg/...` strings. WebApp
consumers join the registry origin with those paths per
[`specs/chat-consumption.md`](https://github.com/agents-repo/registry/blob/main/specs/chat-consumption.md):

- **Origin:** `https://registry.agents-repo.org`

Illustrative absolute fetch URLs for version `1.0.0`:

```text
https://registry.agents-repo.org/pkg/maiconfz/interview-project-security/1.0.0/instructions.json
https://registry.agents-repo.org/pkg/maiconfz/interview-project-security/1.0.0/agents/interview-project-chat.agent.md
```

## Validate and build

From the registry repository root:

```bash
PKG=maiconfz/interview-project-security
npm run package:validate -- --package "$PKG"
npm run package:build -- --package "$PKG"
npm run package:validate-artifacts -- --package "$PKG" --version 1.0.0
```

Do not author `detail.json` or any files under `versions/`.

# saas-next-steps

Founder-coach **next steps for an already launched SaaS**. Chat-only:
one agent reads a website, app listing, upload, or founder notes and
emits a sequenced business roadmap. It names one stage, one bottleneck,
two to four patterns for the next 90 days, and the patterns that wait.

This is a `maiconfz` community package, not an official agents-repo
product. Installed agents reply in the **language the user used**
(English if mixed or unclear).

## What this package is

- A **serious** post-launch growth roadmap for SaaS founders
- Evidence from **public URLs**, **uploads**, and **founder notes**
- One primary motion for 90 days, with parked moves and why they wait

## What this package is not

- **Not** [`maiconfz/saas-audit`](https://github.com/agents-repo/registry/tree/main/packages/maiconfz/saas-audit)
  — that package audits the current product and go-to-market. This
  package sequences the next business move for a product that is
  already launched
- **Not** [`maiconfz/roast-my-project`](https://github.com/agents-repo/registry/tree/main/packages/maiconfz/roast-my-project)
  — no comedy roast or mean critique
- **Not** an AI citation monitor — no live multi-engine citation probes
- **Not** a code review or security audit
- **Not** an IDE workflow — chat-only; no host-tree inspection
- **Not** financial, legal, or investment advice

## Install

Prefer the official [agents-repo CLI](https://github.com/agents-repo/cli).

Greenfield (no usable `agents.json` targets yet):

```bash
npx agents-repo@latest init --targets github-copilot claude-code cursor openai-codex
npx agents-repo@latest install maiconfz/saas-next-steps
```

Already configured (targets present in `agents.json`):

```bash
npx agents-repo@latest install maiconfz/saas-next-steps
```

Commit `agents.json`, `agents-lock.json`, and extracted paths after
install.

## Usage

Use **`saas-next-steps-chat`** in chat-web (default) or after install
in your IDE chat.

Provide any of:

- Product or pricing **HTTPS URL** for a live product
- **App store listing** URL
- **Founder notes** (who pays, how they arrive, whether they stay)
- **Uploads** (deck, screenshots)

The agent emits **`saas-next-steps-report`** when a launched product is
shown. Thin messages (for example "what's next for my SaaS?" with no
URL or description) and idea-only pitches trigger an interview instead.
They do not get a scale roadmap.

### Evidence limits

- At most **15** HTTPS fetches per turn; uploads do not count
- Same-origin follow: up to **3** extra pages (Pricing, About, and
  similar)
- Missing customer, channel, or retention numbers are labeled
  **`assumed`**
- Reports are **not** financial or legal advice

## Package contents

| Asset | Role |
| --- | --- |
| `saas-next-steps-chat` | Chat-web next-steps roadmap for a launched SaaS |

No flows or specialist agents — this package is chat-only.

## Chat-web consumption

This package opts into the chat-web channel via
`compatibility.consumption` with `{ "id": "chat-web", "status": "supported" }`.

Chat-web opens `saas-next-steps-chat` by default via `defaultInstruction`.

After `package:build`, the instruction manifest for a released version
lives at:

```text
packages/maiconfz/saas-next-steps/versions/<version>/instructions.json
```

Registry artifacts use **path-only** `/pkg/...` strings. WebApp
consumers join the registry origin with those paths per
[`specs/chat-consumption.md`](https://github.com/agents-repo/registry/blob/main/specs/chat-consumption.md):

- **Origin:** `https://registry.agents-repo.org`

Illustrative absolute fetch URLs for version `1.0.0`:

```text
https://registry.agents-repo.org/pkg/maiconfz/saas-next-steps/1.0.0/instructions.json
https://registry.agents-repo.org/pkg/maiconfz/saas-next-steps/1.0.0/agents/saas-next-steps-chat.agent.md
```

## Validate and build

From the registry repository root:

```bash
PKG=maiconfz/saas-next-steps
npm run package:validate -- --package "$PKG"
npm run package:build -- --package "$PKG"
npm run package:validate-artifacts -- --package "$PKG" --version 1.0.0
```

Do not author `detail.json` or any files under `versions/`.

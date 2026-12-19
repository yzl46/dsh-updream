# dsh-updream

> English | [简体中文](./README.md)

> A **multi-platform credit aggregator + all-modality creation** plugin for [DeepSeek Harness (DSH)](https://github.com/deepseek-ai): it lets the model call [Updream](https://www.updream.cn/) for image / video / text / voice / music generation, **and** unifies balances from Updream, DeepSeek, Doubao / Volcengine Ark, or any CLI / HTTP service into one "Updream Musume" desktop-pet widget. **Adding a platform needs no code changes — just config.**

[![license](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![version](https://img.shields.io/badge/version-0.2.0-green.svg)](./package.json)
[![platform](https://img.shields.io/badge/platform-DSH%20%3E%3D0.2.0--rc.1%20%3C0.3.0-lightgrey.svg)](./package.json)

One plugin, four jobs:

1. **All-modality creation** — expose the `updream` command to the model: image / video / text / voice / music generation plus project, canvas and asset management, with stable JSON output.
2. **Skill** — auto-register the `updream-cli` skill so the model knows how to use each subcommand and what pitfalls to avoid (idempotency keys, timeouts, billing, etc.).
3. **Multi-platform credit aggregation** — **not just Updream**: providers for Updream, DeepSeek and Doubao (Volcengine Ark) are built in, and any CLI or HTTP balance endpoint can be added, so the widget shows all platform balances, today's usage and recent spending together.
4. **Desktop pet** — the Updream Musume widget pops a "-N credits" bubble after each generation, is draggable, and can play sounds / playlists / MV / lyrics.

> **Scope note**: the generation tool targets the Updream CLI; multi-platform providers handle **balance queries and spending display**. The division is clear — Updream "creates", the provider system "shows how much credit you have left everywhere".

---

## Contents

- [Features](#features)
- [Supported platforms](#supported-platforms)
- [Quick Start](#quick-start)
  - [1. Install the plugin](#1-install-the-plugin)
  - [2. Install the Updream CLI](#2-install-the-updream-cli)
  - [3. Configure your API Key](#3-configure-your-api-key)
- [Tools for the model](#tools-for-the-model)
- [Usage examples](#usage-examples)
- [Credit widget & desktop pet](#credit-widget--desktop-pet)
- [Settings panel](#settings-panel)
  - [Overview / Account / CLI / Providers](#overview--account--cli--providers)
  - [Generation settings & credit limit](#generation-settings--credit-limit)
  - [Generation model selector beside the chat box](#generation-model-selector-beside-the-chat-box)
  - [Desktop pet: sounds, playlist, MV, lyrics](#desktop-pet-sounds-playlist-mv-lyrics)
- [Price table & credit estimation](#price-table--credit-estimation)
- [Connect other platforms (no code changes)](#connect-other-platforms-no-code-changes)
- [Security](#security)
- [Configuration reference](#configuration-reference)
- [Known limitations](#known-limitations)
- [Development](#development)
- [Directory structure](#directory-structure)
- [License](#license)

---

## Features

| Category | Capabilities |
|---|---|
| 🎨 All-modality generation | Image / video / text / voice / music; project & canvas node management; asset upload/download |
| 🤖 Agent-friendly | 2 tools + 1 auto-registered skill, stable JSON output, CLI pitfalls documented in the skill |
| 💰 Credit visibility | Multi-platform balance snapshots, recent spending, automatic spending bubble after generation |
| 🖥️ Desktop widget | Updream Musume pet: draggable, click sounds, playlist, MV mini-window, lyrics, idle tips |
| ⚙️ In-panel config | Login, one-click CLI install, default model & parameters, per-call credit limit, no-price policy |
| 🔌 Pluggable providers | Four kinds — `cli` / `http` / `deepseekAccount` / `command` — add a platform by editing config |
| 🔐 Credential safety | Key stored in DSH credentials service, never on disk / in chat / in logs; fail-closed route guard |

---

## Supported platforms

This plugin is **not limited to Updream**. The provider system behind the widget is generic: any service whose balance you can query — a command line, an HTTP endpoint or DSH's own account service — can be added as a platform and shown together in the widget.

### Built-in providers

`cordis.patch.yml` ships with these platforms (the last three are disabled by default; enable them after filling in credentials):

| Platform | id | kind | Balance source | Default |
|---|---|---|---|---|
| **Updream** | `updream` | `cli` | credit balance from `updream auth status` | ✅ on |
| **DeepSeek** | `deepseek` | `deepseekAccount` | DSH's built-in account service | ⚪ off |
| **Doubao / Seed (Volcengine Ark)** | `seed-ark` | `http` | Volcengine Ark quota API | ⚪ off |
| **OtherCLI** (example) | `othercli` | `cli` | any CLI that outputs JSON | ⚪ off |

### Four ways to connect

| kind | Best for | How balance is read |
|---|---|---|
| `cli` | any official CLI with a balance command | run a command, treat stdout as JSON, read `creditsPath` |
| `command` | same as `cli`, just a clearer name | same as above |
| `http` | self-hosted gateways, vendors' public balance / quota APIs | call an HTTP endpoint, read `creditsPath`, Bearer via credential reference |
| `deepseekAccount` | DSH's built-in account service | `ctx.deepseekAccount.getBalance()` |

### Add a platform in three steps

1. Add an entry under `config.providers` in `cordis.patch.yml` with `id`, `kind`, the balance source and `creditsPath`;
2. Use a **credential reference name** (e.g. `SEED_ARK_API_KEY`) — plaintext goes only into the DSH credentials service;
3. Set `enabled: true`.

No code changes needed. Full examples are in [Connect other platforms (no code changes)](#connect-other-platforms-no-code-changes) below.

> Note: the `seed-ark` URL and `creditsPath` are **example** structures based on Volcengine Ark's API and have not been verified — check the vendor's latest docs before connecting any platform.

---

## Quick Start

### 1. Install the plugin

This is a DSH bundle plugin injected via `cordis.patch.yml`. Place this repository in the DSH plugins directory and load it the usual DSH way (this repo is `plugins/dsh-updream`).

### 2. Install the Updream CLI

The plugin does not bundle the CLI; it needs a working `updream` command. Choose either method:

- **One-click install in the panel (recommended)**: Open DSH Settings → "Updream Credits" → `CLI` tab → one-click install. The plugin downloads from the official CDN, verifies it with the official `SHA256SUMS`, installs to `%USERPROFILE%\bin\updream.exe` and adds it to the user PATH. If verification fails or the manifest cannot be fetched, installation is refused.
- **Manual install**: Download the official Windows package `updream-windows-amd64.exe`, rename it to `updream.exe` and place it in a PATH directory (e.g. `%USERPROFILE%\bin\`).

> PATH changes only take effect for new processes on Windows; restart Harness before using `updream` directly in a terminal. The plugin already points at the freshly installed exe, so tool calls are unaffected.

### 3. Configure your API Key

Create an `sk-` Key under [updream.cn](https://www.updream.cn/) → "Settings → API Keys" (shown only once). Again, two options:

- **Panel login (recommended)**: Settings → "Updream Credits" → `Account` tab → paste the Key → Login. The Key is stored in the **DSH credentials service** — not in plugin files, shell history, chat or logs — and is also passed to the CLI to write `~/.updream/cli.json` as a fallback for standalone CLI use.
- **Command line**:

  ```powershell
  $k = Read-Host -AsSecureString "API Key"
  $plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($k))
  $plain | updream auth login --api-key -
  updream auth status
  ```

Verify: `$plain | updream auth status`, or have the model call `updream_status`; seeing your membership level and credit balance means success.

---

## Tools for the model

| Tool | Purpose |
|---|---|
| `updream` | Pass any `updream` subcommand through, returning JSON; `generate` commands automatically apply panel defaults, estimate credits and enforce the limit |
| `updream_status` | Query login status, membership level and credit balance |
| `updream-cli` (skill) | Auto-registered skill describing every subcommand and its caveats (idempotency keys, timeouts, error codes, billing), `invocation: auto` |

Common `updream` subcommands (full list in the bundled skill `skills/updream-cli/SKILL.md`):

| Subcommand | Description |
|---|---|
| `auth status` | Login status, membership, credit balance |
| `project list / create / use / open` | Projects; `open` returns the web URL |
| `model list --type <image\|video\|text\|audio\|music>` | List available models and parameters |
| `canvas inspect` | Summarize canvas nodes and connections |
| `asset upload <path>` | Upload an asset, returning a URL usable in generation |
| `generate <kind> --new-node --model <key> --prompt "..." --wait` | Generate and write to a new node |
| `task wait <task_id>` | Wait for a task (read-only, does not cancel) |

---

## Usage examples

The JSON below is the `args` passed to the `updream` tool (optional `timeoutMs`):

```jsonc
// Check balance
{"args": ["auth", "status"]}

// List image models
{"args": ["model", "list", "--type", "image", "--human"]}

// Generate an image (qwen-image-3.0)
{"args": ["generate", "image", "--new-node", "--model", "qwen-image-3.0",
          "--prompt", "an orange cat, afternoon sunlight", "--wait"]}

// Generate music (allow generous timeouts for video/music)
{"args": ["generate", "music", "--new-node", "--model", "music-2.6-free",
          "--prompt", "snare march, brass", "--wait"], "timeoutMs": 600000}

// After a timeout, keep waiting — do NOT resubmit
{"args": ["task", "wait", "<task_id>"]}
```

> **Important**: Generation consumes credits. `TASK_TIMEOUT` only means the task is still running on the server — continue with `task wait <id>`, and **never resubmit** (it would charge twice). The web canvas does not refresh in real time; ask the user to refresh the page to see results.

---

## Credit widget & desktop pet

The Updream Musume pet in the browser's bottom-right corner is the plugin's most distinctive feature:

- **Card on top, round avatar below, bubble from the head**, using `assets/musume-avatar.svg` for a clear circular crop; the full-body `musume.svg` is retained.
- **Draggable**, with position saved to localStorage.
- **Automatic "-N credits" bubble after each `generate`**: the plugin reads the balance before and after generation and shows the difference as actual spending. Only `generate` commands trigger accounting — other commands do not waste a balance query.
- Idle bubbles rotate through tips (don't resubmit on TASK_TIMEOUT, pass keys via stdin, etc.).
- Click to open the panel and see per-platform balances, recent spending and a seven-day spending bar chart.

---

## Settings panel

Open via DSH Settings → "Updream Credits". Five tabs:

### Overview / Account / CLI / Providers

- **Overview**: per-platform balances, today's usage, recent spending and the spending chart.
- **Account**: log in to Updream in-panel (Key stored in DSH credentials), clear the saved Key.
- **CLI**: check CLI install status, one-click install (official CDN + SHA256 verification), set an offline package path or custom URL (whitelisted official HTTPS domains only).
- **Providers**: list of connected platforms and the widget's default display item; enable/disable providers.

### Generation settings & credit limit

In the `Generation` tab, set a **default model and parameters** for image / video / music (resolution, duration, aspect ratio, bitrate mode, format, quality — shown according to each model's supported enums, with unsupported fields hidden).

- **How it applies**: when the model calls `generate` without an explicit model/parameters, the plugin fills in these panel defaults; explicitly passed values always win. The output notes "applied panel defaults", "estimated ~N credits" and "actual spend M credits".
- **Per-call credit limit**: if the estimate exceeds the limit, submission is rejected before hitting the server — no credits charged; `0` disables the check.
- Parameters are **estimated in real time** as you edit, using the official price table.

### Generation model selector beside the chat box

Mounted at `conversation.input.left` (left of the tool row, `list` slot) — **added alongside, never replacing** the host chat model selector. Pick image/video/music models and parameters, see a live estimate, and save to the same config used by the settings panel.

### Desktop pet: sounds, playlist, MV, lyrics

Clicking the pet toggles three sound modes:

- **Off**: silent.
- **Normal**: a short "head pat" sound (same as dsh-whale-widget, bundled at `assets/sound/press.mp3`).
- **Music**: each click plays the next slice (default 0.55s); rapid clicks chain into a song, pausing over 1.5s resets to the start. Audio supports HTTP Range and uses Web Audio pre-decoding to avoid `<audio>` seek issues.

The `Desktop Pet` tab manages:

- **Playlist**: import multiple audio files or MP4s with MV, switch the current track, remove items. Files live in `~/.dsh/updream-credits/sound/` and survive plugin upgrades.
- **MV mini-window**: imported MP4s keep the original video as MV (audio track extracted separately). The muted window shows video only, positioned above-left of the pet, 320px wide, **visible only while music plays** and hidden automatically when it stops.
- **Lyrics**: read embedded audio lyric tags first (ffmpeg `ffmetadata` `lyric=`), otherwise fall back to local faster-whisper ASR; in music mode a click shows the matching lyric line in the bubble. Note: whisper's singing recognition is limited — embedded tags remain the preferred source.

---

## Price table & credit estimation

- **Source**: Updream's official "Credit Pricing" page (image / video / audio tabs), scraped to `lib/prices.raw.json`, then `build_prices.py` generates `lib/prices.json`.
- **Matching**: strict label matching + manually reviewed aliases only; no fuzzy matching — testing showed fuzzy matching misassigned Seedance 2.0 Fast to sed2 and Kling 2.5 to Turbo, and a wrong price is worse than no price.
- **Conservative**: take the higher price when several tiers match; unknown video duration is estimated at 5 seconds with a note.
- **No match**: returns `noPrice`; the panel can be set to allow or block when no price table exists (default: allow with a hint).
- Rebuild with `python build_prices.py` when the official pricing changes.

---

## Connect other platforms (no code changes)

Just add an entry under `config.providers` in `cordis.patch.yml`. Four `kind` values are supported:

| kind | Description |
|---|---|
| `cli` | Run a command, treat stdout as JSON, read balance at `creditsPath` |
| `command` | Alias of `cli` |
| `http` | Call an HTTP endpoint, read balance at `creditsPath`; Bearer can use a credential reference |
| `deepseekAccount` | Use DSH's built-in account service |

```yaml
providers:
  - id: updream            # cli: run a command, inject credential into env
    kind: cli
    command: ['updream', 'auth', 'status']
    apiKeyEnv: UPDREAM_API_KEY
    creditsPath: data.credits.balance_credits
  - id: seed-ark           # http: Volcengine Ark balance API, Bearer via credential reference
    kind: http
    # ⚠ url and creditsPath are example structures, not verified; check the vendor docs before use
    url: https://ark.cn-beijing.volces.com/api/v3/quota
    headers: { Authorization: 'Bearer {key}', $key: SEED_ARK_API_KEY }
    creditsPath: data.total
    unit: CNY
    enabled: false
  - id: deepseek           # DSH built-in account service
    kind: deepseekAccount
    enabled: false
```

Credentials always use **reference names** (uppercase, ending in `_API_KEY` / `_KEY` / `_TOKEN`); plaintext goes only into the DSH credentials service, never into config or the browser.

---

## Security

- **Credentials never touch disk**: the panel-login Key is stored in the DSH credentials service (reference `UPDREAM_API_KEY`) and injected into the child-process env after resolution. DSH strips credential-type env vars, so injection must be explicit rather than inherited. The Key never enters shell history, chat, logs or plugin files.
- **Trusted one-click install**: downloads from the official CDN by default, verified against official `SHA256SUMS` before landing; verification failure or a missing manifest is always refused (fail-closed); custom URLs limited to a whitelist of official HTTPS domains.
- **Route trust guard**: `/dsh-updream/api/*` checks loopback + same-origin + optional connection validation; unauthenticated requests get 403 fail-closed. The widget can read/write Key state but is not exposed to arbitrary sites.
- **Output redaction**: `api_key` in CLI output is redacted — never paste a full key into any file or reply.

---

## Configuration reference

Main fields under `config` in `cordis.patch.yml`:

| Field | Default | Description |
|---|---|---|
| `executable` | `''` (falls back to `updream` on PATH) | CLI executable path |
| `defaultTimeoutMs` | `600000` | Default tool timeout (ms) |
| `selected` | `updream` | Provider id shown by default in the widget |
| `installVersion` | `0.2.0` | CLI version for one-click install |
| `installBaseUrl` | Official CDN | Custom install source base URL |
| `installAllowedHosts` | Official host whitelist | Hosts allowed for custom URLs |
| `providers` | See file | Provider list, four kinds |

Full comments are in [`cordis.patch.yml`](./cordis.patch.yml).

---

## Known limitations

- **Spending accounting** only works when a balance can be read both before and after a generate command; if the balance endpoint fails, that run is not recorded — no numbers are invented.
- **Bubbles and records are in-memory** and cleared on restart; a persistent ledger (daily reconciliation) is not implemented.
- **The pet is a built-in SVG**; to use AI-generated art, replace the file in `assets/` keeping the name `musume.svg`.
- **The web canvas does not auto-refresh**; refresh the page after generation to see results.
- The price table depends on the official pricing page and may return `noPrice` after model updates; rebuild as described above.

---

## Development

```bash
# Unit / end-to-end tests (Node required)
node test.mjs
node test-e2e.mjs

# Rebuild price table when official pricing changes (Python required)
python build_prices.py

# Re-cut the pet sticker (Python + numpy/scipy/PIL; pass the source image path)
python cut_pet.py <source-image-path>
```

CI runs both test suites on Node 20 and 22 via GitHub Actions.

---

## Directory structure

```
dsh-updream/
├── index.js            # Host half: tool registration, routes, credentials, CLI calls, accounting
├── client.js           # Browser half: pet widget, settings panel, generation model selector
├── cordis.patch.yml    # Bundle patch: CLI path, multi-platform providers
├── lib/
│   ├── cli.js          # CLI status & one-click install (download + SHA256 verification)
│   ├── providers.js    # Multi-platform balance reads (cli/http/deepseekAccount), credential resolution
│   ├── pricing.js      # Credit estimation & limit enforcement
│   ├── results.js      # Generation result parsing
│   ├── sound.js        # Playlist, MV, lyrics (ffmpeg + faster-whisper)
│   ├── store.js        # Local settings storage
│   ├── models.json     # Model list snapshot (fallback when CLI is unavailable)
│   ├── prices.json     # Price table (generated by build_prices.py)
│   └── prices.raw.json # Raw scrape of the official pricing page
├── assets/             # Pet stickers, sounds
├── locale/             # zh.json / en.json
├── skills/             # updream-cli skill description
├── test.mjs            # Unit tests
├── test-e2e.mjs        # End-to-end tests
├── build_prices.py     # Price table rebuild script
└── cut_pet.py          # Sticker cut-out (reproducible)
```

---

## License

[MIT](./LICENSE) © dsh-updream contributors

> This project is a third-party integration for Updream and DeepSeek Harness and is not affiliated with Updream officially. Using Updream services is subject to its official terms; generation consumes Updream credits.

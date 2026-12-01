# AGENTS.md

Engineering rules and architecture guide for AI agents working in **Landing**.

## Architecture

Monorepo with two independent runtimes:

- **`apps/web`** (`@landing/web`): Bun + Vite 8 + React 19 + TypeScript 7 + Tailwind CSS v4 + Hono + Drizzle ORM (`drizzle-orm/d1`), targeting Cloudflare Workers Free Tier (Static Assets + D1 with in-row JSON ring buffers + Cron Edge Prober `*/5 * * * *`).
  - `src/shared/schemas.ts`: Zod v4 single source of truth for API schemas and inferred types.
  - `src/worker/`: Hono API (`index.ts`), Drizzle D1 schema (`schema.ts` — 3 lean tables: `nodes`, `web_services`, `signals`), D1 persistence with isolate-cached idempotent `ensureSchema()` (`db.ts`), Web Crypto SHA-256 + `timingSafeEqual` auth (`auth.ts`), edge HTTP prober (`prober.ts`), demo fallback (`seed.ts`).
  - `src/client/`: Responsive bilingual (EN / ZH via `i18next` + `react-i18next`) SPA with in-page `ADMIN_TOKEN` management UI (`AdminModal`, add/delete services, edit node quotas, remove nodes), using `@tanstack/react-query`, `lucide-react`, `clsx` + `tailwind-merge` (`utils/cn.ts`).
- **`apps/agent`** (`landing-agent`): Rust 1.99 (Edition 2024) static VPS telemetry, reboot-safe monthly RX/TX traffic-quota (`both` | `out` | `in`), optional regional HTTP probe agent, and English-only btop-style Ratatui TUI (`landing-agent tui`).
  - Uses `sysinfo 0.40`, `ratatui 0.30` (`crossterm`), `reqwest 0.13` (`rustls` only, no OpenSSL), `toml 1.2`, `backon`, `tempfile`, `futures-util`, `clap`, `anyhow`, `tracing`.
- **`scripts/`**:
  - `install-agent.sh`: Linux VPS one-line installer (`amd64` / `arm64`, SHA-256 verification, hardened `systemd` unit, `--uninstall`).
  - `build-agent-release.sh`: Local / cross static musl packager (`--native`, `--publish`).
- **`.github/` & `lefthook.yml`**:
  - `.github/workflows/ci.yml`: Push/PR CI checks (Web `tsc` / `biome` / `knip` / `vite build`, Agent `rustfmt` / `clippy` / `test`, shell script lint).
  - `.github/workflows/release-agent.yml`: Tag-driven Rust Agent static musl (`cross-rs`) build & release workflow.
  - `.github/dependabot.yml`: Weekly grouped updates for GitHub Actions, Bun, and Cargo.
  - `lefthook.yml`: Parallel Git `pre-commit` (Biome, `rustfmt`, `bash -n`) and `pre-push` (`tsc`, `knip`, `clippy`, `cargo test`) hooks.

## Deployment Boundaries (Do Not Violate)

1. **Web / Cloudflare Worker**: Deployed strictly via **Cloudflare Dashboard GitHub Integration (Workers Builds)**.
   - NEVER add a GitHub Actions workflow to deploy Cloudflare Workers.
   - Keep `bun.lock` at repo root and preserve root scripts `cf:build` / `cf:deploy` (Cloudflare builds from Root directory `/`).
   - Keep `database_id` omitted in `apps/web/wrangler.jsonc` so Cloudflare Automatic Provisioning creates/binds `landing-db`.
   - Keep `ensureSchema()` in `apps/web/src/worker/db.ts` safe and idempotent.
2. **Rust Agent (`apps/agent`)**: Released via `agent-v*` Git tags in `.github/workflows/release-agent.yml`.
   - **Prerelease / test tags** (e.g. `agent-v0.1.0-rc.1`, `agent-v0.1.0-beta.1`, `agent-v0.1.0-test`): runs `clippy` + `test` + builds `x86_64-unknown-linux-musl` and `aarch64-unknown-linux-musl` ONLY. Never uploads artifacts, creates releases, or publishes crates.
   - **Stable tags** (strict regex `^agent-v[0-9]+\.[0-9]+\.[0-9]+$`): verifies tag matches `apps/agent/Cargo.toml` `version`, builds both musl targets, runs two least-privilege parallel release jobs:
     - `github-release` (`contents: write`): publishes GitHub Release (`.tar.gz` + `.sha256` via `GITHUB_TOKEN`).
     - `publish-crate` (`contents: read`, `id-token: write`): uses **crates.io Trusted Publishing (OIDC)** via `rust-lang/crates-io-auth-action@v1` (no long-lived `CARGO_REGISTRY_TOKEN` secret stored in GitHub; automatically skips if that version already exists on crates.io).

## Commands

Run from repo root:

```bash
bun run check          # Full gate: tsc + biome + knip + cargo clippy (-D warnings) + cargo test
bun run dev            # Local Vite + Cloudflare Worker + local D1 dev server
bun run cf:build       # Production build (TypeScript + Worker + SPA)
bun run format         # Auto-format & fix with Biome
bun run cf-typegen     # Regenerate apps/web/worker-configuration.d.ts after wrangler.jsonc changes
bun run agent:package  # Verify crates.io package tarball & compile check
bun run agent:release  # Local musl release build (pass -- --publish to upload)
```

Always run `bun run check` after code changes and confirm 0 errors/warnings.

## Coding Conventions

- **Minimal comments**: Write clean, self-explanatory code. Do not add redundant, obvious, or narrative comments.
- **Prefer proven libraries over custom boilerplate**: Keep validation in Zod (`@hono/zod-validator`), async state in TanStack Query, class merging in `cn()`, retries in `backon`, atomic writes in `tempfile`, formatting/linting in Biome, dead-code checks in zero-config `knip`.
- **Keep dependencies modern and clean**:
  - `apps/web`: `knip` must report 0 unused files, exports, or dependencies; `biome check` and `tsc -b --noEmit` must pass cleanly.
  - `apps/agent`: `[lints.rust] unused_crate_dependencies = "warn"` and strict Clippy lints (`perf`, `redundant_clone`, `needless_collect`) are enforced with `-D warnings`.
- **Workers & Security hygiene**:
  - Cancel unread `Response.body` streams in `apps/web/src/worker/prober.ts`.
  - Use constant-time secret comparison in `apps/web/src/worker/auth.ts`.
  - Never commit secrets, `.dev.vars`, `config.toml`, or `state.json`.
- **UI**: Preserve cross-device responsiveness (desktop / tablet / mobile) and the minimalist Porcelain Slate (light) + Obsidian Studio (dark) visual system.

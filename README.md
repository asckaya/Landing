# Landing

English | [简体中文](./README.zh-CN.md)

> Modern, cross-device responsive VPS compute, monthly traffic-quota (`in` / `out` / `both`), and Web service monitoring platform.

- **Web + Edge API (`apps/web`)**: Bun + Vite 8 + React 19 + TypeScript 7 + Tailwind CSS v4 + Hono + Drizzle ORM + `i18next` (EN / 中文), deployed natively via **Cloudflare Workers Builds (GitHub integration)** with Workers Static Assets, D1 auto-provisioning, and Cron edge prober.
- **VPS Telemetry Agent (`apps/agent`)**: **Rust 1.99 (Edition 2024)** single static binary with reboot-safe monthly RX/TX traffic accounting, optional regional HTTP probes, and an interactive **btop-inspired Ratatui TUI** (`landing-agent tui`).

---

## Preview

### Web Dashboard (Porcelain Slate / Obsidian Studio)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/preview-web-dark-en.png" />
  <source media="(prefers-color-scheme: light)" srcset="./docs/preview-web-light-en.png" />
  <img alt="Landing Web Dashboard" src="./docs/preview-web-light-en.png" />
</picture>

### Agent Terminal TUI (`landing-agent tui`)

![Landing Agent TUI](./docs/preview-tui.png)

---

## Monitoring Configuration (Private in Cloudflare D1)

Everything sensitive stays inside your Cloudflare account — zero private domains or VPS IPs in Git:

- **Web Services (Manage Directly in Web UI)**: Click the lock icon in the top bar, enter your `ADMIN_TOKEN` (verified against Cloudflare Worker), then add or remove HTTP/HTTPS/WSS/TCP endpoints right on the dashboard. Stored privately in Cloudflare D1 and probed automatically every 5 minutes by Cron.
- **VPS Nodes (Push Auto-Registration)**: Each VPS runs `landing-agent` with its local `/etc/landing-agent/config.toml` and pushes telemetry every 20s to `/api/agent/ingest` using `AGENT_TOKEN`. Nodes auto-register in D1 on first heartbeat and turn offline automatically if heartbeats stop for > 90s.
- **Cloudflare Workers Free Tier Ready**: Uses **Drizzle ORM + D1** with in-row JSON ring buffers (3 lean tables, 1 D1 write per heartbeat, ~50 rows scanned per dashboard load) — comfortably runs **10–15+ VPS nodes & 20+ Web endpoints** well inside Cloudflare's Free Tier (`100k req/day`, `100k D1 writes/day`, `5M D1 reads/day`).

---

## Project Structure

```text
Landing/
├── apps/
│   ├── web/                    # Cloudflare Workers full-stack app (React 19 SPA + Hono + Drizzle + D1)
│   │   ├── wrangler.jsonc      # Workers Static Assets + D1 auto-provisioning + Cron + Observability
│   │   ├── vite.config.ts      # @cloudflare/vite-plugin + React + Tailwind v4
│   │   ├── migrations/         # D1 SQL schema (also auto-bootstrapped via ensureSchema)
│   │   └── src/
│   │       ├── shared/         # Zod v4 schemas and shared TypeScript types
│   │       ├── worker/         # Hono API, Drizzle ORM D1 schema, Web Crypto auth, Cron prober
│   │       └── client/         # Responsive EN/ZH SPA (desktop / tablet / mobile)
│   └── agent/                  # Rust 2024 lightweight VPS telemetry agent & Ratatui TUI
│       ├── Cargo.toml
│       ├── config.example.toml
│       ├── systemd/            # Hardened systemd unit
│       └── src/                # sysinfo collector, reboot-safe cycle traffic, rustls client, btop-style TUI
├── docs/                       # Web & TUI preview screenshots
├── scripts/                    # Agent installer and build scripts
├── AGENTS.md                   # Engineering rules and architecture guide
├── package.json                # Bun workspaces root scripts
└── bun.lock                    # Bun lockfile (auto-detected by Cloudflare Workers Builds)
```

---

## Deploy via Cloudflare Workers Builds (GitHub Integration)

Connect this repository directly in the Cloudflare Dashboard for automatic deploys on every `git push`:

1. Open **Cloudflare Dashboard → Compute (Workers) → Workers & Pages → Create → Import a repository** and select this repo.
2. Set **Build configuration**:
   - **Worker name**: `landing-monitor` (matches `apps/web/wrangler.jsonc`)
   - **Root directory**: `/` (auto-detects root `bun.lock` and installs with Bun)
   - **Build command**: `bun run cf:build`
   - **Deploy command**: `bun run cf:deploy`
   - **Build watch paths (Include)**: `apps/web/**`, `package.json`, `bun.lock`
3. Add encrypted secrets under **Settings → Variables and Secrets**:
   - `AGENT_TOKEN`: strong random token used by `landing-agent` for push authentication
   - `ADMIN_TOKEN`: unlocks Web UI management (add/delete services, edit node quotas, remove nodes)
4. Deploy. `wrangler.jsonc` uses **Cloudflare D1 Automatic Provisioning** to create and bind `landing-db` automatically, and the Worker initializes tables on first write.

---

## Local Development & Agent TUI

```bash
# Install workspace dependencies
bun install

# Start local Vite + Cloudflare Worker + local D1 dev server
bun run dev

# Full quality gate (tsc + Biome + Knip + Cargo Clippy + Cargo test)
bun run check

# Production build (SPA + Worker)
bun run build

# Launch local btop-style Ratatui TUI (auto-reads /etc/landing-agent/config.toml if present)
cargo run --manifest-path apps/agent/Cargo.toml -- tui
```

## License

[MIT](./LICENSE)

# landing-agent

Ultra-lightweight Rust (Edition 2024) VPS telemetry, monthly traffic-quota (`both` / `out` / `in`), and regional HTTP probe agent for **Landing**.

## Install on Linux VPS (Recommended — Prebuilt Static Binary)

```bash
curl -fsSL https://raw.githubusercontent.com/asckaya/Landing/main/scripts/install-agent.sh \
  | sudo sh -s -- \
      --repo asckaya/Landing \
      --endpoint https://landing-monitor.your-subdomain.workers.dev \
      --token YOUR_AGENT_TOKEN \
      --id nrt-01 \
      --name "Tokyo Core 01" \
      --billing-mode both \
      --quota-gb 4096 \
      --reset-day 1
```

## Install via Cargo

```bash
# Fast prebuilt binary download from GitHub Releases
cargo binstall landing-agent

# Or compile from source on machines with Rust 1.99+
cargo install landing-agent
```

## Interactive TUI Dashboard

```bash
# Launch live Ratatui dashboard (auto-reads /etc/landing-agent/config.toml if present)
landing-agent tui

# Aliases: landing-agent top / landing-agent status
landing-agent tui --interval 2 --probes
```

Keybindings: `q` / `Esc` quit · `Space` pause/resume · `m` switch billing mode (`both` / `out` / `in`) · `r` refresh · `+`/`-` adjust interval.

## Local Dry Run

```bash
landing-agent --dry-run
```

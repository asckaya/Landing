# Landing

[English](./README.md) | 简体中文

> 现代化、跨端响应式的 VPS 计算节点、月度流量限额（入站 / 出站 / 双向混合）与 Web 服务探测监控平台。

- **Web + 边缘 API（`apps/web`）**：Bun + Vite 8 + React 19 + TypeScript 7 + Tailwind CSS v4 + Hono + Drizzle ORM + `i18next`（中英双语），原生适配 **Cloudflare Workers Builds（GitHub 绑定自动部署）** + Workers Static Assets + D1 自动配置 + Cron 边缘探针。
- **VPS 采集 Agent（`apps/agent`）**：最新 **Rust 1.99（Edition 2024）** 单二进制程序，内置跨重启防清零的月度 RX/TX 流量周期统计、可选区域 Web 探针，以及内置 **仿 btop 风格的 Ratatui 终端 TUI（`landing-agent tui`）**。

---

## 界面预览

### Web 监控面板（浅瓷 Porcelain Slate / 深墨 Obsidian Studio）

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/preview-web-dark-zh.png" />
  <source media="(prefers-color-scheme: light)" srcset="./docs/preview-web-light-zh.png" />
  <img alt="Landing Web 监控面板" src="./docs/preview-web-light-zh.png" />
</picture>

### Agent 终端 TUI（`landing-agent tui`）

![Landing Agent TUI](./docs/preview-tui.png)

---

## 监控项配置与 Free Tier 架构

所有私有域名、服务清单与节点信息全部保存在你的 Cloudflare 账户内，**公开仓库不存任何私有资产**：

- **Web 服务（页面内直接管理）**：点击顶部锁图标输入 `ADMIN_TOKEN` 解锁管理模式，即可在页面直接新增 / 删除 HTTP(S) / WSS / TCP 监控端点，数据私有持久化在 Cloudflare D1 中，Cron 每 5 分钟自动边缘探测。
- **VPS 节点（Agent 主动推送自动注册）**：每台 VPS 本地运行 `landing-agent`（读取 `/etc/landing-agent/config.toml`），携带 `AGENT_TOKEN` 每 20 秒推送至 `/api/agent/ingest`；首次上报自动入库，超 90 秒失联自动标记离线，可在管理模式下随时移除下线节点。
- **针对 Cloudflare Workers Free Tier 深度优化**：采用 **Drizzle ORM + D1** 与行内 JSON 环形缓冲（仅 3 张精简表，每次上报仅 1 次 D1 写入、每次看盘仅扫描 ~50 行），轻松在免费额度（每日 10 万请求 / 10 万 D1 写入 / 500 万读取）内长期稳定承载 **10–15+ 台 VPS 与 20+ 个 Web 端点**。

---

## 项目目录结构

```text
Landing/
├── apps/
│   ├── web/                    # Cloudflare Workers 全栈应用（React 19 SPA + Hono + Drizzle + D1）
│   │   ├── wrangler.jsonc      # Workers Static Assets + D1 自动配置 + Cron + Observability
│   │   ├── vite.config.ts      # @cloudflare/vite-plugin + React + Tailwind v4
│   │   ├── migrations/         # D1 SQL 表结构定义（首次写入亦会自动 ensureSchema）
│   │   └── src/
│   │       ├── shared/         # Zod v4 契约与共享 TypeScript 类型
│   │       ├── worker/         # Hono API、Drizzle ORM Schema、Web Crypto 鉴权与定时探针
│   │       └── client/         # 中英双语跨端响应式 UI（桌面 / 平板 / 手机）
│   └── agent/                  # Rust 2024 轻量 VPS 遥测 Agent 与 Ratatui TUI
│       ├── Cargo.toml
│       ├── config.example.toml
│       ├── systemd/            # 生产级 systemd 服务单元
│       └── src/                # sysinfo 采集、周期流量防重启累加、rustls 上报与 TUI 仪表盘
├── docs/                       # Web 与 TUI 预览截图
├── scripts/                    # Agent 安装与打包脚本
├── AGENTS.md                   # AI Agent 协作与工程规范
├── package.json                # Bun Workspaces 根编排脚本
└── bun.lock                    # Bun 锁文件（Cloudflare Builds 自动识别）
```

---

## Cloudflare Dashboard 绑定 GitHub 自动部署

直接在 Cloudflare 控制台绑定本仓库即可实现 `git push` 自动构建上线：

1. 打开 **Cloudflare Dashboard → Compute (Workers) → Workers & Pages → Create → Import a repository**，选择本仓库。
2. 在 **Build configuration** 中填写：
   - **Project / Worker name**：`landing-monitor`（与 `apps/web/wrangler.jsonc` 中的 `name` 一致）
   - **Root directory**：保持默认 `/`（自动识别根目录 `bun.lock` 并使用 Bun 安装依赖）
   - **Build command**：`bun run cf:build`
   - **Deploy command**：`bun run cf:deploy`
   - **Build watch paths（Include）**：`apps/web/**`, `package.json`, `bun.lock`
3. 在 **Settings → Variables and Secrets** 中添加加密 Secret：
   - `AGENT_TOKEN`：自定义高强度随机字符串（供 Rust Agent 上报鉴权）
   - `ADMIN_TOKEN`：解锁 Web 页面管理模式（增删监控服务、调整流量配额、移除下线节点）
4. 点击部署即可。`wrangler.jsonc` 采用 **Cloudflare D1 自动配置（Automatic Provisioning）**，首次部署会自动创建并绑定 `landing-db`，Worker 首次写入时会自动建表。

---

## 本地开发与终端 TUI

```bash
# 安装依赖
bun install

# 启动本地开发（含 Cloudflare Vite Plugin 与本地 D1 模拟）
bun run dev

# 一键全量校验（TypeScript + Biome + Knip + Rust Clippy + 单元测试）
bun run check

# 构建 Web + Worker
bun run build

# 启动本地仿 btop 风格终端 TUI（存在 /etc/landing-agent/config.toml 时自动读取）
cargo run --manifest-path apps/agent/Cargo.toml -- tui
```

## 开源协议

[MIT](./LICENSE)

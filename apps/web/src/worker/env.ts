// Runtime secrets and Dashboard-managed vars (preserved via `keep_vars: true`).
// Bindings and static vars come from `worker-configuration.d.ts` (`wrangler types`).
interface RuntimeConfig {
  AGENT_TOKEN?: string;
  ADMIN_TOKEN?: string;
  DEMO_FALLBACK?: string;
}

export type WorkerEnv = Env & RuntimeConfig;

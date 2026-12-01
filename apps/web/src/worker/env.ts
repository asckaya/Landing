// Runtime secrets injected via `wrangler secret put` or local `.dev.vars`.
// Bindings and plain vars come from `worker-configuration.d.ts` (`wrangler types`).
interface RuntimeSecrets {
  AGENT_TOKEN?: string;
  ADMIN_TOKEN?: string;
}

export type WorkerEnv = Env & RuntimeSecrets;

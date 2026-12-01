import type { CreateServiceRequest, QuotaUpdateRequest, TelemetrySnapshot } from "../shared/types";

function authHeaders(token?: string, json = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (json) headers["Content-Type"] = "application/json";
  if (token?.trim()) headers.Authorization = `Bearer ${token.trim()}`;
  return headers;
}

export async function fetchTelemetry(): Promise<TelemetrySnapshot> {
  const res = await fetch("/api/telemetry", {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`Telemetry request failed (${res.status})`);
  }
  return (await res.json()) as TelemetrySnapshot;
}

export async function verifyAdminToken(token: string): Promise<boolean> {
  const res = await fetch("/api/admin/verify", {
    headers: authHeaders(token),
  });
  return res.ok;
}

export async function patchNodeQuota(
  nodeId: string,
  patch: QuotaUpdateRequest,
  token?: string,
): Promise<void> {
  const res = await fetch(`/api/nodes/${encodeURIComponent(nodeId)}/quota`, {
    method: "PATCH",
    headers: authHeaders(token, true),
    body: JSON.stringify(patch),
  });
  if (!res.ok) {
    throw new Error(`Quota update failed (${res.status})`);
  }
}

export async function deleteVpsNode(nodeId: string, token?: string): Promise<void> {
  const res = await fetch(`/api/nodes/${encodeURIComponent(nodeId)}`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(`Node delete failed (${res.status})`);
  }
}

export async function createWebService(
  body: CreateServiceRequest,
  token?: string,
): Promise<{ id: string }> {
  const res = await fetch("/api/services", {
    method: "POST",
    headers: authHeaders(token, true),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Service creation failed (${res.status})`);
  }
  return (await res.json()) as { id: string };
}

export async function deleteWebService(serviceId: string, token?: string): Promise<void> {
  const res = await fetch(`/api/services/${encodeURIComponent(serviceId)}`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(`Service delete failed (${res.status})`);
  }
}

export async function triggerEdgeProbes(token?: string): Promise<{ probed: number }> {
  const res = await fetch("/api/services/probe", {
    method: "POST",
    headers: authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(`Probe trigger failed (${res.status})`);
  }
  return (await res.json()) as { probed: number };
}

export async function clearSignals(token?: string): Promise<{ cleared: number }> {
  const res = await fetch("/api/signals", {
    method: "DELETE",
    headers: authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(`Clear signals failed (${res.status})`);
  }
  return (await res.json()) as { cleared: number };
}

import type {
  CreateNotificationChannelRequest,
  CreateServiceRequest,
  NotificationChannelView,
  NotificationTestResult,
  QuotaUpdateRequest,
  TelemetrySnapshot,
  UpdateNotificationChannelRequest,
} from "../shared/types";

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

export async function fetchNotificationChannels(
  token?: string,
): Promise<NotificationChannelView[]> {
  const res = await fetch("/api/notifications", {
    headers: authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(`Notification channels request failed (${res.status})`);
  }
  const data = (await res.json()) as { channels: NotificationChannelView[] };
  return data.channels;
}

export async function createNotificationChannel(
  body: CreateNotificationChannelRequest,
  token?: string,
): Promise<NotificationChannelView> {
  const res = await fetch("/api/notifications", {
    method: "POST",
    headers: authHeaders(token, true),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Create notification channel failed (${res.status})`);
  }
  const data = (await res.json()) as { channel: NotificationChannelView };
  return data.channel;
}

export async function updateNotificationChannel(
  id: string,
  patch: UpdateNotificationChannelRequest,
  token?: string,
): Promise<void> {
  const res = await fetch(`/api/notifications/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: authHeaders(token, true),
    body: JSON.stringify(patch),
  });
  if (!res.ok) {
    throw new Error(`Update notification channel failed (${res.status})`);
  }
}

export async function deleteNotificationChannel(id: string, token?: string): Promise<void> {
  const res = await fetch(`/api/notifications/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(`Delete notification channel failed (${res.status})`);
  }
}

export async function testNotificationChannel(
  id: string,
  token?: string,
): Promise<NotificationTestResult> {
  const res = await fetch(`/api/notifications/${encodeURIComponent(id)}/test`, {
    method: "POST",
    headers: authHeaders(token),
  });
  const data = (await res.json().catch(() => null)) as NotificationTestResult | null;
  if (data && typeof data.ok === "boolean") {
    return data;
  }
  throw new Error(`Test notification failed (${res.status})`);
}

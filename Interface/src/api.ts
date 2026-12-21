import type {
  AssetDetailResponse,
  GraphResponse,
  GuardrailLog,
  GuardrailReport,
} from '@/types'

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  })
  if (!res.ok) {
    let detail = `Request failed (${res.status})`
    try {
      const err = await res.json()
      if (err?.detail) detail = String(err.detail)
    } catch {
      // ignore
    }
    throw new Error(detail)
  }
  return res.json() as Promise<T>
}

export const api = {
  getGraph: (role: string) => request<GraphResponse>(`/api/graph?role=${encodeURIComponent(role)}`),

  getAssetDetail: (assetId: string, role: string) =>
    request<AssetDetailResponse>(`/api/assets/${encodeURIComponent(assetId)}?role=${encodeURIComponent(role)}`),

  parseSql: (payload: { sql: string; dialect?: string; actor_role: string }) =>
    request<{ added_nodes: number; added_edges: number }>('/api/lineage/parse', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  simulateGuardrail: (payload: { target_node?: string; sql?: string; actor_role: string }) =>
    request<GuardrailReport>('/api/guardrail/simulate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getGuardrailLogs: () => request<{ logs: GuardrailLog[] }>('/api/guardrail/logs'),

  resetDemo: () => request<{ seeded: boolean }>('/api/demo/reset', { method: 'POST' }),
}

export async function saveTreeState(
  treeId: string,
  nodes: unknown[],
  edges: unknown[],
  label = "Manual Save"
) {
  const res = await fetch("http://127.0.0.1:8000/api/states/save", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      tree_id: treeId,
      nodes,
      edges,
      label,
    }),
  });

  if (!res.ok) {
    throw new Error("Failed to save state");
  }
  return res.json();
}

export interface SavedVersionMeta {
  version_id: string;
  label: string;
  created_at: string;
}

export async function listTreeStates(treeId: string): Promise<SavedVersionMeta[]> {
  const res = await fetch(`http://127.0.0.1:8000/api/states/list/${treeId}`);
  if (!res.ok) {
    throw new Error("Failed to list saved states");
  }
  return res.json();
}

export async function loadTreeState(treeId: string, versionId: string) {
  const res = await fetch(`http://127.0.0.1:8000/api/states/load/${treeId}/${versionId}`);
  if (!res.ok) {
    throw new Error("Failed to load saved state");
  }
  return res.json();
}

export async function deleteTreeState(treeId: string, versionId: string) {
  const res = await fetch(`http://127.0.0.1:8000/api/states/delete/${treeId}/${versionId}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw new Error("Failed to delete saved state");
  }
  return res.json();
}

export interface AddAssetPayload {
  id: string;
  layer: string;
  asset_type: string;
  description?: string;
  connect_from?: string;
  connect_to?: string;
}

export async function addAsset(payload: AddAssetPayload) {
  const res = await fetch("http://127.0.0.1:8000/api/assets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error("Failed to add asset");
  }
  return res.json();
}

export async function deleteAsset(assetId: string) {
  const res = await fetch(`http://127.0.0.1:8000/api/assets/${encodeURIComponent(assetId)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw new Error("Failed to delete asset");
  }
  return res.json();
}
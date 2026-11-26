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

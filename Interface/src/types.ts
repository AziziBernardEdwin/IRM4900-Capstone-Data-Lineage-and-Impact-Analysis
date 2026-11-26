export type AssetLayer = 'source' | 'transformation' | 'warehouse' | 'consumption'
export type GuardrailDecision = 'AUTO_APPROVE' | 'WARN_CONFIRM' | 'BLOCKED'

export interface ColumnMeta {
  name: string
  type: string
  is_pii: boolean
  masked?: boolean
  sample?: string
}

export interface DataAsset {
  id: string
  name: string
  asset_type: string
  layer: AssetLayer
  schema_name: string
  description: string
  owner: string
  sensitivity: 'public' | 'internal' | 'confidential' | 'pii'
  columns: ColumnMeta[]
  transformation_sql: string
  masking_applied?: boolean
  upstream_count?: number
  downstream_count?: number
}

export interface LineageFlowNode {
  id: string
  type: string
  position: { x: number; y: number }
  data: DataAsset
}

export interface LineageFlowEdge {
  id: string
  source: string
  target: string
  label: string
}

export interface RolePolicy {
  role_id: string
  display_name: string
  can_view_pii: boolean
  can_ingest: boolean
  can_override_block: boolean
}

export interface GraphResponse {
  nodes: LineageFlowNode[]
  edges: LineageFlowEdge[]
  metrics: {
    node_count: number
    edge_count: number
    is_dag: boolean
    pii_assets: number
  }
  active_role: RolePolicy
  storage_backend: string
}

export interface AssetDetailResponse {
  asset: DataAsset
  upstream: string[]
  downstream: string[]
  active_role: RolePolicy
}

export interface GuardrailReport {
  target_node: string
  decision: GuardrailDecision
  risk_score: number
  direct_dependents: string[]
  cascading_dependents: string[]
  broken_edges: string[]
  message: string
}

export interface GuardrailLog {
  id: number
  target_asset_id: string
  sql_statement: string
  decision: GuardrailDecision
  risk_score: number
  direct_count: number
  cascading_count: number
  actor_role: string
  message: string
  created_at: string
}

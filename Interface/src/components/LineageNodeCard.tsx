import { Handle, Position, type NodeProps } from '@xyflow/react'
import { BarChart3, Code2, Database, Layers, Lock, ShieldAlert } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import type { DataAsset } from '@/types'

export type HighlightRole =
  | 'none'
  | 'selected'
  | 'upstream'
  | 'downstream'
  | 'sim-target'
  | 'sim-direct'
  | 'sim-cascade'
  | 'dimmed'

export interface LineageNodeData extends DataAsset {
  [key: string]: unknown
  highlightRole?: HighlightRole
}

function AssetIcon({ assetType }: { assetType: string }) {
  const cls = 'h-4 w-4'
  if (assetType === 'pipeline') return <Code2 className={`${cls} text-amber-400`} />
  if (assetType === 'warehouse') return <Layers className={`${cls} text-indigo-400`} />
  if (assetType === 'dashboard' || assetType === 'report') return <BarChart3 className={`${cls} text-emerald-400`} />
  return <Database className={`${cls} text-sky-400`} />
}

export function LineageNodeCard({ data }: NodeProps) {
  const node = data as LineageNodeData
  const role: HighlightRole = node.highlightRole || 'none'

  const stateStyle: Record<HighlightRole, string> = {
    none: 'border-border bg-card/95 hover:border-primary/45',
    selected: 'border-primary ring-2 ring-primary/35 bg-card shadow-[0_0_20px_rgba(56,189,248,0.22)]',
    upstream: 'border-cyan-500/75 bg-card',
    downstream: 'border-indigo-400/75 bg-card',
    'sim-target': 'border-rose-500 ring-2 ring-rose-500/40 bg-rose-950/40',
    'sim-direct': 'border-amber-400 ring-2 ring-amber-400/35 bg-amber-950/35',
    'sim-cascade': 'border-red-500/90 ring-1 ring-red-500/30 bg-red-950/30',
    dimmed: 'border-border/50 bg-card/50 opacity-35',
  }

  return (
    <div className={cn('w-[258px] rounded-xl border px-3.5 py-3 transition-all cursor-pointer', stateStyle[role])}>
      <Handle type="target" position={Position.Left} className="!h-2.5 !w-2.5 !border-2 !border-background !bg-primary" />

      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary/80 border border-border">
            <AssetIcon assetType={node.asset_type} />
          </div>
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold text-foreground leading-tight">{node.name}</div>
            <div className="truncate text-[11px] text-muted-foreground font-mono mt-0.5">
              {node.schema_name || node.asset_type}
            </div>
          </div>
        </div>

        {role === 'sim-target' && <Badge variant="destructive">Target</Badge>}
        {role === 'sim-direct' && <Badge variant="warning">Direct</Badge>}
        {role === 'sim-cascade' && <Badge variant="destructive">Cascade</Badge>}
      </div>

      <div className="mt-2.5 pt-2 border-t border-border/70 flex items-center justify-between text-[10px]">
        <div className="flex items-center gap-1.5">
          <Badge variant="secondary" className="px-1.5 py-0">
            {node.asset_type}
          </Badge>
          {node.sensitivity === 'pii' && (
            <Badge variant="destructive" className="px-1.5 py-0">
              {node.masking_applied ? <Lock className="h-2.5 w-2.5" /> : <ShieldAlert className="h-2.5 w-2.5" />}
              {node.masking_applied ? 'Masked' : 'PII'}
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2 font-mono text-muted-foreground">
          <span>↑{node.upstream_count ?? 0}</span>
          <span>↓{node.downstream_count ?? 0}</span>
        </div>
      </div>

      <Handle type="source" position={Position.Right} className="!h-2.5 !w-2.5 !border-2 !border-background !bg-primary" />
    </div>
  )
}

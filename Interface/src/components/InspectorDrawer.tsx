import { AlertOctagon, AlertTriangle, Code2, EyeOff, Flame, Lock, ShieldCheck, X } from 'lucide-react'
import { ImpactReportDetails } from '@/components/ImpactReportDetails'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { AssetDetailResponse, GraphResponse, GuardrailReport } from '@/types'

interface InspectorDrawerProps {
  graph: GraphResponse | null
  detail: AssetDetailResponse | null
  loading: boolean
  guardrailReport: GuardrailReport | null
  simulating: boolean
  onClose: () => void
  onSelectAsset: (assetId: string) => void
  onSimulateDeletion: (assetId: string) => void
}

export function InspectorDrawer({
  graph,
  detail,
  loading,
  guardrailReport,
  simulating,
  onClose,
  onSelectAsset,
  onSimulateDeletion,
}: InspectorDrawerProps) {
  if (!detail && !loading) return null

  const asset = detail?.asset
  const activeReport = guardrailReport && asset && guardrailReport.target_node === asset.id ? guardrailReport : null

  return (
    <aside className="w-[360px] shrink-0 border-l border-border bg-card/98 flex flex-col h-full overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <span className="text-xs font-semibold text-foreground">Asset Inspector</span>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      {loading || !asset ? (
        <div className="p-5 text-xs text-muted-foreground">Loading metadata...</div>
      ) : (
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {/* Header */}
          <div>
            <div className="flex items-center gap-1.5 mb-2">
              <Badge variant="default">{asset.asset_type}</Badge>
              <Badge variant="secondary">{asset.layer}</Badge>
              {asset.sensitivity === 'pii' && (
                <Badge variant="destructive">{asset.masking_applied ? 'PII Masked' : 'PII'}</Badge>
              )}
            </div>
            <h3 className="text-base font-semibold text-foreground break-all">{asset.name}</h3>
            <p className="text-muted-foreground mt-1 leading-relaxed">{asset.description}</p>
            <div className="mt-2 text-[11px] text-muted-foreground">
              Owner: <span className="text-foreground font-medium">{asset.owner}</span>
            </div>
          </div>

          {asset.masking_applied && (
            <div className="rounded-lg border border-violet-500/35 bg-violet-500/10 px-3 py-2 text-violet-200 flex items-center gap-2">
              <EyeOff className="h-3.5 w-3.5 text-violet-400 shrink-0" />
              <span>PII columns masked for {detail.active_role.display_name}.</span>
            </div>
          )}

          {/* Simulate Deletion CTA */}
          <Button
            variant="destructive"
            disabled={simulating}
            onClick={() => onSimulateDeletion(asset.id)}
            className="w-full bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 text-white"
          >
            <Flame className="h-4 w-4" />
            {simulating ? 'Simulating...' : 'Simulate Deletion (What-If Guardrail)'}
          </Button>

          {/* Guardrail Result Card */}
          {activeReport && (
            <div
              className={`rounded-xl border p-3 space-y-2 ${
                activeReport.decision === 'BLOCKED'
                  ? 'border-rose-500/50 bg-rose-950/35'
                  : activeReport.decision === 'WARN_CONFIRM'
                    ? 'border-amber-500/50 bg-amber-950/30'
                    : 'border-emerald-500/50 bg-emerald-950/30'
              }`}
            >
              <div className="flex items-center justify-between font-bold">
                <span className="inline-flex items-center gap-1.5">
                  {activeReport.decision === 'BLOCKED' && <AlertOctagon className="h-4 w-4 text-rose-400" />}
                  {activeReport.decision === 'WARN_CONFIRM' && <AlertTriangle className="h-4 w-4 text-amber-400" />}
                  {activeReport.decision === 'AUTO_APPROVE' && <ShieldCheck className="h-4 w-4 text-emerald-400" />}
                  {activeReport.decision}
                </span>
                <span className="font-mono">Risk {activeReport.risk_score}/100</span>
              </div>
              <p className="text-foreground/90 leading-relaxed">{activeReport.message}</p>
              <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                <div className="rounded bg-black/25 p-1.5">
                  <div className="font-bold text-amber-300">{activeReport.direct_dependents.length}</div>
                  <div className="text-[10px] text-muted-foreground">Direct</div>
                </div>
                <div className="rounded bg-black/25 p-1.5">
                  <div className="font-bold text-rose-300">{activeReport.cascading_dependents.length}</div>
                  <div className="text-[10px] text-muted-foreground">Cascading</div>
                </div>
                <div className="rounded bg-black/25 p-1.5">
                  <div className="font-bold text-sky-300">{activeReport.broken_edges.length}</div>
                  <div className="text-[10px] text-muted-foreground">Broken Edges</div>
                </div>
              </div>
              <ImpactReportDetails report={activeReport} graph={graph} />
            </div>
          )}

          {/* Upstream / Downstream */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Upstream ({detail.upstream.length})
              </div>
              {detail.upstream.length > 0 ? (
                detail.upstream.map((id) => (
                  <button
                    key={id}
                    onClick={() => onSelectAsset(id)}
                    className="w-full truncate text-left font-mono text-[11px] rounded border border-border bg-muted/30 hover:border-cyan-400/50 px-2 py-1 cursor-pointer"
                  >
                    {id}
                  </button>
                ))
              ) : (
                <div className="text-muted-foreground italic text-[11px]">Origin source</div>
              )}
            </div>

            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Downstream ({detail.downstream.length})
              </div>
              {detail.downstream.length > 0 ? (
                detail.downstream.map((id) => (
                  <button
                    key={id}
                    onClick={() => onSelectAsset(id)}
                    className="w-full truncate text-left font-mono text-[11px] rounded border border-border bg-muted/30 hover:border-amber-400/50 px-2 py-1 cursor-pointer"
                  >
                    {id}
                  </button>
                ))
              ) : (
                <div className="text-muted-foreground italic text-[11px]">Leaf report</div>
              )}
            </div>
          </div>

          {/* Columns */}
          {asset.columns.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Columns ({asset.columns.length})
              </div>
              {asset.columns.map((c) => (
                <div
                  key={c.name}
                  className="rounded-lg border border-border bg-muted/25 px-2.5 py-1.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {c.masked && <Lock className="h-3 w-3 text-violet-400 shrink-0" />}
                    <span className="font-mono font-medium text-foreground truncate">{c.name}</span>
                    <span className="text-[10px] text-muted-foreground font-mono">{c.type}</span>
                  </div>
                  <span className={`font-mono text-[11px] truncate ${c.masked ? 'text-violet-300' : 'text-emerald-300'}`}>
                    {c.sample ?? '—'}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* SQL Logic */}
          {asset.transformation_sql && (
            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                <Code2 className="h-3.5 w-3.5 text-amber-400" /> Transformation SQL
              </div>
              <pre className="rounded-lg border border-border bg-background/90 p-2.5 text-[11px] font-mono text-sky-200 whitespace-pre-wrap">
                {asset.transformation_sql}
              </pre>
            </div>
          )}
        </div>
      )}
    </aside>
  )
}

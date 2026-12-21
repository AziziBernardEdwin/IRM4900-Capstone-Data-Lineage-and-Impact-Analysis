import { useMemo } from 'react'
import { Download, GitBranch } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { GraphResponse, GuardrailReport } from '@/types'
import { explainImpact, makeImpactExport } from '@/utils/impactPaths'

export function ImpactReportDetails({ report, graph }: { report: GuardrailReport; graph: GraphResponse | null }) {
  const paths = useMemo(() => explainImpact(report, graph?.edges ?? []), [report, graph])
  const downloadReport = () => {
    const now = new Date().toISOString()
    const content = JSON.stringify(makeImpactExport(report, paths, now), null, 2)
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `impact-${report.target_node.replace(/[^a-zA-Z0-9._-]/g, '_')}-${now.slice(0, 10)}.json`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <section className="space-y-3 border-t border-border pt-3" aria-label="Impact report details">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-semibold text-foreground"><GitBranch className="h-4 w-4 text-primary" /> Dependency paths</h3>
        <Button variant="outline" size="xs" onClick={downloadReport}><Download className="h-3.5 w-3.5" /> Export JSON</Button>
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">Affected assets come from the backend guardrail. Each path shows one shortest route in the displayed graph, which may differ from the live database. Simulation does not delete assets.</p>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-border bg-background/60 p-2.5"><span className="text-muted-foreground">Direct</span><div className="mt-1 text-lg font-bold text-amber-300">{paths.filter((p) => p.category === 'direct').length}</div></div>
        <div className="rounded-lg border border-border bg-background/60 p-2.5"><span className="text-muted-foreground">Cascading</span><div className="mt-1 text-lg font-bold text-rose-300">{paths.filter((p) => p.category === 'cascading').length}</div></div>
      </div>
      {paths.length === 0 ? <p className="rounded-lg border border-border p-3 text-muted-foreground">The backend reported no affected downstream assets.</p> : (
        <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
          {paths.map((entry) => (
            <div key={entry.assetId} className="rounded-lg border border-border bg-background/50 p-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1"><span className="font-mono font-semibold break-all">{entry.assetId}</span><Badge variant={entry.category === 'direct' ? 'warning' : 'destructive'}>{entry.category}</Badge></div>
              {entry.path ? <><p className="font-mono text-[11px] leading-relaxed text-muted-foreground break-all">{entry.path.join(' → ')}</p><span className="text-[10px] text-muted-foreground">{entry.path.length - 1} hop{entry.path.length === 2 ? '' : 's'} in displayed graph</span></> : <p className="text-[11px] text-amber-300">No matching path in the displayed graph. Refresh the live graph to investigate.</p>}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

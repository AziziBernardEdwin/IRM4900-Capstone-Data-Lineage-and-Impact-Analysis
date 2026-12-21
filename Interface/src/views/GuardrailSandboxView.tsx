import { useState } from 'react'
import { AlertOctagon, AlertTriangle, ArrowRight, Flame, Play, ShieldCheck } from 'lucide-react'
import { api } from '@/api'
import { ImpactReportDetails } from '@/components/ImpactReportDetails'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { DataAsset, GraphResponse, GuardrailLog, GuardrailReport } from '@/types'

interface GuardrailSandboxViewProps {
  graph: GraphResponse | null
  assets: DataAsset[]
  logs: GuardrailLog[]
  actorRole: string
  report: GuardrailReport | null
  onReportGenerated: (report: GuardrailReport) => void
  onHighlightInGraph: (report: GuardrailReport) => void
  onQuickSimulateNode: (assetId: string) => void
}

const SQL_TESTS = [
  { label: 'DROP raw.users (Blocked)', sql: 'DROP TABLE raw.users;' },
  { label: 'TRUNCATE analytics.fct_revenue', sql: 'TRUNCATE TABLE analytics.fct_revenue;' },
  { label: 'DROP reporting.exec_kpis (Safe)', sql: 'DROP TABLE reporting.exec_kpis;' },
]

export function GuardrailSandboxView({
  graph,
  assets,
  logs,
  actorRole,
  report,
  onReportGenerated,
  onHighlightInGraph,
  onQuickSimulateNode,
}: GuardrailSandboxViewProps) {
  const [sql, setSql] = useState(SQL_TESTS[0].sql)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleRunSql = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await api.simulateGuardrail({ sql, actor_role: actorRole })
      onReportGenerated(res)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Simulation failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-full overflow-y-auto pr-1 pb-6">
      {/* Left: Destructive SQL Guardrail Sandbox */}
      <div className="lg:col-span-5 space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-rose-400" />
              What-If Guardrail Tester
            </CardTitle>
            <CardDescription>
              Test destructive SQL statements against <code className="text-primary">GuardRail.py</code> before running
              them on production data.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {SQL_TESTS.map((t) => (
                <Button key={t.label} variant="outline" size="xs" onClick={() => setSql(t.sql)}>
                  {t.label}
                </Button>
              ))}
            </div>
            <Textarea rows={4} value={sql} onChange={(e) => setSql(e.target.value)} className="font-mono text-rose-200" />
            {error && (
              <div className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {error}
              </div>
            )}
            <Button
              disabled={busy}
              onClick={handleRunSql}
              className="w-full bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 text-white"
            >
              <Play className="h-4 w-4" />
              {busy ? 'Analyzing Impact...' : 'Run Guardrail Simulation'}
            </Button>
          </CardContent>
        </Card>

        {report && (
          <Card className="p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-bold text-sm">
                {report.decision === 'BLOCKED' && <AlertOctagon className="h-4 w-4 text-rose-400" />}
                {report.decision === 'WARN_CONFIRM' && <AlertTriangle className="h-4 w-4 text-amber-400" />}
                {report.decision === 'AUTO_APPROVE' && <ShieldCheck className="h-4 w-4 text-emerald-400" />}
                {report.decision}
              </span>
              <span className="font-mono font-bold text-foreground">Risk {report.risk_score}/100</span>
            </div>
            <p className="text-muted-foreground">{report.message}</p>
            <Button variant="outline" size="xs" onClick={() => onHighlightInGraph(report)}>
              Highlight Blast Radius on Graph <ArrowRight className="h-3.5 w-3.5" />
            </Button>
            <ImpactReportDetails report={report} graph={graph} />
          </Card>
        )}
      </div>

      {/* Right: Database Asset Inventory + Recent Guardrail Logs */}
      <div className="lg:col-span-7 space-y-4">
        <Card className="overflow-hidden">
          <CardHeader className="py-3.5 border-b border-border">
            <CardTitle>Persisted Data Assets ({assets.length})</CardTitle>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Asset</TableHead>
                <TableHead>Stage</TableHead>
                <TableHead>Sensitivity</TableHead>
                <TableHead className="text-center">↑ / ↓</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {assets.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="font-mono font-semibold text-foreground">{a.name}</TableCell>
                  <TableCell className="capitalize text-muted-foreground">{a.layer}</TableCell>
                  <TableCell>
                    <Badge variant={a.sensitivity === 'pii' ? 'destructive' : 'secondary'}>
                      {a.sensitivity}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-center font-mono">
                    ↑{a.upstream_count ?? 0} / ↓{a.downstream_count ?? 0}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="outline" size="xs" onClick={() => onQuickSimulateNode(a.id)}>
                      <Flame className="h-3 w-3 text-rose-400" /> What-If
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>

        {logs.length > 0 && (
          <Card className="overflow-hidden">
            <CardHeader className="py-3 border-b border-border">
              <CardTitle>Recent Guardrail Checks ({logs.length})</CardTitle>
            </CardHeader>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Target</TableHead>
                  <TableHead>Decision</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="text-right">Risk</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.slice(0, 6).map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="font-mono text-primary">{log.target_asset_id}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          log.decision === 'BLOCKED'
                            ? 'destructive'
                            : log.decision === 'WARN_CONFIRM'
                              ? 'warning'
                              : 'success'
                        }
                      >
                        {log.decision}
                      </Badge>
                    </TableCell>
                    <TableCell className="capitalize text-muted-foreground">{log.actor_role}</TableCell>
                    <TableCell className="text-right font-mono">{log.risk_score}/100</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )}
      </div>
    </div>
  )
}

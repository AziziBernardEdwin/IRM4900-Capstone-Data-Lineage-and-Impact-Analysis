import { useState } from 'react'
import { Play, Sparkles } from 'lucide-react'
import { api } from '@/api'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/input'

interface ParseSqlDialogProps {
  open: boolean
  actorRole: string
  canIngest: boolean
  onClose: () => void
  onParsed: (msg: string) => void
}

const PRESETS = [
  {
    label: 'Marketing ROI Dashboard',
    sql: `CREATE TABLE reporting.marketing_roi AS
SELECT r.order_date, SUM(r.net_revenue_usd) AS roi_revenue
FROM analytics.fct_revenue r
JOIN raw.marketing_spend m ON m.spend_date = r.order_date
GROUP BY r.order_date;`,
  },
  {
    label: 'CTE Active Users Query',
    sql: `CREATE TABLE reporting.active_user_export AS
WITH active_u AS (
    SELECT user_id, email FROM raw.users WHERE status = 'active'
)
SELECT a.user_id, s.total_orders
FROM active_u a
JOIN analytics.user_summary s ON a.user_id = s.user_id;`,
  },
]

export function ParseSqlDialog({ open, actorRole, canIngest, onClose, onParsed }: ParseSqlDialogProps) {
  const [sql, setSql] = useState(PRESETS[0].sql)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await api.parseSql({ sql, dialect: 'postgres', actor_role: actorRole })
      onParsed(`Parsed ${res.added_nodes} tables & ${res.added_edges} edges into the lineage graph.`)
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'SQL parsing failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Parse SQL into Lineage Graph</DialogTitle>
          <DialogDescription>
            Uses Azizi&apos;s <code className="text-primary">Graphing.py</code> (SQLGlot + NetworkX) to extract table
            dependencies and persist them to the database.
          </DialogDescription>
        </DialogHeader>

        {!canIngest && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            Switch to <strong>Platform Admin</strong> or <strong>Data Engineer</strong> in the sidebar to ingest SQL.
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}

        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] text-muted-foreground flex items-center gap-1">
            <Sparkles className="h-3.5 w-3.5 text-primary" /> Presets:
          </span>
          {PRESETS.map((p) => (
            <Button key={p.label} variant="outline" size="xs" onClick={() => setSql(p.sql)}>
              {p.label}
            </Button>
          ))}
        </div>

        <Textarea rows={7} value={sql} onChange={(e) => setSql(e.target.value)} className="font-mono text-sky-100" />

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy || !canIngest || !sql.trim()} onClick={handleSubmit}>
            <Play className="h-3.5 w-3.5" />
            {busy ? 'Parsing...' : 'Parse & Add to Graph'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

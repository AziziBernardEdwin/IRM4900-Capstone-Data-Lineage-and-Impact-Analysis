import { useMemo, useState } from 'react'
import { Database, GitBranch, Search, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { GraphResponse } from '@/types'
import { buildCatalog, filterCatalog, type CatalogFilters } from '@/utils/catalog'

const initialFilters: CatalogFilters = { query: '', layer: '', type: '', sensitivity: '', sort: 'name' }
const pageSize = 12
const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground'

export function AssetCatalogView({ graph, error, onOpenAsset, onRefresh }: {
  graph: GraphResponse | null
  error: string | null
  onOpenAsset: (id: string) => void
  onRefresh: () => void
}) {
  const [filters, setFilters] = useState(initialFilters)
  const [page, setPage] = useState(0)
  const rows = useMemo(() => buildCatalog(graph?.nodes.map((node) => node.data) ?? [], graph?.edges ?? []), [graph])
  const filtered = useMemo(() => filterCatalog(rows, filters), [rows, filters])
  const options = (key: 'layer' | 'asset_type' | 'sensitivity') => [...new Set(rows.map(({ asset }) => asset[key]))].sort()
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, totalPages - 1)
  const updateFilter = (patch: Partial<CatalogFilters>) => {
    setFilters((previous) => ({ ...previous, ...patch }))
    setPage(0)
  }

  if (!graph) return (
    <Card className="p-8 text-center space-y-3">
      <Database className="mx-auto h-8 w-8 text-muted-foreground" />
      <h2 className="font-semibold">{error ? 'Asset catalog unavailable' : 'Waiting for graph data'}</h2>
      <p className="text-sm text-muted-foreground">{error ? 'Start the local FastAPI backend, then retry.' : 'Assets will appear after the graph is loaded for the current role.'}</p>
      <Button variant="outline" onClick={onRefresh}>Refresh graph</Button>
    </Card>
  )

  return (
    <div className="h-full overflow-y-auto space-y-4 pb-5 pr-1">
      <Card className="p-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Discover data assets</h2>
            <p className="mt-1 text-xs text-muted-foreground">Browse metadata from the displayed lineage graph. Open an asset to inspect its lineage.</p>
          </div>
          <Button variant="outline" size="sm" onClick={onRefresh}>Refresh live graph</Button>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          {[[rows.length, 'Assets in graph'], [new Set(rows.map(({ asset }) => asset.owner).filter(Boolean)).size, 'Distinct owners'], [rows.filter(({ incoming, outgoing }) => incoming === 0 && outgoing === 0).length, 'Isolated assets']].map(([value, label]) => (
            <div key={label} className="rounded-lg border border-border bg-background/60 p-3">
              <div className="text-xl font-bold tabular-nums">{value}</div>
              <div className="text-xs text-muted-foreground">{label}</div>
            </div>
          ))}
        </div>
        <label className="block space-y-1 text-xs text-muted-foreground">
          Search assets
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4" />
            <input className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm text-foreground" placeholder="Name, ID, schema, owner or description" value={filters.query} onChange={(e) => updateFilter({ query: e.target.value })} />
          </div>
        </label>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="space-y-1 text-xs text-muted-foreground">Layer<select className={selectClass} value={filters.layer} onChange={(e) => updateFilter({ layer: e.target.value })}><option value="">All layers</option>{options('layer').map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label className="space-y-1 text-xs text-muted-foreground">Asset type<select className={selectClass} value={filters.type} onChange={(e) => updateFilter({ type: e.target.value })}><option value="">All types</option>{options('asset_type').map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label className="space-y-1 text-xs text-muted-foreground">Sensitivity<select className={selectClass} value={filters.sensitivity} onChange={(e) => updateFilter({ sensitivity: e.target.value })}><option value="">All levels</option>{options('sensitivity').map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label className="space-y-1 text-xs text-muted-foreground">Sort by<select className={selectClass} value={filters.sort} onChange={(e) => updateFilter({ sort: e.target.value === 'downstream' ? 'downstream' : 'name' })}><option value="name">Name (A-Z)</option><option value="downstream">Most direct dependents</option></select></label>
        </div>
      </Card>
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h3 className="text-sm font-semibold" aria-live="polite">{filtered.length} of {rows.length} assets</h3>
          <Button variant="ghost" size="xs" onClick={() => { setFilters(initialFilters); setPage(0) }}><X className="h-3.5 w-3.5" /> Clear filters</Button>
        </div>
        <Table>
          <TableHeader><TableRow>
            <TableHead>Asset</TableHead><TableHead>Layer / type</TableHead><TableHead>Owner</TableHead><TableHead>Sensitivity</TableHead><TableHead>Direct in / out</TableHead><TableHead>Action</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map(({ asset, incoming, outgoing }) => (
              <TableRow key={asset.id}>
                <TableCell><div className="font-semibold break-all">{asset.name}</div><div className="text-[11px] text-muted-foreground break-all">{asset.id}</div></TableCell>
                <TableCell><div className="capitalize">{asset.layer}</div><div className="text-muted-foreground">{asset.asset_type}</div></TableCell>
                <TableCell>{asset.owner || 'Unassigned'}</TableCell>
                <TableCell><Badge variant={asset.sensitivity === 'pii' ? 'destructive' : 'secondary'}>{asset.sensitivity}</Badge></TableCell>
                <TableCell className="font-mono whitespace-nowrap">{incoming} / {outgoing}</TableCell>
                <TableCell><Button variant="outline" size="xs" onClick={() => onOpenAsset(asset.id)} aria-label={`View ${asset.name} in lineage`}><GitBranch className="h-3.5 w-3.5" /> View lineage</Button></TableCell>
              </TableRow>
            ))}
            {!filtered.length && <TableRow><TableCell colSpan={6} className="py-10 text-center text-muted-foreground">{rows.length ? 'No assets match your filters.' : 'The graph contains no assets yet.'}</TableCell></TableRow>}
          </TableBody>
        </Table>
        <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground">
          <span>{filtered.length ? `${currentPage * pageSize + 1}–${Math.min((currentPage + 1) * pageSize, filtered.length)} of ${filtered.length}` : '0 results'}</span>
          <div className="flex items-center gap-2"><Button variant="outline" size="xs" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</Button><span>{currentPage + 1} / {totalPages}</span><Button variant="outline" size="xs" disabled={currentPage + 1 >= totalPages} onClick={() => setPage(currentPage + 1)}>Next</Button></div>
        </div>
      </Card>
    </div>
  )
}

import { useCallback, useEffect, useState } from 'react'
import { Database, Flame, GitBranch, List, Plus, RefreshCw, Share2, ShieldAlert, Trash2, Undo2 } from 'lucide-react'
import { addAsset, api, deleteAsset, deleteTreeState, listTreeStates, loadTreeState, saveTreeState, type AddAssetPayload, type SavedVersionMeta } from '@/api'
import { AddFeatureSidebar } from '@/components/AddFeatureSidebar'
import { ParseSqlDialog } from '@/components/ParseSqlDialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { AssetDetailResponse, GraphResponse, GuardrailLog, GuardrailReport } from '@/types'
import { AssetCatalogView } from '@/views/AssetCatalogView'
import { GuardrailSandboxView } from '@/views/GuardrailSandboxView'
import { LineageGraphView } from '@/views/LineageGraphView'

type TabId = 'lineage' | 'catalog' | 'sandbox'

export default function App() {
  const [tab, setTab] = useState<TabId>('lineage')
  const [role, setRole] = useState<string>('admin')
  const [graph, setGraph] = useState<GraphResponse | null>(null)
  const [logs, setLogs] = useState<GuardrailLog[]>([])

  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null)
  const [selectedDetail, setSelectedDetail] = useState<AssetDetailResponse | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const [guardrailReport, setGuardrailReport] = useState<GuardrailReport | null>(null)
  const [simulating, setSimulating] = useState(false)
  const [parseOpen, setParseOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [savedVersions, setSavedVersions] = useState<SavedVersionMeta[]>([])
  const [selectedVersionId, setSelectedVersionId] = useState<string>('')
  const [editSidebarOpen, setEditSidebarOpen] = useState(true)
  const [history, setHistory] = useState<GraphResponse[]>([])

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 4000)
  }, [])

  const loadData = useCallback(async () => {
    try {
      setError(null)
      const [g, l] = await Promise.all([api.getGraph(role), api.getGuardrailLogs()])
      setGraph(g)
      setLogs(l.logs)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Cannot reach FastAPI backend on port 8000')
    }
  }, [role])

  const refreshVersions = useCallback(async () => {
    try {
      const versions = await listTreeStates('default-tree')
      setSavedVersions(versions)
    } catch {
      // Ignore if no versions exist yet
    }
  }, [])

  useEffect(() => {
    loadData()
    refreshVersions()
  }, [loadData, refreshVersions])

  useEffect(() => {
    if (!selectedAssetId) {
      setSelectedDetail(null)
      return
    }
    setDetailLoading(true)
    api
      .getAssetDetail(selectedAssetId, role)
      .then(setSelectedDetail)
      .catch(() => setSelectedDetail(null))
      .finally(() => setDetailLoading(false))
  }, [selectedAssetId, role])

  const handleSimulateNode = useCallback(
    async (assetId: string) => {
      setSimulating(true)
      try {
        const rep = await api.simulateGuardrail({ target_node: assetId, actor_role: role })
        setGuardrailReport(rep)
        setSelectedAssetId(assetId)
        setTab('lineage')
        const updatedLogs = await api.getGuardrailLogs()
        setLogs(updatedLogs.logs)
        showToast(`${assetId} → ${rep.decision} (Risk ${rep.risk_score}/100)`)
      } catch (e) {
        showToast(e instanceof Error ? e.message : 'Simulation failed')
      } finally {
        setSimulating(false)
      }
    },
    [role, showToast],
  )

  const handleReset = async () => {
    await api.resetDemo()
    setSelectedAssetId(null)
    setGuardrailReport(null)
    setHistory([])
    await loadData()
    showToast('Reset database back to clean seed state.')
  }

  const handleManualSave = async () => {
    if (!graph) return
    setIsSaving(true)
    try {
      const result = await saveTreeState('default-tree', graph.nodes, graph.edges, 'Manual Save')
      await refreshVersions()
      showToast(`Saved tree version (${result.version_id.slice(0, 8)})`)
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Save failed')
    } finally {
      setIsSaving(false)
    }
  }

  const handleLoadVersion = async (versionId: string) => {
    if (!versionId) return
    try {
      const data = await loadTreeState('default-tree', versionId)
      setGraph((prev) =>
        prev
          ? {
              ...prev,
              nodes: data.nodes,
              edges: data.edges,
              metrics: {
                ...prev.metrics,
                node_count: data.nodes.length,
                edge_count: data.edges.length,
              },
            }
          : prev,
      )
      setSelectedAssetId(null)
      setGuardrailReport(null)
      showToast(`Loaded "${data.label}" (${new Date(data.created_at).toLocaleTimeString()})`)
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to load version')
    }
  }

  const handleDeleteVersion = async () => {
    if (!selectedVersionId) return
    try {
      await deleteTreeState('default-tree', selectedVersionId)
      setSelectedVersionId('')
      await refreshVersions()
      showToast('Deleted saved state.')
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to delete version')
    }
  }

  const handleAddAsset = async (payload: AddAssetPayload) => {
    try {
      await addAsset(payload)
      await loadData()
      showToast(`Added "${payload.id}" to lineage.`)
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to add asset')
    }
  }

  const getDownstreamIds = (startId: string, edges: { source: string; target: string }[]) => {
    const toDelete = new Set<string>([startId])
    const queue = [startId]
    while (queue.length > 0) {
      const current = queue.shift()!
      for (const edge of edges) {
        if (edge.source === current && !toDelete.has(edge.target)) {
          toDelete.add(edge.target)
          queue.push(edge.target)
        }
      }
    }
    return toDelete
  }

  const handleDeleteAsset = async (assetId: string) => {
    if (!graph) return
    setHistory((prev) => [...prev, graph])

    const toDelete = getDownstreamIds(assetId, graph.edges)

    try {
      await Promise.all(Array.from(toDelete).map((id) => deleteAsset(id)))

      const remainingNodes = graph.nodes.filter((n) => !toDelete.has(n.id))
      const remainingEdges = graph.edges.filter(
        (e) => !toDelete.has(e.source) && !toDelete.has(e.target),
      )

      setGraph({
        ...graph,
        nodes: remainingNodes,
        edges: remainingEdges,
        metrics: {
          ...graph.metrics,
          node_count: remainingNodes.length,
          edge_count: remainingEdges.length,
        },
      })

      if (selectedAssetId && toDelete.has(selectedAssetId)) {
        setSelectedAssetId(null)
      }
      showToast(`Deleted "${assetId}" and ${toDelete.size - 1} downstream node(s).`)
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to delete asset')
    }
  }

  const handleRevert = () => {
    if (history.length === 0) return
    const previous = history[history.length - 1]
    setHistory((prev) => prev.slice(0, -1))
    setGraph(previous)
    setSelectedAssetId(null)
    setGuardrailReport(null)
    showToast('Reverted to previous lineage state.')
  }

  const assets = graph?.nodes.map((n) => n.data) ?? []

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background text-foreground">
      {/* Compact Sidebar */}
      <aside className="w-[236px] shrink-0 border-r border-sidebar-border bg-sidebar flex flex-col justify-between p-3">
        <div className="space-y-5">
          <div className="px-2 pt-1 flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500 to-blue-600 text-xs font-bold text-white">
              DL
            </div>
            <div>
              <div className="text-sm font-bold leading-none">DataLine</div>
              <div className="text-[11px] text-muted-foreground mt-1">Prototype v0.1</div>
            </div>
          </div>

          <nav className="space-y-1">
            <button
              onClick={() => setTab('lineage')}
              className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                tab === 'lineage'
                  ? 'bg-primary/15 text-primary border border-primary/30'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground border border-transparent'
              }`}
            >
              <GitBranch className="h-4 w-4" />
              Lineage Graph
            </button>

            <button
              onClick={() => setTab('catalog')}
              aria-current={tab === 'catalog' ? 'page' : undefined}
              className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                tab === 'catalog'
                  ? 'bg-primary/15 text-primary border border-primary/30'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground border border-transparent'
              }`}
            >
              <List className="h-4 w-4" />
              Asset Catalog
            </button>

            <button
              onClick={() => setTab('sandbox')}
              className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                tab === 'sandbox'
                  ? 'bg-primary/15 text-primary border border-primary/30'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground border border-transparent'
              }`}
            >
              <Flame className="h-4 w-4" />
              Impact Sandbox
            </button>
          </nav>
        </div>

        {/* Role / PII Masking Switcher + DB Status */}
        <div className="space-y-2.5 pt-3 border-t border-sidebar-border">
          <div className="rounded-lg border border-border bg-card/70 p-2.5 space-y-1.5">
            <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
              RBAC Access Role
            </label>
            <select
              value={role}
              onChange={(e) => {
                setRole(e.target.value)
                showToast(`Switched role → ${e.target.value}`)
              }}
              className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-xs text-foreground cursor-pointer"
            >
              <option value="admin">Platform Admin (Unmasked)</option>
              <option value="engineer">Data Engineer (PII Masked)</option>
              <option value="analyst">Data Analyst (Read-Only)</option>
            </select>
          </div>

          <div className="px-2 text-[10px] text-muted-foreground flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {graph?.storage_backend === 'supabase_postgresql' ? 'Supabase PG' : 'SQLite Local'}
            </span>
            <span>FastAPI :8000</span>
          </div>
        </div>
      </aside>

      {/* Main Area */}
      <main className="flex-1 flex flex-col min-w-0 p-5 space-y-4 overflow-hidden">
        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between">
            <span>{error}</span>
            <Button variant="destructive" size="xs" onClick={loadData}>
              Retry
            </Button>
          </div>
        )}

        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-3 shrink-0">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-primary">
              DATA LINEAGE &amp; IMPACT ANALYSIS
            </div>
            <h1 className="text-xl font-bold tracking-tight mt-0.5">
              {tab === 'lineage' ? 'Interactive Lineage Graph' : tab === 'catalog' ? 'Asset Catalog' : 'Impact & Guardrail Sandbox'}
            </h1>
          </div>

          {tab !== 'catalog' && <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleReset}>
              <RefreshCw className="h-3.5 w-3.5" /> Reset Seed
            </Button>
            <Button variant="outline" size="sm" onClick={handleRevert} disabled={history.length === 0}>
              <Undo2 className="h-3.5 w-3.5 mr-1" /> Revert
            </Button>
            <Button variant="outline" size="sm" onClick={handleManualSave} disabled={isSaving || !graph}>
              {isSaving ? 'Saving...' : 'Save State'}
            </Button>
            <select
              value={selectedVersionId}
              onChange={(e) => setSelectedVersionId(e.target.value)}
              disabled={savedVersions.length === 0}
              className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground cursor-pointer disabled:opacity-50"
            >
              <option value="" disabled>
                {savedVersions.length === 0 ? 'No Saved States' : 'Select State...'}
              </option>
              {savedVersions.map((v) => (
                <option key={v.version_id} value={v.version_id}>
                  {v.label} — {new Date(v.created_at).toLocaleString()}
                </option>
              ))}
            </select>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleLoadVersion(selectedVersionId)}
              disabled={!selectedVersionId}
            >
              Load
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleDeleteVersion}
              disabled={!selectedVersionId}
              title="Delete selected state"
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-400" />
            </Button>
            <Button variant="outline" size="sm" onClick={() => setEditSidebarOpen((o) => !o)}>
              {editSidebarOpen ? 'Hide Editor' : 'Edit Lineage'}
            </Button>
            <Button size="sm" onClick={() => setParseOpen(true)}>
              <Plus className="h-4 w-4" /> Parse SQL
            </Button>
          </div>}
        </div>

        {/* 3 Compact KPI Cards */}
        <div className="grid grid-cols-3 gap-3.5 shrink-0">
          <Card className="px-4 py-3 flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
              <Database className="h-4 w-4" />
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Total Assets</div>
              <div className="text-lg font-bold">{graph?.metrics.node_count ?? 0}</div>
            </div>
          </Card>

          <Card className="px-4 py-3 flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
              <Share2 className="h-4 w-4" />
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Dependencies</div>
              <div className="text-lg font-bold">{graph?.metrics.edge_count ?? 0}</div>
            </div>
          </Card>

          <Card className="px-4 py-3 flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Active Guardrail
              </div>
              <div className="flex items-center gap-2">
                {guardrailReport ? (
                  <>
                    <span className="text-lg font-bold font-mono">{guardrailReport.risk_score}/100</span>
                    <Badge
                      variant={
                        guardrailReport.decision === 'BLOCKED'
                          ? 'destructive'
                          : guardrailReport.decision === 'WARN_CONFIRM'
                            ? 'warning'
                            : 'success'
                      }
                    >
                      {guardrailReport.decision}
                    </Badge>
                  </>
                ) : (
                  <span className="text-sm text-muted-foreground">Click any node</span>
                )}
              </div>
            </div>
          </Card>
        </div>

        {/* Active View */}
        <div className="flex-1 min-h-0">
          {tab === 'lineage' ? (
            <LineageGraphView
              graph={graph}
              selectedAssetId={selectedAssetId}
              selectedDetail={selectedDetail}
              detailLoading={detailLoading}
              guardrailReport={guardrailReport}
              simulating={simulating}
              onSelectAsset={(id) => {
                setSelectedAssetId(id)
                if (id === null) setGuardrailReport(null)
              }}
              onSimulateDeletion={handleSimulateNode}
              onClearSimulation={() => setGuardrailReport(null)}
            />
          ) : tab === 'catalog' ? (
            <AssetCatalogView
              graph={graph?.active_role.role_id === role ? graph : null}
              error={error}
              onRefresh={loadData}
              onOpenAsset={(id) => {
                setGuardrailReport(null)
                if (id !== selectedAssetId) setSelectedDetail(null)
                setSelectedAssetId(id)
                setTab('lineage')
              }}
            />
          ) : (
            <GuardrailSandboxView
              graph={graph?.active_role.role_id === role ? graph : null}
              assets={assets}
              logs={logs}
              actorRole={role}
              report={guardrailReport}
              onReportGenerated={async (rep) => {
                setGuardrailReport(rep)
                const updatedLogs = await api.getGuardrailLogs()
                setLogs(updatedLogs.logs)
              }}
              onHighlightInGraph={(rep) => {
                setGuardrailReport(rep)
                setSelectedAssetId(rep.target_node)
                setTab('lineage')
              }}
              onQuickSimulateNode={handleSimulateNode}
            />
          )}
        </div>
      </main>

      <AddFeatureSidebar
        open={editSidebarOpen && tab !== 'catalog'}
        existingNodeIds={assets.map((a) => a.id)}
        onClose={() => setEditSidebarOpen(false)}
        onAddAsset={handleAddAsset}
        onDeleteAsset={handleDeleteAsset}
      />

      <ParseSqlDialog
        open={parseOpen}
        actorRole={role}
        canIngest={Boolean(graph?.active_role.can_ingest)}
        onClose={() => setParseOpen(false)}
        onParsed={async (msg) => {
          await loadData()
          setTab('lineage')
          showToast(msg)
        }}
      />

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 rounded-lg border border-primary/40 bg-card px-3.5 py-2 text-xs text-foreground shadow-xl">
          {toast}
        </div>
      )}
    </div>
  )
}
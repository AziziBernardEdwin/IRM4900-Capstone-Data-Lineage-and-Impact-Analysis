import { useState } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { AddAssetPayload } from '@/api'

interface AddFeatureSidebarProps {
  open: boolean
  existingNodeIds: string[]
  onClose: () => void
  onAddAsset: (payload: AddAssetPayload) => Promise<void>
  onDeleteAsset: (assetId: string) => Promise<void>
}

export function AddFeatureSidebar({
  open,
  existingNodeIds,
  onClose,
  onAddAsset,
  onDeleteAsset,
}: AddFeatureSidebarProps) {
  const [id, setId] = useState('')
  const [layer, setLayer] = useState('source')
  const [assetType, setAssetType] = useState('database')
  const [connectFrom, setConnectFrom] = useState('')
  const [connectTo, setConnectTo] = useState('')
  const [deleteTarget, setDeleteTarget] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (!open) return null

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!id.trim()) return
    setSubmitting(true)
    try {
      await onAddAsset({
        id: id.trim(),
        layer,
        asset_type: assetType,
        connect_from: connectFrom || undefined,
        connect_to: connectTo || undefined,
      })
      setId('')
      setConnectFrom('')
      setConnectTo('')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setSubmitting(true)
    try {
      await onDeleteAsset(deleteTarget)
      setDeleteTarget('')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <aside className="w-[280px] shrink-0 border-l border-sidebar-border bg-sidebar flex flex-col p-4 space-y-6 overflow-y-auto">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold tracking-tight">Edit Lineage</h2>
        <button onClick={onClose} className="text-muted-foreground hover:text-foreground cursor-pointer">
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Add Feature / Node Form */}
      <form onSubmit={handleAdd} className="space-y-3">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Add Node / Feature
        </div>

        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Node ID (e.g. raw.customers)</label>
          <Input
            value={id}
            onChange={(e) => setId(e.target.value)}
            placeholder="schema.table_name"
            className="h-8 text-xs"
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Layer</label>
            <select
              value={layer}
              onChange={(e) => setLayer(e.target.value)}
              className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground"
            >
              <option value="source">Source</option>
              <option value="transformation">Transformation</option>
              <option value="warehouse">Warehouse</option>
              <option value="consumption">Consumption</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Type</label>
            <select
              value={assetType}
              onChange={(e) => setAssetType(e.target.value)}
              className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground"
            >
              <option value="database">Database</option>
              <option value="pipeline">Pipeline</option>
              <option value="warehouse">Warehouse</option>
              <option value="dashboard">Dashboard</option>
            </select>
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Upstream (Connect From)</label>
          <select
            value={connectFrom}
            onChange={(e) => setConnectFrom(e.target.value)}
            className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground"
          >
            <option value="">None</option>
            {existingNodeIds.map((nid) => (
              <option key={nid} value={nid}>{nid}</option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Downstream (Connect To)</label>
          <select
            value={connectTo}
            onChange={(e) => setConnectTo(e.target.value)}
            className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground"
          >
            <option value="">None</option>
            {existingNodeIds.map((nid) => (
              <option key={nid} value={nid}>{nid}</option>
            ))}
          </select>
        </div>

        <Button type="submit" size="sm" className="w-full" disabled={submitting || !id.trim()}>
          <Plus className="h-3.5 w-3.5 mr-1" /> Add to Lineage
        </Button>
      </form>

      <div className="border-t border-sidebar-border pt-4 space-y-3">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Remove Node / Feature
        </div>

        <select
          value={deleteTarget}
          onChange={(e) => setDeleteTarget(e.target.value)}
          className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground"
        >
          <option value="">Select node to delete...</option>
          {existingNodeIds.map((nid) => (
            <option key={nid} value={nid}>{nid}</option>
          ))}
        </select>

        <Button
          type="button"
          variant="destructive"
          size="sm"
          className="w-full"
          disabled={submitting || !deleteTarget}
          onClick={handleDelete}
        >
          <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete Node
        </Button>
      </div>
    </aside>
  )
}
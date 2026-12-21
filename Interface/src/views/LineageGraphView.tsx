import { useCallback, useEffect, useMemo } from 'react'
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Edge,
  type Node,
} from '@xyflow/react'
import { AlertOctagon, Maximize2, X } from 'lucide-react'
import { InspectorDrawer } from '@/components/InspectorDrawer'
import { LineageNodeCard, type HighlightRole, type LineageNodeData } from '@/components/LineageNodeCard'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { AssetDetailResponse, GraphResponse, GuardrailReport } from '@/types'

interface LineageGraphViewProps {
  graph: GraphResponse | null
  selectedAssetId: string | null
  selectedDetail: AssetDetailResponse | null
  detailLoading: boolean
  guardrailReport: GuardrailReport | null
  simulating: boolean
  onSelectAsset: (assetId: string | null) => void
  onSimulateDeletion: (assetId: string) => void
  onClearSimulation: () => void
}

const nodeTypes = { lineageNode: LineageNodeCard }

function LineageCanvasInner({
  graph,
  selectedAssetId,
  selectedDetail,
  detailLoading,
  guardrailReport,
  simulating,
  onSelectAsset,
  onSimulateDeletion,
  onClearSimulation,
}: LineageGraphViewProps) {
  const { fitView } = useReactFlow()

  const { computedNodes, computedEdges } = useMemo(() => {
    if (!graph) return { computedNodes: [] as Node<LineageNodeData>[], computedEdges: [] as Edge[] }

    const simTarget = guardrailReport?.target_node ?? null
    const directSet = new Set(guardrailReport?.direct_dependents ?? [])
    const cascadeSet = new Set(guardrailReport?.cascading_dependents ?? [])
    const brokenEdges = new Set(guardrailReport?.broken_edges ?? [])
    const upSet = new Set(selectedDetail?.upstream ?? [])
    const downSet = new Set(selectedDetail?.downstream ?? [])

    const rfNodes: Node<LineageNodeData>[] = graph.nodes.map((n) => {
      let highlightRole: HighlightRole = 'none'
      if (simTarget) {
        if (n.id === simTarget) highlightRole = 'sim-target'
        else if (directSet.has(n.id)) highlightRole = 'sim-direct'
        else if (cascadeSet.has(n.id)) highlightRole = 'sim-cascade'
        else highlightRole = 'dimmed'
      } else if (selectedAssetId) {
        if (n.id === selectedAssetId) highlightRole = 'selected'
        else if (upSet.has(n.id)) highlightRole = 'upstream'
        else if (downSet.has(n.id)) highlightRole = 'downstream'
        else highlightRole = 'dimmed'
      }
      return { id: n.id, type: 'lineageNode', position: n.position, data: { ...n.data, highlightRole } }
    })

    const rfEdges: Edge[] = graph.edges.map((e) => {
      const isBroken = brokenEdges.has(e.id) || brokenEdges.has(`${e.source}->${e.target}`)
      const isTrace =
        !simTarget &&
        selectedAssetId !== null &&
        ((e.source === selectedAssetId || upSet.has(e.source) || downSet.has(e.source)) &&
          (e.target === selectedAssetId || upSet.has(e.target) || downSet.has(e.target)))

      const stroke = simTarget
        ? isBroken
          ? '#f43f5e'
          : '#243044'
        : isTrace
          ? '#38bdf8'
          : '#3b4a62'

      return {
        id: e.id,
        source: e.source,
        target: e.target,
        type: 'smoothstep',
        animated: Boolean(isBroken || isTrace),
        style: {
          stroke,
          strokeWidth: isBroken || isTrace ? 2.4 : 1.6,
          opacity: simTarget ? (isBroken ? 1 : 0.25) : selectedAssetId ? (isTrace ? 1 : 0.25) : 0.85,
        },
        markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color: stroke },
      }
    })

    return { computedNodes: rfNodes, computedEdges: rfEdges }
  }, [graph, selectedAssetId, selectedDetail, guardrailReport])

  const [nodes, setNodes, onNodesChange] = useNodesState<Node<LineageNodeData>>(computedNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(computedEdges)

  useEffect(() => {
    setNodes(computedNodes)
    setEdges(computedEdges)
  }, [computedNodes, computedEdges, setNodes, setEdges])

  useEffect(() => {
    const t = setTimeout(() => fitView({ padding: 0.18, duration: 250 }), 60)
    return () => clearTimeout(t)
  }, [graph?.nodes.length, fitView])

  const handleNodeClick = useCallback((_: React.MouseEvent, node: Node) => onSelectAsset(node.id), [onSelectAsset])

  return (
    <Card className="flex flex-col h-full overflow-hidden">
      {guardrailReport && (
        <div
          className={`flex items-center justify-between px-4 py-2 border-b text-xs ${
            guardrailReport.decision === 'BLOCKED'
              ? 'bg-rose-950/70 border-rose-500/40 text-rose-200'
              : guardrailReport.decision === 'WARN_CONFIRM'
                ? 'bg-amber-950/60 border-amber-500/40 text-amber-200'
                : 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
          }`}
        >
          <div className="flex items-center gap-2 truncate">
            <AlertOctagon className="h-4 w-4 shrink-0" />
            <span>
              <strong>{guardrailReport.decision}</strong> · Target{' '}
              <code className="font-mono font-bold text-white">{guardrailReport.target_node}</code> (Risk{' '}
              {guardrailReport.risk_score}/100 · {guardrailReport.direct_dependents.length} direct,{' '}
              {guardrailReport.cascading_dependents.length} cascading)
            </span>
          </div>
          <Button variant="ghost" size="xs" onClick={onClearSimulation} className="text-white hover:bg-black/30">
            <X className="h-3.5 w-3.5" /> Clear
          </Button>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-border text-[11px]">
        <div className="flex items-center gap-4 text-muted-foreground">
          <span className="flex items-center gap-1.5 text-foreground font-medium">
            <span className="h-2 w-2 rounded-full bg-emerald-400" /> Interactive DAG
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-sky-400" /> Selected
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400" /> Direct Hit
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-rose-500" /> Cascading
          </span>
        </div>

        <Button variant="outline" size="xs" onClick={() => fitView({ padding: 0.18, duration: 250 })}>
          <Maximize2 className="h-3.5 w-3.5" /> Fit View
        </Button>
      </div>

      {/* Stage Column Strip */}
      <div className="grid grid-cols-4 border-b border-border/70 bg-muted/25 px-6 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        <div>01 · Sources</div>
        <div>02 · Staging / ETL</div>
        <div>03 · Warehouse</div>
        <div>04 · Reports</div>
      </div>

      {/* Canvas + Inspector */}
      <div className="flex flex-1 min-h-0">
        <div className="flex-1 min-w-0">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeClick={handleNodeClick}
            onPaneClick={() => onSelectAsset(null)}
            fitView
          >
            <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="#263245" />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>

        {(selectedAssetId || detailLoading) && (
          <InspectorDrawer
            graph={graph}
            detail={selectedDetail}
            loading={detailLoading}
            guardrailReport={guardrailReport}
            simulating={simulating}
            onClose={() => onSelectAsset(null)}
            onSelectAsset={onSelectAsset}
            onSimulateDeletion={onSimulateDeletion}
          />
        )}
      </div>
    </Card>
  )
}

export function LineageGraphView(props: LineageGraphViewProps) {
  return (
    <ReactFlowProvider>
      <LineageCanvasInner {...props} />
    </ReactFlowProvider>
  )
}

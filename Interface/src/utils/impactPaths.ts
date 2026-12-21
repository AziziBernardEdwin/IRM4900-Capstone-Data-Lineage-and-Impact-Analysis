import type { GuardrailReport, LineageFlowEdge } from '../types.ts'

export type ImpactPath = { assetId: string; category: 'direct' | 'cascading'; path: string[] | null }

// Explain only targets in the backend report. Paths are from the displayed graph,
// which may be a saved snapshot rather than the current database.
export function explainImpact(report: GuardrailReport, edges: LineageFlowEdge[]): ImpactPath[] {
  const adjacent = new Map<string, string[]>()
  for (const { source, target } of edges) {
    if (!adjacent.has(source)) adjacent.set(source, [])
    adjacent.get(source)!.push(target)
  }
  const parent = new Map<string, string | null>([[report.target_node, null]])
  const queue = [report.target_node]
  for (let head = 0; head < queue.length; head++) {
    for (const next of adjacent.get(queue[head]) ?? []) {
      if (parent.has(next)) continue
      parent.set(next, queue[head])
      queue.push(next)
    }
  }
  const direct = new Set(report.direct_dependents.filter((id) => id !== report.target_node))
  const cascading = new Set(report.cascading_dependents.filter((id) => id !== report.target_node && !direct.has(id)))
  return [...direct, ...cascading].map((assetId) => {
    let path: string[] | null = null
    if (parent.has(assetId)) {
      const route: string[] = []
      let current: string | null = assetId
      while (current !== null) {
        route.push(current)
        current = parent.get(current) ?? null
      }
      path = route.reverse()
    }
    return { assetId, category: direct.has(assetId) ? 'direct' : 'cascading', path }
  })
}

export function makeImpactExport(report: GuardrailReport, paths: ImpactPath[], exportedAt: string) {
  // Explicit fields: no raw column samples, SQL text or credentials.
  return {
    format_version: 1,
    exported_at: exportedAt,
    path_source: 'Displayed lineage graph; may differ from live backend',
    target_node: report.target_node,
    decision: report.decision,
    risk_score: report.risk_score,
    message: report.message,
    direct_dependents: [...new Set(report.direct_dependents)],
    cascading_dependents: [...new Set(report.cascading_dependents)],
    broken_edges: [...report.broken_edges],
    impact_paths: paths,
  }
}

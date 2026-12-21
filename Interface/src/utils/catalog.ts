import type { DataAsset, LineageFlowEdge } from '../types.ts'

export type CatalogFilters = { query: string; layer: string; type: string; sensitivity: string; sort: 'name' | 'downstream' }
export type CatalogRow = { asset: DataAsset; incoming: number; outgoing: number }

export function buildCatalog(assets: DataAsset[], edges: LineageFlowEdge[]): CatalogRow[] {
  const incoming = new Map<string, Set<string>>()
  const outgoing = new Map<string, Set<string>>()
  const ids = new Set(assets.map((asset) => asset.id))
  for (const { source, target } of edges) {
    if (!ids.has(source) || !ids.has(target)) continue
    if (!outgoing.has(source)) outgoing.set(source, new Set())
    if (!incoming.has(target)) incoming.set(target, new Set())
    outgoing.get(source)!.add(target)
    incoming.get(target)!.add(source)
  }
  return assets.map((asset) => ({ asset, incoming: incoming.get(asset.id)?.size ?? 0, outgoing: outgoing.get(asset.id)?.size ?? 0 }))
}

export function filterCatalog(rows: CatalogRow[], filters: CatalogFilters): CatalogRow[] {
  const query = filters.query.trim().toLowerCase()
  return rows.filter(({ asset }) => {
    const searchable = [asset.id, asset.name, asset.owner, asset.schema_name, asset.asset_type, asset.description].join(' ').toLowerCase()
    return (!query || searchable.includes(query)) &&
      (!filters.layer || asset.layer === filters.layer) &&
      (!filters.type || asset.asset_type === filters.type) &&
      (!filters.sensitivity || asset.sensitivity === filters.sensitivity)
  }).sort((a, b) => (filters.sort === 'downstream' ? b.outgoing - a.outgoing : 0) || a.asset.name.localeCompare(b.asset.name) || a.asset.id.localeCompare(b.asset.id))
}

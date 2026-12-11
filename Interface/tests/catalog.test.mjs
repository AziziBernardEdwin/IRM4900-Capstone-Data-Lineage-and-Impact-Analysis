import test from 'node:test'
import assert from 'node:assert/strict'
import { buildCatalog, filterCatalog } from '../src/utils/catalog.ts'

const assets = [
  { id: 'raw.users', name: 'Users', owner: 'Engineering', layer: 'source', schema_name: 'raw', asset_type: 'Database', sensitivity: 'pii' },
  { id: 'sales', name: 'Sales', owner: 'Finance', layer: 'warehouse', schema_name: 'analytics', asset_type: 'Table', sensitivity: 'internal' },
  { id: 'report', name: 'Report', owner: 'Finance', layer: 'consumption', schema_name: 'reporting', asset_type: 'Report', sensitivity: 'public' },
]
const rows = buildCatalog(assets, [{ source: 'raw.users', target: 'sales' }, { source: 'raw.users', target: 'sales' }, { source: 'sales', target: 'report' }, { source: 'missing', target: 'report' }])
const filters = { query: '', type: '', layer: '', sensitivity: '', sort: 'name' }

test('counts distinct direct dependencies and ignores missing nodes', () => {
  assert.deepEqual(rows.map(({ incoming, outgoing }) => [incoming, outgoing]), [[0, 1], [1, 1], [1, 0]])
})
test('matches owner and schema case insensitively', () => {
  assert.equal(filterCatalog(rows, { ...filters, query: ' ENGINEERING ' })[0].asset.id, 'raw.users')
  assert.equal(filterCatalog(rows, { ...filters, query: 'ANALYTICS' })[0].asset.id, 'sales')
})
test('combines filters and handles empty results', () => {
  assert.equal(filterCatalog(rows, { ...filters, query: 'finance', layer: 'warehouse', type: 'Table', sensitivity: 'internal' })[0].asset.id, 'sales')
  assert.equal(filterCatalog(rows, { ...filters, layer: 'warehouse', sensitivity: 'pii' }).length, 0)
})
test('sorts by direct outgoing count then name without mutating input', () => {
  assert.deepEqual(filterCatalog(rows, { ...filters, sort: 'downstream' }).map(({ asset }) => asset.id), ['sales', 'raw.users', 'report'])
  assert.equal(rows[0].asset.id, 'raw.users')
})

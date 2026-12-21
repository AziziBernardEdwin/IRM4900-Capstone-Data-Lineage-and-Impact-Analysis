import test from 'node:test'
import assert from 'node:assert/strict'
import { explainImpact, makeImpactExport } from '../src/utils/impactPaths.ts'

const report = { target_node: 'a', decision: 'BLOCKED', risk_score: 90, direct_dependents: ['b', 'c'], cascading_dependents: ['d', 'b', 'missing'], broken_edges: ['a->b'], message: 'Test' }
const edges = [['a','b'], ['a','c'], ['b','d'], ['c','d'], ['d','a'], ['d','e']].map(([source,target]) => ({source,target}))

test('shortest paths, cycles, direct precedence, missing path', () => {
  assert.deepEqual(explainImpact(report, edges), [
    { assetId: 'b', category: 'direct', path: ['a','b'] },
    { assetId: 'c', category: 'direct', path: ['a','c'] },
    { assetId: 'd', category: 'cascading', path: ['a','b','d'] },
    { assetId: 'missing', category: 'cascading', path: null },
  ])
})
test('never invents affected targets or includes target itself', () => {
  assert.deepEqual(explainImpact({ ...report, direct_dependents: ['a'], cascading_dependents: [] }, edges), [])
})
test('no graph retains authoritative backend impact categories', () => {
  assert.equal(explainImpact(report, []).length, 4)
  assert.ok(explainImpact(report, []).every((entry) => entry.path === null))
})
test('export keeps decision and excludes extra raw fields', () => {
  const payload = makeImpactExport({ ...report, sample: 'private', sql: 'private' }, explainImpact(report, edges), '2026-12-10T00:00:00Z')
  assert.equal(payload.decision, 'BLOCKED')
  assert.equal(payload.impact_paths.length, 4)
  assert.equal('sample' in payload, false)
  assert.equal('sql' in payload, false)
})

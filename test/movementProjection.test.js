import assert from 'node:assert/strict'
import test from 'node:test'
import { buildMovementTrace, projectEconomicMovements } from '../src/domain/movementProjection.js'

const original = { id: 'root', accountId: 'a', type: 'expense', amount: 50000, concept: 'Almuerzo', category: 'Alimentación', createdAt: '2026-07-31T16:00:00.000Z' }
const reversal = { id: 'reverse-1', accountId: 'a', type: 'income', amount: 50000, concept: '', category: null, createdAt: '2026-08-01T10:00:00.000Z' }
const replacement = { id: 'replacement-1', accountId: 'b', type: 'expense', amount: 5000, concept: 'Almuerzo universidad', category: 'Alimentación', createdAt: '2026-08-01T10:00:00.000Z' }

test('proyecta una sola fila con la fecha raíz y oculta la reversión técnica', () => {
  const corrections = [
    { id: 'd1', kind: 'descriptive', rootMovementId: 'root', targetMovementId: 'root', descriptiveChanges: { concept: { from: 'Almuerzo', to: 'Almuerzo universidad' } }, createdAt: '2026-08-01T09:00:00.000Z' },
    { id: 'f1', kind: 'financial', rootMovementId: 'root', targetMovementId: 'root', reversalMovementId: 'reverse-1', replacementMovementId: 'replacement-1', reason: 'Monto y cuenta', createdAt: '2026-08-01T10:00:00.000Z' },
  ]
  const [projected] = projectEconomicMovements({ movements: [original, reversal, replacement], corrections })
  assert.equal(projected.rootMovementId, 'root')
  assert.equal(projected.currentMovementId, 'replacement-1')
  assert.equal(projected.createdAt, original.createdAt)
  assert.equal(projected.amount, 5000)
  assert.equal(projected.concept, 'Almuerzo universidad')
  assert.equal(projected.accountId, 'b')
  assert.equal(projected.isCorrected, true)
})

test('una anulación conserva los últimos valores económicos previos', () => {
  const voidReversal = { id: 'reverse-2', accountId: 'b', type: 'income', amount: 5000, concept: '', category: null, createdAt: '2026-08-01T11:00:00.000Z' }
  const corrections = [
    { id: 'f1', kind: 'financial', rootMovementId: 'root', targetMovementId: 'root', reversalMovementId: 'reverse-1', replacementMovementId: 'replacement-1', reason: 'Monto', createdAt: '2026-08-01T10:00:00.000Z' },
    { id: 'v1', kind: 'void', rootMovementId: 'root', targetMovementId: 'replacement-1', reversalMovementId: 'reverse-2', reason: 'Duplicado', createdAt: '2026-08-01T11:00:00.000Z' },
  ]
  const [projected] = projectEconomicMovements({ movements: [original, reversal, replacement, voidReversal], corrections })
  assert.equal(projected.amount, 5000)
  assert.equal(projected.isVoided, true)
  const trace = buildMovementTrace({ rootMovementId: 'root', movements: [original, reversal, replacement, voidReversal], corrections })
  assert.deepEqual(trace.events.map((event) => event.kind), ['original', 'financial', 'void'])
})

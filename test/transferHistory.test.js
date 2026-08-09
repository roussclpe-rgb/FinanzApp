import assert from 'node:assert/strict'
import test from 'node:test'
import { groupTransferHistory } from '../src/domain/transferHistory.js'
import { projectTransfers } from '../src/domain/transferProjection.js'

const accounts = [
  { id: 'source', name: 'Origen', spaceId: 'personal' },
  { id: 'destination', name: 'Destino', spaceId: 'personal' },
]
const spaces = [{ id: 'personal', name: 'Personal' }]
const original = { id: 'root-a', sourceAccountId: 'source', destinationAccountId: 'destination', amount: 1000, occurredAt: '2026-08-01T12:00:00.000Z', concept: 'A', createdAt: '2026-08-01T12:05:00.000Z' }
const other = { id: 'root-b', sourceAccountId: 'source', destinationAccountId: 'destination', amount: 2000, occurredAt: '2026-07-31T12:00:00.000Z', concept: 'B', createdAt: '2026-07-31T12:05:00.000Z' }
const reversal = { id: 'reversal-a', sourceAccountId: 'destination', destinationAccountId: 'source', amount: 1000, occurredAt: '2026-08-01T13:00:00.000Z', concept: '', createdAt: '2026-08-01T13:00:00.000Z' }
const replacement = { id: 'replacement-a', sourceAccountId: 'source', destinationAccountId: 'destination', amount: 900, occurredAt: '2026-07-30T10:00:00.000Z', concept: 'A corregida', createdAt: '2026-08-01T13:00:00.000Z' }
const financial = { id: 'correction-a', kind: 'financial', targetTransferId: original.id, rootTransferId: original.id, reversalTransferId: reversal.id, replacementTransferId: replacement.id, reason: 'Fecha correcta', createdAt: '2026-08-01T13:00:00.000Z' }

test('una corrección de occurredAt cambia la posición económica y oculta registros técnicos', () => {
  const projected = projectTransfers({ transfers: [original, other, reversal, replacement], corrections: [financial] })
  const groups = groupTransferHistory({ transfers: projected, accounts, spaces, timeZone: 'UTC' })
  assert.equal(projected.length, 2)
  assert.deepEqual(groups.flatMap((group) => group.transfers.map((transfer) => transfer.rootTransferId)), ['root-b', 'root-a'])
  assert.equal(projected.find((transfer) => transfer.rootTransferId === original.id).occurredAt, replacement.occurredAt)
})

test('una anulación conserva el último occurredAt vigente y la misma posición', () => {
  const voidReversal = { id: 'void-reversal-a', sourceAccountId: 'destination', destinationAccountId: 'source', amount: 900, occurredAt: '2026-08-01T14:00:00.000Z', concept: '', createdAt: '2026-08-01T14:00:00.000Z' }
  const voidCorrection = { id: 'void-a', kind: 'void', targetTransferId: replacement.id, rootTransferId: original.id, reversalTransferId: voidReversal.id, reason: 'Anulada', createdAt: '2026-08-01T14:00:00.000Z' }
  const projected = projectTransfers({ transfers: [original, other, reversal, replacement, voidReversal], corrections: [financial, voidCorrection] })
  const groups = groupTransferHistory({ transfers: projected, accounts, spaces, timeZone: 'UTC' })
  const row = projected.find((transfer) => transfer.rootTransferId === original.id)
  assert.equal(row.isVoided, true)
  assert.equal(row.occurredAt, replacement.occurredAt)
  assert.deepEqual(groups.flatMap((group) => group.transfers.map((transfer) => transfer.rootTransferId)), ['root-b', 'root-a'])
})

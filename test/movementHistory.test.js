import assert from 'node:assert/strict'
import test from 'node:test'
import { groupMovementHistory } from '../src/domain/movementHistory.js'

const accounts = [{ id: 'account-main', spaceId: 'space-personal', name: 'Cuenta principal' }, { id: 'account-cash', spaceId: 'space-personal', name: 'Efectivo' }]
const spaces = [{ id: 'space-personal', name: 'Personal' }]
const now = new Date('2026-08-01T20:00:00.000Z')

test('ordena, agrupa y resuelve el contexto de los movimientos', () => {
  const groups = groupMovementHistory({
    now,
    timeZone: 'UTC',
    movements: [
      { id: 'older', accountId: 'account-main', type: 'expense', amount: 8990, concept: '', category: null, createdAt: '2026-07-30T09:16:00.000Z' },
      { id: 'income', accountId: 'account-main', type: 'income', amount: 125000, concept: 'Pago recibido', category: 'No debe mostrarse', createdAt: '2026-08-01T10:42:00.000Z' },
      { id: 'expense', accountId: 'account-main', type: 'expense', amount: 2850, concept: 'Almuerzo', category: 'Alimentación', createdAt: '2026-08-01T13:18:00.000Z' },
      { id: 'yesterday', accountId: 'account-cash', type: 'expense', amount: 1200, concept: '', category: null, createdAt: '2026-07-31T18:04:00.000Z' },
    ],
    accounts,
    spaces,
  })

  assert.deepEqual(groups.map(({ label }) => label), ['Hoy', 'Ayer', '30 de julio de 2026'])
  assert.deepEqual(groups[0].movements.map(({ id }) => id), ['expense', 'income'])
  assert.equal(groups[0].movements[0].accountName, 'Cuenta principal')
  assert.equal(groups[0].movements[0].spaceName, 'Personal')
  assert.equal(groups[0].movements[0].timeLabel, '13:18')
  assert.equal(groups[0].movements[1].category, null)
  assert.equal(groups[1].movements[0].concept, null)
  assert.equal(groups[1].movements[0].category, null)
})

test('acepta una zona horaria opcional para agrupar sin acoplarse al dispositivo', () => {
  const groups = groupMovementHistory({
    now: new Date('2026-08-02T01:00:00.000Z'),
    timeZone: 'America/Lima',
    movements: [{ id: 'local-today', accountId: 'account-main', type: 'income', amount: 100, concept: '', category: null, createdAt: '2026-08-02T00:30:00.000Z' }],
    accounts,
    spaces,
  })

  assert.equal(groups[0].label, 'Hoy')
  assert.equal(groups[0].movements[0].timeLabel, '19:30')
})

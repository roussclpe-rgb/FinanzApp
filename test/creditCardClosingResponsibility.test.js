import assert from 'node:assert/strict'
import test from 'node:test'
import { creditCardClosingResponsibility } from '../src/domain/creditCardProjection.js'

const card = { id: 'card', kind: 'credit-card', ownerPersonId: 'owner', closingDay: 10 }
const persons = [{ id: 'owner', name: 'Dueña' }, { id: 'ana', name: 'Ana' }, { id: 'luis', name: 'Luis' }]
const expense = (id, amount, createdAt, allocations = [], installmentCount = 1) => ({ id, accountId: 'card', type: 'expense', amount, concept: id, category: 'Otros', responsibilityAllocations: allocations, installmentCount, createdAt })
const options = (movements, settlements = []) => ({ account: card, persons, movements, corrections: [], settlements, now: new Date('2026-08-08T12:00:00') })

test('proyecta responsabilidad del ciclo, cuotas y gastos sin asignar sin mezclar el siguiente ciclo', () => {
  const closing = creditCardClosingResponsibility(options([
    expense('Ana', 10000, '2026-07-20T12:00:00', [{ personId: 'ana', amountCents: 10000 }]),
    expense('Compartido', 30000, '2026-07-21T12:00:00', [{ personId: 'ana', amountCents: 10000 }, { personId: 'luis', amountCents: 20000 }]),
    expense('Cuotas', 120000, '2026-07-22T12:00:00', [{ personId: 'ana', amountCents: 60000 }, { personId: 'luis', amountCents: 60000 }], 12),
    expense('Histórico', 9000, '2026-07-23T12:00:00'),
    expense('Próximo ciclo', 5000, '2026-08-11T12:00:00', [{ personId: 'ana', amountCents: 5000 }]),
  ]))
  assert.equal(closing.rows.find((row) => row.person.id === 'ana').amountCents, 25000)
  assert.equal(closing.rows.find((row) => row.person.id === 'luis').amountCents, 25000)
  assert.equal(closing.unassignedCents, 9000)
  assert.equal(closing.totalCents, 59000)
  assert.equal(closing.rows.find((row) => row.person.id === 'ana').details.reduce((sum, item) => sum + item.responsibilityCents, 0), 25000)
})

test('solo descuenta liquidaciones vinculadas al mismo cierre', () => {
  const movements = [expense('Ana', 10000, '2026-07-20T12:00:00', [{ personId: 'ana', amountCents: 10000 }])]
  const closing = creditCardClosingResponsibility(options(movements, [
    { fromPersonId: 'ana', toPersonId: 'owner', amount: 2000, creditCardClosing: { cardId: 'card', cycleId: '2026-08-10' } },
    { fromPersonId: 'ana', toPersonId: 'owner', amount: 3000 },
  ]))
  const ana = closing.rows.find((row) => row.person.id === 'ana')
  assert.equal(ana.contributedCents, 2000)
  assert.equal(ana.pendingCents, 8000)
})

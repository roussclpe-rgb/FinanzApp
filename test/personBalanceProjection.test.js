import assert from 'node:assert/strict'
import test from 'node:test'
import 'fake-indexeddb/auto'
import { projectPersonBalances } from '../src/domain/personBalanceProjection.js'
import { changeAccountOwner, createPerson, getHomeFinanceData, initializeFinanceData } from '../src/services/financeService.js'

const people = [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Beto' }]
const expense = (id, accountId, allocations, beneficiaries = []) => ({ id, accountId, type: 'expense', amount: allocations.reduce((sum, entry) => sum + entry.amountCents, 0), concept: id, category: null, beneficiaryPersonIds: beneficiaries, responsibilityAllocations: allocations, createdAt: '2026-08-08T00:00:00.000Z' })

test('deriva obligaciones, netea sentidos opuestos e ignora beneficiarios', () => {
  const result = projectPersonBalances({ persons: people, accounts: [{ id: 'cash-a', ownerPersonId: 'a' }, { id: 'cash-b', ownerPersonId: 'b' }], movements: [expense('a-cubre-b', 'cash-a', [{ personId: 'a', amountCents: 8000 }, { personId: 'b', amountCents: 12000 }], ['a']), expense('b-cubre-a', 'cash-b', [{ personId: 'a', amountCents: 10000 }, { personId: 'b', amountCents: 10000 }])], corrections: [] })
  const [pair] = result.relationships
  assert.equal(pair.aToB, 10000); assert.equal(pair.bToA, 12000); assert.equal(pair.netCents, 2000)
  assert.equal(pair.netDebtorPersonId, 'b'); assert.equal(pair.netCreditorPersonId, 'a'); assert.equal(pair.obligations.length, 2)
})

test('no crea saldo si paga quien asume y marca medios sin dueño como sin atribuir', () => {
  const movement = expense('propio', 'cash-a', [{ personId: 'a', amountCents: 20000 }])
  assert.equal(projectPersonBalances({ persons: people, accounts: [{ id: 'cash-a', ownerPersonId: 'a' }], movements: [movement], corrections: [] }).relationships.length, 0)
  const withoutOwner = projectPersonBalances({ persons: people, accounts: [{ id: 'cash-a' }], movements: [expense('sin-dueno', 'cash-a', [{ personId: 'b', amountCents: 20000 }])], corrections: [] })
  assert.equal(withoutOwner.unattributed.length, 1)
})

test('conserva la propietaria del medio después de recargar', async () => {
  await new Promise((resolve, reject) => { const request = indexedDB.deleteDatabase('finanzapp'); request.onsuccess = resolve; request.onerror = () => reject(request.error) })
  await initializeFinanceData(); await createPerson({ name: 'Propietaria' })
  let data = await getHomeFinanceData(); await changeAccountOwner({ accountId: data.accounts[0].id, ownerPersonId: data.persons[0].id })
  data = await getHomeFinanceData(); assert.equal(data.accounts[0].ownerPersonId, data.persons[0].id)
})

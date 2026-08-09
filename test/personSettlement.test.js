import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { cancelPersonSettlement, createAccount, createPerson, getHomeFinanceData, initializeFinanceData, registerMovement, registerPersonSettlement } from '../src/services/financeService.js'
import { projectPersonBalances } from '../src/domain/personBalanceProjection.js'

const clear = () => new Promise((resolve, reject) => { const request = indexedDB.deleteDatabase('finanzapp'); request.onsuccess = resolve; request.onerror = () => reject(request.error) })
afterEach(clear)

test('liquidación parcial afecta cuentas y pendiente sin crear ingreso ni gasto', async () => {
  await initializeFinanceData(); await createPerson({ name: 'A' }); await createPerson({ name: 'B' })
  let data = await getHomeFinanceData(), [a, b] = data.persons, spaceId = data.spaces[0].id
  await createAccount({ spaceId, name: 'Origen', initialBalanceCents: 10000, ownerPersonId: a.id }); await createAccount({ spaceId, name: 'Destino', initialBalanceCents: 0, ownerPersonId: b.id })
  data = await getHomeFinanceData(); const origin = data.accounts.find((account) => account.name === 'Origen'), destination = data.accounts.find((account) => account.name === 'Destino')
  await registerMovement({ accountId: origin.id, type: 'expense', amountCents: 20000, concept: 'Debe B', category: 'Otros', responsibilityAllocations: [{ personId: b.id, amountCents: 20000 }] })
  await registerPersonSettlement({ fromPersonId: b.id, toPersonId: a.id, amountCents: 10000, sourceAccountId: destination.id, destinationAccountId: origin.id, date: new Date().toISOString() })
  data = await getHomeFinanceData(); const pair = projectPersonBalances(data).relationships[0]
  assert.equal(pair.bToA, 10000); assert.equal(data.movements.length, 1); assert.equal(data.accounts.find((account) => account.id === origin.id).id, origin.id)
  await assert.rejects(() => registerPersonSettlement({ fromPersonId: b.id, toPersonId: a.id, amountCents: 10001, destinationAccountId: origin.id, date: new Date().toISOString() }), /supera/)
  assert.equal(data.settlements.length, 1)
  await cancelPersonSettlement({ settlementId: data.settlements[0].id })
  data = await getHomeFinanceData(); assert.ok(data.settlements[0].cancelledAt); assert.equal(projectPersonBalances(data).relationships[0].bToA, 20000)
  await assert.rejects(() => cancelPersonSettlement({ settlementId: data.settlements[0].id }), /anulada/)
})

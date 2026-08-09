import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { cancelInternalCompensation, createAccount, createInternalCompensation, getHomeFinanceData, initializeFinanceData, registerMovement, replenishInternalCompensation } from '../src/services/financeService.js'
import { accountBalanceCents } from '../src/domain/balanceCalculations.js'

const clear = () => new Promise((resolve, reject) => { const request = indexedDB.deleteDatabase('finanzapp'); request.onsuccess = resolve; request.onerror = () => reject(request.error) })
afterEach(clear)

test('compensación conserva el gasto y repone solo mediante el saldo interno', async () => {
  await initializeFinanceData(); let data = await getHomeFinanceData(), spaceId = data.spaces[0].id
  await createAccount({ spaceId, name: 'Efectivo', initialBalanceCents: 10000 }); await createAccount({ spaceId, name: 'Personal', initialBalanceCents: 10000 })
  data = await getHomeFinanceData(); const cash = data.accounts.find((a) => a.name === 'Efectivo'), personal = data.accounts.find((a) => a.name === 'Personal')
  await registerMovement({ accountId: cash.id, type: 'expense', amountCents: 8000, concept: 'Compra', category: 'Otros' })
  data = await getHomeFinanceData(); const movement = data.movements[0]
  await createInternalCompensation({ relatedMovementId: movement.id, sourceUsedAccountId: cash.id, intendedAccountId: personal.id, amountCents: 8000, date: new Date().toISOString(), note: 'Reponer efectivo' })
  data = await getHomeFinanceData(); assert.equal(data.movements.length, 1); assert.equal(data.compensations.length, 1); assert.equal(accountBalanceCents(cash, data.movements, [], [], [], [], [], data.compensations), 2000)
  await replenishInternalCompensation({ compensationId: data.compensations[0].id, sourceAccountId: personal.id })
  data = await getHomeFinanceData(); assert.ok(data.compensations[0].replenishedAt); assert.equal(data.movements.length, 1); assert.equal(accountBalanceCents(cash, data.movements, [], [], [], [], [], data.compensations), 10000); assert.equal(accountBalanceCents(personal, data.movements, [], [], [], [], [], data.compensations), 2000)
  await assert.rejects(() => replenishInternalCompensation({ compensationId: data.compensations[0].id, sourceAccountId: personal.id }), /ya fue repuesta/)
  await assert.rejects(() => cancelInternalCompensation({ compensationId: data.compensations[0].id }), /No puedes anular/)
})

import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { AccountRepository } from '../src/data/accountRepository.js'
import { accountBalanceCents } from '../src/domain/balanceCalculations.js'
import { archiveFinancialSpace, createAccount, createFinancialSpace, deleteFinancialSpace, getHomeFinanceData, initializeFinanceData, moveAccount, registerMovement, registerTransfer, restoreFinancialSpace } from '../src/services/financeService.js'

const clear = () => new Promise((resolve, reject) => { const request = indexedDB.deleteDatabase('finanzapp'); request.onsuccess = resolve; request.onerror = () => reject(request.error); request.onblocked = () => reject(new Error('La base de datos sigue abierta.')) })
afterEach(clear)

test('elimina definitivamente un espacio nuevo y completamente vacío', async () => {
  await initializeFinanceData()
  await createFinancialSpace({ name: 'Creado por error' })
  const space = (await getHomeFinanceData()).spaces.find((entry) => entry.name === 'Creado por error')
  await deleteFinancialSpace({ spaceId: space.id })
  await initializeFinanceData()
  assert.equal((await getHomeFinanceData()).spaces.some((entry) => entry.id === space.id), false)
})

test('archiva y restaura un espacio con historial sin alterar sus datos', async () => {
  await initializeFinanceData()
  let data = await getHomeFinanceData()
  const activeSpace = data.spaces[0]
  const account = data.accounts[0]
  await createFinancialSpace({ name: 'Historial' })
  const historySpace = (await getHomeFinanceData()).spaces.find((entry) => entry.name === 'Historial')
  await createAccount({ spaceId: activeSpace.id, name: 'Contrapartida', initialBalanceCents: 0 })
  const counterpart = (await AccountRepository.list()).find((entry) => entry.name === 'Contrapartida')
  await moveAccount({ accountId: account.id, spaceId: historySpace.id })
  await registerMovement({ accountId: account.id, type: 'expense', amountCents: 5000, concept: 'Compra', category: 'Otros' })
  await registerTransfer({ sourceAccountId: account.id, destinationAccountId: counterpart.id, amountCents: 1000, occurredAt: '2026-08-01T10:00:00.000Z', concept: 'Traslado' })
  data = await getHomeFinanceData()
  const before = { account: data.accounts.find((entry) => entry.id === account.id), movements: data.movements.filter((entry) => entry.accountId === account.id), transfers: data.transfers.filter((entry) => entry.sourceAccountId === account.id || entry.destinationAccountId === account.id) }
  const balance = accountBalanceCents(before.account, data.movements, data.initialBalanceCorrections, data.transfers)

  await assert.rejects(() => deleteFinancialSpace({ spaceId: historySpace.id }), /debe archivarse/)
  await archiveFinancialSpace({ spaceId: historySpace.id })
  data = await getHomeFinanceData()
  assert.ok(data.spaces.find((entry) => entry.id === historySpace.id).archivedAt)
  assert.equal(data.spaces.filter((entry) => !entry.archivedAt).some((entry) => entry.id === historySpace.id), false)
  assert.deepEqual(data.movements.filter((entry) => entry.accountId === account.id), before.movements)
  assert.deepEqual(data.transfers.filter((entry) => entry.sourceAccountId === account.id || entry.destinationAccountId === account.id), before.transfers)
  assert.equal(accountBalanceCents(data.accounts.find((entry) => entry.id === account.id), data.movements, data.initialBalanceCorrections, data.transfers), balance)
  await assert.rejects(() => registerMovement({ accountId: account.id, type: 'expense', amountCents: 100, concept: '', category: null }), /archivado/)
  await assert.rejects(() => registerTransfer({ sourceAccountId: account.id, destinationAccountId: counterpart.id, amountCents: 100, occurredAt: '2026-08-01T11:00:00.000Z' }), /archivado/)
  await assert.rejects(() => createAccount({ spaceId: historySpace.id, name: 'No permitida', initialBalanceCents: 0 }), /archivado/)

  await restoreFinancialSpace({ spaceId: historySpace.id })
  await initializeFinanceData()
  data = await getHomeFinanceData()
  const restored = data.spaces.find((entry) => entry.id === historySpace.id)
  assert.equal(restored.archivedAt, undefined)
  assert.equal(data.spaces.filter((entry) => !entry.archivedAt).some((entry) => entry.id === historySpace.id), true)
  assert.deepEqual(data.accounts.find((entry) => entry.id === account.id), before.account)
  assert.deepEqual(data.movements.filter((entry) => entry.accountId === account.id), before.movements)
  assert.deepEqual(data.transfers.filter((entry) => entry.sourceAccountId === account.id || entry.destinationAccountId === account.id), before.transfers)
  assert.equal(accountBalanceCents(data.accounts.find((entry) => entry.id === account.id), data.movements, data.initialBalanceCorrections, data.transfers), balance)
})

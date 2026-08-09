import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { AccountRepository } from '../src/data/accountRepository.js'
import { accountBalanceCents } from '../src/domain/balanceCalculations.js'
import { projectEconomicMovements } from '../src/domain/movementProjection.js'
import { correctMovement, createAccount, createFinancialSpace, getHomeFinanceData, initializeFinanceData, moveAccount, registerMovement, registerTransfer } from '../src/services/financeService.js'

const clear = () => new Promise((resolve, reject) => { const request = indexedDB.deleteDatabase('finanzapp'); request.onsuccess = resolve; request.onerror = () => reject(request.error); request.onblocked = () => reject(new Error('La base de datos sigue abierta.')) })
afterEach(clear)

test('mueve una cuenta sin alterar identidad, saldo ni historial financiero', async () => {
  await initializeFinanceData()
  const before = await getHomeFinanceData()
  const sourceSpace = before.spaces[0]
  await createFinancialSpace({ name: 'Ahorros' })
  const targetSpace = (await getHomeFinanceData()).spaces.find((space) => space.name === 'Ahorros')
  const account = (await AccountRepository.list())[0]
  await createAccount({ spaceId: sourceSpace.id, name: 'Efectivo', initialBalanceCents: 0 })
  const counterpart = (await AccountRepository.list()).find((entry) => entry.name === 'Efectivo')
  await registerMovement({ accountId: account.id, type: 'expense', amountCents: 5000, concept: 'Compra', category: 'Otros' })
  let data = await getHomeFinanceData()
  const movement = projectEconomicMovements({ movements: data.movements, corrections: data.corrections }).find((entry) => entry.accountId === account.id)
  await correctMovement({ rootMovementId: movement.rootMovementId, expectedLastCorrectedAt: movement.lastCorrectedAt, proposal: { concept: 'Compra corregida' } })
  await registerTransfer({ sourceAccountId: account.id, destinationAccountId: counterpart.id, amountCents: 1000, occurredAt: '2026-08-01T10:00:00.000Z', concept: 'Traslado' })
  data = await getHomeFinanceData()
  const originalAccount = data.accounts.find((entry) => entry.id === account.id)
  const originalBalance = accountBalanceCents(originalAccount, data.movements, data.initialBalanceCorrections, data.transfers)
  const originalMovements = data.movements.filter((entry) => entry.accountId === account.id)
  const originalCorrections = data.corrections.filter((entry) => entry.rootMovementId === movement.rootMovementId)
  const originalTransfers = data.transfers.filter((entry) => entry.sourceAccountId === account.id || entry.destinationAccountId === account.id)

  await moveAccount({ accountId: account.id, spaceId: targetSpace.id })
  await initializeFinanceData()
  const reloaded = await getHomeFinanceData()
  const moved = reloaded.accounts.find((entry) => entry.id === account.id)

  assert.equal(moved.id, originalAccount.id)
  assert.equal(moved.spaceId, targetSpace.id)
  assert.equal(moved.initialBalance, originalAccount.initialBalance)
  assert.equal(moved.createdAt, originalAccount.createdAt)
  assert.equal(moved.updatedAt, originalAccount.updatedAt)
  assert.equal(accountBalanceCents(moved, reloaded.movements, reloaded.initialBalanceCorrections, reloaded.transfers), originalBalance)
  assert.deepEqual(reloaded.movements.filter((entry) => entry.accountId === account.id), originalMovements)
  assert.deepEqual(reloaded.corrections.filter((entry) => entry.rootMovementId === movement.rootMovementId), originalCorrections)
  assert.deepEqual(reloaded.transfers.filter((entry) => entry.sourceAccountId === account.id || entry.destinationAccountId === account.id), originalTransfers)
  assert.equal(reloaded.accounts.some((entry) => entry.id === account.id && entry.spaceId === sourceSpace.id), false)
  assert.equal(reloaded.accounts.some((entry) => entry.id === account.id && entry.spaceId === targetSpace.id), true)
})

test('rechaza mover una cuenta al mismo espacio o a un espacio inexistente', async () => {
  await initializeFinanceData()
  const data = await getHomeFinanceData()
  const account = data.accounts[0]
  await assert.rejects(() => moveAccount({ accountId: account.id, spaceId: account.spaceId }), /ya pertenece/)
  await assert.rejects(() => moveAccount({ accountId: account.id, spaceId: 'inexistente' }), /ya no existe/)
})

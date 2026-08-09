import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { AccountRepository } from '../src/data/accountRepository.js'
import { openFinanceDb } from '../src/data/financeDb.js'
import { FinancialSpaceRepository } from '../src/data/financialSpaceRepository.js'
import { InitialBalanceCorrectionRepository } from '../src/data/initialBalanceCorrectionRepository.js'
import { accountSummaries, correctInitialBalance, createAccount, getHomeFinanceData, initializeFinanceData, registerMovement } from '../src/services/financeService.js'

function clearDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase('finanzapp')
    request.onsuccess = resolve
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('La base de datos sigue abierta.'))
  })
}

afterEach(clearDatabase)

const summaryFor = (data, accountId) => accountSummaries(data.spaces, data.accounts, data.movements, data.initialBalanceCorrections)
  .flatMap((space) => space.accounts).find((account) => account.id === accountId)

async function prepareAccount(initialBalanceCents = 10000) {
  await initializeFinanceData()
  const [space] = await FinancialSpaceRepository.list()
  await createAccount({ spaceId: space.id, name: 'Billetera', initialBalanceCents })
  const account = (await AccountRepository.list()).find((item) => item.name === 'Billetera')
  return { space, account }
}

test('crea cuentas con saldo inicial positivo, cero o negativo de forma explícita', async () => {
  await initializeFinanceData()
  const [space] = await FinancialSpaceRepository.list()
  await createAccount({ spaceId: space.id, name: 'Positiva', initialBalanceCents: 15000 })
  await createAccount({ spaceId: space.id, name: 'Cero', initialBalanceCents: 0 })
  await createAccount({ spaceId: space.id, name: 'Negativa', initialBalanceCents: -2500 })
  const accounts = await AccountRepository.list()
  assert.equal(accounts.find(({ name }) => name === 'Positiva').initialBalance, 15000)
  assert.equal(accounts.find(({ name }) => name === 'Cero').initialBalance, 0)
  assert.equal(accounts.find(({ name }) => name === 'Negativa').initialBalance, -2500)
  await assert.rejects(() => createAccount({ spaceId: space.id, name: 'Inválida', initialBalanceCents: 1.5 }), /saldo inicial válido/)
})

test('corrige el saldo inicial sin sobrescribir la cuenta ni crear movimientos', async () => {
  const { account } = await prepareAccount()
  await registerMovement({ accountId: account.id, type: 'expense', amountCents: 2000, concept: 'Compra', category: 'Otros' })
  const before = await getHomeFinanceData()
  const summary = summaryFor(before, account.id)
  const movementCount = before.movements.length
  const after = await correctInitialBalance({ accountId: account.id, expectedLastCorrectionId: null, expectedCurrentBalanceCents: summary.balanceCents, newInitialBalanceCents: 15000, reason: 'Saldo inicial incompleto' })
  const storedAccount = after.accounts.find(({ id }) => id === account.id)
  const corrected = summaryFor(after, account.id)
  assert.equal(storedAccount.initialBalance, 10000)
  assert.equal(after.movements.length, movementCount)
  assert.equal(corrected.effectiveInitialBalanceCents, 15000)
  assert.equal(corrected.balanceCents, 13000)
  assert.equal(after.balanceCents, 13000)
  assert.equal(after.spaceSummaries[0].balanceCents, 13000)
})

test('encadena varias correcciones y conserva from, to, motivo y relación', async () => {
  const { account } = await prepareAccount()
  let data = await getHomeFinanceData()
  let summary = summaryFor(data, account.id)
  data = await correctInitialBalance({ accountId: account.id, expectedLastCorrectionId: null, expectedCurrentBalanceCents: summary.balanceCents, newInitialBalanceCents: 12500, reason: 'Primera revisión' })
  summary = summaryFor(data, account.id)
  data = await correctInitialBalance({ accountId: account.id, expectedLastCorrectionId: summary.lastInitialBalanceCorrectionId, expectedCurrentBalanceCents: summary.balanceCents, newInitialBalanceCents: -500, reason: 'Era saldo deudor' })
  const corrections = await InitialBalanceCorrectionRepository.listByAccount(account.id)
  const first = corrections.find(({ previousCorrectionId }) => !previousCorrectionId)
  const second = corrections.find(({ previousCorrectionId }) => previousCorrectionId === first.id)
  assert.deepEqual({ from: first.fromAmount, to: first.toAmount, reason: first.reason }, { from: 10000, to: 12500, reason: 'Primera revisión' })
  assert.deepEqual({ from: second.fromAmount, to: second.toAmount, reason: second.reason }, { from: 12500, to: -500, reason: 'Era saldo deudor' })
  assert.equal(summaryFor(data, account.id).effectiveInitialBalanceCents, -500)
})

test('rechaza motivo vacío y ausencia de cambio sin persistir correcciones', async () => {
  const { account } = await prepareAccount()
  const data = await getHomeFinanceData()
  const summary = summaryFor(data, account.id)
  await assert.rejects(() => correctInitialBalance({ accountId: account.id, expectedCurrentBalanceCents: summary.balanceCents, newInitialBalanceCents: 12000, reason: '   ' }), /motivo/)
  await assert.rejects(() => correctInitialBalance({ accountId: account.id, expectedCurrentBalanceCents: summary.balanceCents, newInitialBalanceCents: 10000, reason: 'Sin cambio' }), /No hay cambios/)
  assert.equal((await InitialBalanceCorrectionRepository.list()).length, 0)
})

test('rechaza una corrección construida sobre otra versión del saldo inicial', async () => {
  const { account } = await prepareAccount()
  const snapshot = summaryFor(await getHomeFinanceData(), account.id)
  await correctInitialBalance({ accountId: account.id, expectedLastCorrectionId: null, expectedCurrentBalanceCents: snapshot.balanceCents, newInitialBalanceCents: 12000, reason: 'Primera' })
  await assert.rejects(() => correctInitialBalance({ accountId: account.id, expectedLastCorrectionId: null, expectedCurrentBalanceCents: snapshot.balanceCents, newInitialBalanceCents: 13000, reason: 'Segunda obsoleta' }), /cambió mientras/)
  assert.equal((await InitialBalanceCorrectionRepository.list()).length, 1)
})

test('rechaza la corrección si un movimiento cambió el saldo actual confirmado', async () => {
  const { account } = await prepareAccount()
  const snapshot = summaryFor(await getHomeFinanceData(), account.id)
  await registerMovement({ accountId: account.id, type: 'income', amountCents: 100, concept: '', category: null })
  await assert.rejects(() => correctInitialBalance({ accountId: account.id, expectedLastCorrectionId: null, expectedCurrentBalanceCents: snapshot.balanceCents, newInitialBalanceCents: 12000, reason: 'Vista obsoleta' }), /cambió mientras/)
  assert.equal((await InitialBalanceCorrectionRepository.list()).length, 0)
})

test('migra una instalación v3 a v4 sin modificar cuentas existentes', async () => {
  const existingAccount = { id: 'existing-account', spaceId: 'existing-space', name: 'Existente', initialBalance: 0, createdAt: '2026-07-01T10:00:00.000Z', updatedAt: '2026-07-01T10:00:00.000Z' }
  await new Promise((resolve, reject) => {
    const request = indexedDB.open('finanzapp', 3)
    request.onupgradeneeded = () => {
      const db = request.result
      const spaces = db.createObjectStore('financialSpaces', { keyPath: 'id' })
      spaces.add({ id: 'existing-space', name: 'Existente', createdAt: existingAccount.createdAt, updatedAt: existingAccount.updatedAt })
      const accounts = db.createObjectStore('accounts', { keyPath: 'id' })
      accounts.createIndex('spaceId', 'spaceId')
      accounts.add(existingAccount)
      db.createObjectStore('movements', { keyPath: 'id' }).createIndex('accountId', 'accountId')
      const corrections = db.createObjectStore('movementCorrections', { keyPath: 'id' })
      corrections.createIndex('rootMovementId', 'rootMovementId')
      corrections.createIndex('targetMovementId', 'targetMovementId')
      const metadata = db.createObjectStore('appMetadata', { keyPath: 'key' })
      metadata.add({ key: 'initial-finance-setup', completedAt: existingAccount.createdAt })
    }
    request.onsuccess = () => { request.result.close(); resolve() }
    request.onerror = () => reject(request.error)
  })
  const db = await openFinanceDb()
  try {
    assert.equal(db.version, 6)
    assert.equal(db.objectStoreNames.contains('initialBalanceCorrections'), true)
    assert.equal(db.objectStoreNames.contains('transfers'), true)
    assert.equal(db.objectStoreNames.contains('transferCorrections'), true)
  } finally { db.close() }
  const data = await getHomeFinanceData()
  assert.deepEqual(data.accounts, [existingAccount])
  assert.equal(data.initialBalanceCorrections.length, 0)
  assert.equal(data.balanceCents, 0)
})

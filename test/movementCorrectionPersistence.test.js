import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { AccountRepository } from '../src/data/accountRepository.js'
import { MovementCorrectionRepository } from '../src/data/movementCorrectionRepository.js'
import { openFinanceDb } from '../src/data/financeDb.js'
import { accountBalanceCents } from '../src/domain/balanceCalculations.js'
import { projectEconomicMovements } from '../src/domain/movementProjection.js'
import { correctMovement, getHomeFinanceData, initializeFinanceData, registerMovement, voidMovement } from '../src/services/financeService.js'

function clearDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase('finanzapp')
    request.onsuccess = resolve
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('La base de datos sigue abierta.'))
  })
}

afterEach(clearDatabase)

async function prepareExpense({ amount = 5000, concept = 'Almuerzo', category = 'Alimentación' } = {}) {
  await initializeFinanceData()
  const [account] = await AccountRepository.list()
  await registerMovement({ accountId: account.id, type: 'expense', amountCents: amount, concept, category })
  const data = await getHomeFinanceData()
  return { account, row: projectEconomicMovements(data)[0] }
}

const proposal = (row, overrides = {}) => ({ type: row.type, amountCents: row.amount, accountId: row.accountId, concept: row.concept, category: row.category, ...overrides })
const currentRow = async (rootMovementId) => projectEconomicMovements(await getHomeFinanceData()).find((row) => row.rootMovementId === rootMovementId)
const correct = async (row, overrides, reason = '') => correctMovement({ rootMovementId: row.rootMovementId, expectedLastCorrectedAt: row.lastCorrectedAt, proposal: proposal(row, overrides), reason })

test('migra una base v1 sin alterar movimientos existentes', async () => {
  await new Promise((resolve, reject) => {
    const request = indexedDB.open('finanzapp', 1)
    request.onupgradeneeded = () => {
      const db = request.result
      db.createObjectStore('financialSpaces', { keyPath: 'id' })
      db.createObjectStore('accounts', { keyPath: 'id' }).createIndex('spaceId', 'spaceId')
      const movements = db.createObjectStore('movements', { keyPath: 'id' })
      movements.createIndex('accountId', 'accountId')
      movements.add({ id: 'legacy-movement', accountId: 'legacy-account', type: 'income', amount: 100, concept: '', category: null, createdAt: '2026-07-31T10:00:00.000Z' })
    }
    request.onsuccess = () => { request.result.close(); resolve() }
    request.onerror = () => reject(request.error)
  })
  const db = await openFinanceDb()
  try {
    assert.equal(db.version, 6)
    assert.equal(db.objectStoreNames.contains('movementCorrections'), true)
    assert.equal(db.objectStoreNames.contains('appMetadata'), true)
    assert.equal(db.objectStoreNames.contains('initialBalanceCorrections'), true)
    assert.equal(db.objectStoreNames.contains('transfers'), true)
    assert.equal(db.objectStoreNames.contains('transferCorrections'), true)
    const movement = await new Promise((resolve, reject) => {
      const request = db.transaction('movements', 'readonly').objectStore('movements').get('legacy-movement')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    assert.equal(movement.amount, 100)
  } finally { db.close() }
  await initializeFinanceData()
  const data = await getHomeFinanceData()
  assert.equal(data.spaces.length, 0)
  assert.equal(data.accounts.length, 0)
  assert.deepEqual(data.movements.map(({ id, amount }) => ({ id, amount })), [{ id: 'legacy-movement', amount: 100 }])
})

test('una corrección descriptiva seguida de una financiera conserva los valores vigentes completos', async () => {
  const { row } = await prepareExpense()
  await correct(row, { concept: 'Almuerzo universidad' })
  const afterDescription = await currentRow(row.rootMovementId)
  await correct(afterDescription, { amountCents: 4500 }, 'Monto incorrecto')
  const final = await currentRow(row.rootMovementId)
  assert.equal(final.amount, 4500)
  assert.equal(final.concept, 'Almuerzo universidad')
})

test('varias correcciones descriptivas previas quedan incorporadas en el reemplazo financiero', async () => {
  const { row } = await prepareExpense()
  await correct(row, { concept: 'Almuerzo de universidad' })
  let current = await currentRow(row.rootMovementId)
  await correct(current, { category: 'Otros' })
  current = await currentRow(row.rootMovementId)
  await correct(current, { amountCents: 4700 }, 'Monto incorrecto')
  const data = await getHomeFinanceData()
  const final = projectEconomicMovements(data)[0]
  const correction = (await MovementCorrectionRepository.list()).find((item) => item.kind === 'financial')
  const replacement = data.movements.find((movement) => movement.id === correction.replacementMovementId)
  assert.equal(final.concept, 'Almuerzo de universidad')
  assert.equal(final.category, 'Otros')
  assert.equal(replacement.concept, 'Almuerzo de universidad')
  assert.equal(replacement.category, 'Otros')
})

test('gasto a ingreso normaliza categoría después de una corrección descriptiva de categoría', async () => {
  const { row } = await prepareExpense()
  await correct(row, { category: 'Transporte' })
  const current = await currentRow(row.rootMovementId)
  await correct(current, { type: 'income', category: 'Transporte' }, 'Tipo incorrecto')
  const final = await currentRow(row.rootMovementId)
  assert.equal(final.type, 'income')
  assert.equal(final.category, null)
})

test('una corrección financiera seguida de una descriptiva se aplica a la nueva versión', async () => {
  const { row } = await prepareExpense()
  await correct(row, { amountCents: 4200 }, 'Monto incorrecto')
  const financial = await currentRow(row.rootMovementId)
  await correct(financial, { concept: 'Taxi a casa' })
  const final = await currentRow(row.rootMovementId)
  const corrections = await MovementCorrectionRepository.list()
  const descriptive = corrections.find((item) => item.kind === 'descriptive')
  assert.equal(final.amount, 4200)
  assert.equal(final.concept, 'Taxi a casa')
  assert.equal(descriptive.targetMovementId, financial.currentMovementId)
})

test('una corrección financiera sobre un reemplazo ya corregido mantiene una única representación vigente', async () => {
  const { row } = await prepareExpense()
  await correct(row, { amountCents: 4500 }, 'Monto incorrecto')
  const first = await currentRow(row.rootMovementId)
  await correct(first, { amountCents: 4000 }, 'Monto aún incorrecto')
  const data = await getHomeFinanceData()
  const projected = projectEconomicMovements(data)
  assert.equal(projected.length, 1)
  assert.equal(projected[0].amount, 4000)
  assert.equal(data.movements.length, 5)
})

test('anula de forma atómica, conserva la fila y neutraliza el saldo', async () => {
  await initializeFinanceData()
  const [initialAccount] = await AccountRepository.list()
  const account = { ...initialAccount, initialBalance: 90 }
  await AccountRepository.update(account)
  await registerMovement({ accountId: account.id, type: 'income', amountCents: 100, concept: 'Ingreso posterior' })
  const beforeVoid = await getHomeFinanceData()
  const row = projectEconomicMovements(beforeVoid)[0]
  assert.equal(accountBalanceCents(account, beforeVoid.movements), 190)
  await voidMovement({ rootMovementId: row.rootMovementId, expectedLastCorrectedAt: row.lastCorrectedAt, reason: 'Duplicado' })
  const data = await getHomeFinanceData()
  const [projected] = projectEconomicMovements(data)
  assert.equal(projected.isVoided, true)
  assert.equal(accountBalanceCents(account, data.movements), 90)
  assert.equal(data.movements.length, 2)
})

test('rechaza una corrección financiera sin motivo sin persistir movimientos parciales', async () => {
  const { row } = await prepareExpense()
  await assert.rejects(() => correct(row, { amountCents: 4500 }), /motivo/)
  const data = await getHomeFinanceData()
  assert.equal(data.movements.length, 1)
  assert.equal(data.corrections.length, 0)
})

import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { AccountRepository } from '../src/data/accountRepository.js'
import { openFinanceDb, requestAsPromise, STORES } from '../src/data/financeDb.js'
import { FinancialSpaceRepository } from '../src/data/financialSpaceRepository.js'
import { MovementRepository } from '../src/data/movementRepository.js'
import { createAccount, createFinancialSpace, initializeFinanceData, registerMovement, renameAccount, renameFinancialSpace } from '../src/services/financeService.js'

function clearDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase('finanzapp')
    request.onsuccess = resolve
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('La base de datos sigue abierta.'))
  })
}

afterEach(clearDatabase)

async function readFinanceStores() {
  const db = await openFinanceDb()
  try {
    const transaction = db.transaction([STORES.spaces, STORES.accounts, STORES.movements, STORES.corrections, STORES.metadata, STORES.initialBalanceCorrections], 'readonly')
    return Promise.all([
      requestAsPromise(transaction.objectStore(STORES.spaces).getAll(), 'No se pudieron leer los espacios.'),
      requestAsPromise(transaction.objectStore(STORES.accounts).getAll(), 'No se pudieron leer las cuentas.'),
      requestAsPromise(transaction.objectStore(STORES.movements).getAll(), 'No se pudieron leer los movimientos.'),
      requestAsPromise(transaction.objectStore(STORES.corrections).getAll(), 'No se pudieron leer las correcciones.'),
      requestAsPromise(transaction.objectStore(STORES.metadata).getAll(), 'No se pudieron leer los metadatos.'),
      requestAsPromise(transaction.objectStore(STORES.initialBalanceCorrections).getAll(), 'No se pudieron leer las correcciones de saldo inicial.'),
    ])
  } finally { db.close() }
}

function createVersionTwoDatabase({ spaces = [], accounts = [], movements = [], corrections = [] } = {}) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('finanzapp', 2)
    request.onupgradeneeded = () => {
      const db = request.result
      const spaceStore = db.createObjectStore('financialSpaces', { keyPath: 'id' })
      const accountStore = db.createObjectStore('accounts', { keyPath: 'id' })
      accountStore.createIndex('spaceId', 'spaceId')
      const movementStore = db.createObjectStore('movements', { keyPath: 'id' })
      movementStore.createIndex('accountId', 'accountId')
      const correctionStore = db.createObjectStore('movementCorrections', { keyPath: 'id' })
      correctionStore.createIndex('rootMovementId', 'rootMovementId')
      correctionStore.createIndex('targetMovementId', 'targetMovementId')
      spaces.forEach((entry) => spaceStore.add(entry))
      accounts.forEach((entry) => accountStore.add(entry))
      movements.forEach((entry) => movementStore.add(entry))
      corrections.forEach((entry) => correctionStore.add(entry))
    }
    request.onsuccess = () => { request.result.close(); resolve() }
    request.onerror = () => reject(request.error)
  })
}

test('una instalación limpia crea las entidades iniciales y el marcador', async () => {
  await initializeFinanceData()
  const [spaces, accounts, movements, corrections, metadata] = await readFinanceStores()
  assert.deepEqual(spaces.map(({ name }) => name), ['Personal'])
  assert.equal(accounts.length, 1)
  assert.equal(accounts[0].name, 'Cuenta principal')
  assert.equal(accounts[0].spaceId, spaces[0].id)
  assert.equal(accounts[0].initialBalance, 0)
  assert.equal(movements.length, 0)
  assert.equal(corrections.length, 0)
  assert.deepEqual(metadata.map(({ key }) => key), ['initial-finance-setup'])
})

test('la inicialización es idempotente y no duplica los datos iniciales', async () => {
  await initializeFinanceData()
  const [initialSpaces, initialAccounts] = await readFinanceStores()
  await initializeFinanceData()
  const [spaces, accounts, , , metadata] = await readFinanceStores()
  assert.equal(spaces.length, 1)
  assert.equal(accounts.length, 1)
  assert.equal(metadata.length, 1)
  assert.equal(spaces[0].id, initialSpaces[0].id)
  assert.equal(accounts[0].id, initialAccounts[0].id)
})

test('un marcador existente impide recrear entidades aunque no haya datos financieros', async () => {
  await initializeFinanceData()
  const db = await openFinanceDb()
  try {
    const transaction = db.transaction([STORES.spaces, STORES.accounts, STORES.movements, STORES.corrections, STORES.initialBalanceCorrections], 'readwrite')
    transaction.objectStore(STORES.spaces).clear()
    transaction.objectStore(STORES.accounts).clear()
    transaction.objectStore(STORES.movements).clear()
    transaction.objectStore(STORES.corrections).clear()
    transaction.objectStore(STORES.initialBalanceCorrections).clear()
    await new Promise((resolve, reject) => {
      transaction.oncomplete = resolve
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally { db.close() }
  await initializeFinanceData()
  const [spaces, accounts, movements, corrections, metadata] = await readFinanceStores()
  assert.equal(spaces.length, 0)
  assert.equal(accounts.length, 0)
  assert.equal(movements.length, 0)
  assert.equal(corrections.length, 0)
  assert.equal(metadata.length, 1)
})

test('renombrar el espacio inicial y recargar no recrea entidades', async () => {
  await initializeFinanceData()
  const [space] = await FinancialSpaceRepository.list()
  const [account] = await AccountRepository.list()
  await renameFinancialSpace({ spaceId: space.id, name: 'Hogar' })
  await initializeFinanceData()
  const [spaces, accounts] = await readFinanceStores()
  assert.deepEqual(spaces.map(({ id, name }) => ({ id, name })), [{ id: space.id, name: 'Hogar' }])
  assert.deepEqual(accounts.map(({ id, spaceId }) => ({ id, spaceId })), [{ id: account.id, spaceId: space.id }])
})

test('renombrar la cuenta inicial y recargar no recrea entidades', async () => {
  await initializeFinanceData()
  const [account] = await AccountRepository.list()
  await renameAccount({ accountId: account.id, name: 'Billetera' })
  await initializeFinanceData()
  const [, accounts] = await readFinanceStores()
  assert.deepEqual(accounts.map(({ id, name }) => ({ id, name })), [{ id: account.id, name: 'Billetera' }])
})

test('renombrar espacio y cuenta iniciales y recargar conserva la estructura', async () => {
  await initializeFinanceData()
  const [space] = await FinancialSpaceRepository.list()
  const [account] = await AccountRepository.list()
  await renameFinancialSpace({ spaceId: space.id, name: 'Familia' })
  await renameAccount({ accountId: account.id, name: 'Efectivo diario' })
  await initializeFinanceData()
  const [spaces, accounts, , , metadata] = await readFinanceStores()
  assert.deepEqual(spaces.map(({ id, name }) => ({ id, name })), [{ id: space.id, name: 'Familia' }])
  assert.deepEqual(accounts.map(({ id, spaceId, name }) => ({ id, spaceId, name })), [{ id: account.id, spaceId: space.id, name: 'Efectivo diario' }])
  assert.equal(metadata.length, 1)
})

test('migra una instalación v2 existente sin modificar sus datos financieros', async () => {
  const space = { id: 'existing-space', name: 'Familia', createdAt: '2026-07-01T10:00:00.000Z', updatedAt: '2026-07-02T10:00:00.000Z' }
  const account = { id: 'existing-account', spaceId: space.id, name: 'Billetera', initialBalance: 0, createdAt: '2026-07-01T10:00:00.000Z', updatedAt: '2026-07-02T10:00:00.000Z' }
  const movement = { id: 'existing-movement', accountId: account.id, type: 'expense', amount: 2500, concept: 'Compra', category: 'Otros', createdAt: '2026-07-03T10:00:00.000Z' }
  const correction = { id: 'existing-correction', kind: 'descriptive', targetMovementId: movement.id, rootMovementId: movement.id, descriptiveChanges: { concept: { from: 'Compra', to: 'Compra diaria' } }, reason: null, createdAt: '2026-07-04T10:00:00.000Z' }
  await createVersionTwoDatabase({ spaces: [space], accounts: [account], movements: [movement], corrections: [correction] })
  await initializeFinanceData()
  const [spaces, accounts, movements, corrections, metadata] = await readFinanceStores()
  assert.deepEqual(spaces, [space])
  assert.deepEqual(accounts, [account])
  assert.deepEqual(movements, [movement])
  assert.deepEqual(corrections, [correction])
  assert.deepEqual(metadata.map(({ key }) => key), ['initial-finance-setup'])
})

test('dos inicializaciones concurrentes crean una sola estructura inicial', async () => {
  await Promise.all([initializeFinanceData(), initializeFinanceData()])
  const [spaces, accounts, , , metadata] = await readFinanceStores()
  assert.equal(spaces.length, 1)
  assert.equal(accounts.length, 1)
  assert.equal(metadata.length, 1)
})

test('un movimiento exige una cuenta existente y no modifica saldos persistidos', async () => {
  await initializeFinanceData()
  const [account] = await AccountRepository.list()
  await assert.rejects(() => registerMovement({ accountId: 'inexistente', type: 'income', amountCents: 100, concept: '' }))
  await registerMovement({ accountId: account.id, type: 'income', amountCents: 1250, concept: 'Prueba' })
  const [storedAccount] = await AccountRepository.list()
  const movements = await MovementRepository.list()
  assert.equal(storedAccount.initialBalance, 0)
  assert.equal(movements.length, 1)
  assert.equal(movements[0].amount, 1250)
  assert.ok(movements[0].createdAt)
  assert.equal(movements[0].category, null)
})

test('la categoría se conserva solo para gastos y el concepto puede estar vacío', async () => {
  await initializeFinanceData()
  const [account] = await AccountRepository.list()
  await registerMovement({ accountId: account.id, type: 'income', amountCents: 100, concept: '', category: 'No corresponde' })
  await registerMovement({ accountId: account.id, type: 'expense', amountCents: 200, concept: '', category: '' })
  await registerMovement({ accountId: account.id, type: 'expense', amountCents: 300, concept: 'Almuerzo', category: 'Alimentación' })
  const movements = await MovementRepository.list()
  assert.equal(movements.find((movement) => movement.amount === 100).category, null)
  assert.equal(movements.find((movement) => movement.amount === 100).concept, '')
  assert.equal(movements.find((movement) => movement.amount === 200).category, null)
  assert.equal(movements.find((movement) => movement.amount === 300).category, 'Alimentación')
})

test('una cuenta se crea en un espacio existente y puede renombrarse', async () => {
  await initializeFinanceData()
  const [space] = await FinancialSpaceRepository.list()
  await createAccount({ spaceId: space.id, name: 'Efectivo', initialBalanceCents: 0 })
  let accounts = await AccountRepository.list()
  const cash = accounts.find((account) => account.name === 'Efectivo')
  assert.equal(cash.spaceId, space.id)
  assert.equal(cash.initialBalance, 0)
  await renameAccount({ accountId: cash.id, name: 'Caja chica' })
  accounts = await AccountRepository.list()
  assert.equal(accounts.find((account) => account.id === cash.id).name, 'Caja chica')
})

test('un espacio financiero se crea y se renombra sin perder sus cuentas', async () => {
  await initializeFinanceData()
  await createFinancialSpace({ name: ' Ahorros ' })
  let spaces = await FinancialSpaceRepository.list()
  const savings = spaces.find((space) => space.name === 'Ahorros')
  assert.ok(savings)
  await createAccount({ spaceId: savings.id, name: 'Fondo de emergencia', initialBalanceCents: 0 })
  await renameFinancialSpace({ spaceId: savings.id, name: 'DL8' })
  spaces = await FinancialSpaceRepository.list()
  const renamed = spaces.find((space) => space.id === savings.id)
  const accounts = await AccountRepository.list()
  assert.equal(renamed.name, 'DL8')
  assert.equal(accounts.find((account) => account.name === 'Fondo de emergencia').spaceId, savings.id)
})

test('los espacios financieros no permiten nombres vacíos ni duplicados', async () => {
  await initializeFinanceData()
  await assert.rejects(() => createFinancialSpace({ name: '   ' }), /Ingresa un nombre/)
  await assert.rejects(() => createFinancialSpace({ name: 'personal' }), /Ya existe un espacio/)
  await createFinancialSpace({ name: 'Ahorros' })
  const spaces = await FinancialSpaceRepository.list()
  const personal = spaces.find((space) => space.name === 'Personal')
  const savings = spaces.find((space) => space.name === 'Ahorros')
  await assert.rejects(() => renameFinancialSpace({ spaceId: savings.id, name: ' PERSONAL ' }), /Ya existe un espacio/)
  assert.equal(personal.name, 'Personal')
})

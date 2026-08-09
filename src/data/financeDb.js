const DATABASE_NAME = 'finanzapp'
const DATABASE_VERSION = 18
const STORES = { spaces: 'financialSpaces', accounts: 'accounts', persons: 'persons', contexts: 'entityContexts', settlements: 'personSettlements', compensations: 'internalCompensations', dailyClosings: 'dailyClosings', movements: 'movements', corrections: 'movementCorrections', initialBalanceCorrections: 'initialBalanceCorrections', transfers: 'transfers', transferCorrections: 'transferCorrections', loans: 'loans', loanRepayments: 'loanRepayments', investments: 'investments', investmentRecoveries: 'investmentRecoveries', ownershipEntries: 'moneyOwnershipEntries', monthlyBudgets: 'monthlyBudgets', expenseCategories: 'expenseCategories', metadata: 'appMetadata', coordination: 'operationCoordination' }
const BACKUP_STATUS_KEY = 'backup-status'
const LEGACY_REVISION_KEY = 'finance-revision'
const BACKUP_STATUS_CHANNEL = 'finanzapp-backup-status'

export class FinanceStorageError extends Error {
  constructor(message, cause) { super(message); this.name = 'FinanceStorageError'; this.cause = cause }
}

function requestAsPromise(request, message) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(new FinanceStorageError(message, request.error))
  })
}

export function openFinanceDb() {
  if (!globalThis.indexedDB) return Promise.reject(new FinanceStorageError('IndexedDB no está disponible en este navegador.'))
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION)
    request.onupgradeneeded = (event) => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORES.spaces)) db.createObjectStore(STORES.spaces, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(STORES.accounts)) {
        const accounts = db.createObjectStore(STORES.accounts, { keyPath: 'id' })
        accounts.createIndex('spaceId', 'spaceId', { unique: false })
      }
      if (!db.objectStoreNames.contains(STORES.persons)) db.createObjectStore(STORES.persons, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(STORES.contexts)) db.createObjectStore(STORES.contexts, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(STORES.settlements)) db.createObjectStore(STORES.settlements, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(STORES.compensations)) db.createObjectStore(STORES.compensations, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(STORES.dailyClosings)) db.createObjectStore(STORES.dailyClosings, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(STORES.movements)) {
        const movements = db.createObjectStore(STORES.movements, { keyPath: 'id' })
        movements.createIndex('accountId', 'accountId', { unique: false })
      }
      if (!db.objectStoreNames.contains(STORES.corrections)) {
        const corrections = db.createObjectStore(STORES.corrections, { keyPath: 'id' })
        corrections.createIndex('rootMovementId', 'rootMovementId', { unique: false })
        corrections.createIndex('targetMovementId', 'targetMovementId', { unique: false })
      }
      if (!db.objectStoreNames.contains(STORES.initialBalanceCorrections)) {
        const initialBalanceCorrections = db.createObjectStore(STORES.initialBalanceCorrections, { keyPath: 'id' })
        initialBalanceCorrections.createIndex('accountId', 'accountId', { unique: false })
        initialBalanceCorrections.createIndex('previousCorrectionId', 'previousCorrectionId', { unique: true })
      }
      if (!db.objectStoreNames.contains(STORES.transfers)) {
        const transfers = db.createObjectStore(STORES.transfers, { keyPath: 'id' })
        transfers.createIndex('sourceAccountId', 'sourceAccountId', { unique: false })
        transfers.createIndex('destinationAccountId', 'destinationAccountId', { unique: false })
      }
      if (!db.objectStoreNames.contains(STORES.transferCorrections)) {
        const corrections = db.createObjectStore(STORES.transferCorrections, { keyPath: 'id' })
        corrections.createIndex('rootTransferId', 'rootTransferId', { unique: false })
        corrections.createIndex('targetTransferId', 'targetTransferId', { unique: false })
      }
      if (!db.objectStoreNames.contains(STORES.loans)) {
        const loans = db.createObjectStore(STORES.loans, { keyPath: 'id' })
        loans.createIndex('spaceId', 'spaceId', { unique: false })
        loans.createIndex('originAccountId', 'originAccountId', { unique: false })
      }
      if (!db.objectStoreNames.contains(STORES.loanRepayments)) {
        const repayments = db.createObjectStore(STORES.loanRepayments, { keyPath: 'id' })
        repayments.createIndex('loanId', 'loanId', { unique: false })
        repayments.createIndex('receivingAccountId', 'receivingAccountId', { unique: false })
      }
      if (!db.objectStoreNames.contains(STORES.investments)) {
        const investments = db.createObjectStore(STORES.investments, { keyPath: 'id' })
        investments.createIndex('spaceId', 'spaceId', { unique: false })
      }
      if (!db.objectStoreNames.contains(STORES.investmentRecoveries)) {
        const recoveries = db.createObjectStore(STORES.investmentRecoveries, { keyPath: 'id' })
        recoveries.createIndex('investmentId', 'investmentId', { unique: false })
        recoveries.createIndex('destinationAccountId', 'destinationAccountId', { unique: false })
      }
      if (!db.objectStoreNames.contains(STORES.ownershipEntries)) {
        const entries = db.createObjectStore(STORES.ownershipEntries, { keyPath: 'id' })
        entries.createIndex('accountId', 'accountId', { unique: false })
        entries.createIndex('sourceId', 'sourceId', { unique: false })
      }
      if (!db.objectStoreNames.contains(STORES.monthlyBudgets)) {
        const budgets = db.createObjectStore(STORES.monthlyBudgets, { keyPath: 'id' })
        budgets.createIndex('contextMonth', ['contextId', 'month'], { unique: true })
      }
      if (!db.objectStoreNames.contains(STORES.expenseCategories)) db.createObjectStore(STORES.expenseCategories, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(STORES.metadata)) db.createObjectStore(STORES.metadata, { keyPath: 'key' })
      if (!db.objectStoreNames.contains(STORES.coordination)) db.createObjectStore(STORES.coordination, { keyPath: 'key' })
      if (request.transaction && event.oldVersion < 7) {
        const coordination = request.transaction.objectStore(STORES.coordination)
        const legacy = coordination.get(LEGACY_REVISION_KEY)
        legacy.onsuccess = () => {
          const value = legacy.result?.value
          coordination.put({ key: BACKUP_STATUS_KEY, schemaVersion: 1, dataRevision: Number.isSafeInteger(value) && value >= 0 ? value : 0, lastConfirmedBackupRevision: null, lastConfirmedAt: null, lastConfirmedExportedAt: null, lastConfirmedIntegritySha256: null, lastConfirmedSource: null, lastAttemptAt: null, lastAttemptOutcome: null, lastAttemptRevision: null, lastAttemptIntegritySha256: null })
        }
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(new FinanceStorageError('No se pudo abrir la información local.', request.error))
  })
}

export async function withStore(storeName, mode, work) {
  const db = await openFinanceDb()
  try {
    const names = mode === 'readwrite' ? [storeName, STORES.coordination] : storeName
    const transaction = db.transaction(names, mode)
    if (mode === 'readwrite') await assertWritable(transaction.objectStore(STORES.coordination))
    const result = await work(transaction.objectStore(storeName), transaction)
    if (mode === 'readwrite') await incrementDataRevision(transaction.objectStore(STORES.coordination))
    await new Promise((resolve, reject) => {
      transaction.oncomplete = resolve
      transaction.onerror = () => reject(new FinanceStorageError('No se pudo guardar la información local.', transaction.error))
      transaction.onabort = () => reject(new FinanceStorageError('Se canceló la actualización local.', transaction.error))
    })
    if (mode === 'readwrite') publishBackupStatus()
    return result
  } finally { db.close() }
}

export async function readBackupStatus(coordinationStore) {
  const status = await requestAsPromise(coordinationStore.get(BACKUP_STATUS_KEY), 'No se pudo leer el estado de respaldo.')
  if (!status) throw new FinanceStorageError('No se pudo inicializar el estado de respaldo.')
  return status
}

export async function incrementDataRevision(coordinationStore) {
  const status = await readBackupStatus(coordinationStore)
  const dataRevision = status.dataRevision + 1
  coordinationStore.put({ ...status, dataRevision })
  return dataRevision
}

export function publishBackupStatus() {
  try { const channel = new globalThis.BroadcastChannel(BACKUP_STATUS_CHANNEL); channel.postMessage({ type: 'refresh' }); channel.close() } catch { /* BroadcastChannel is optional. */ }
}

export async function assertWritable(coordinationStore, ownerId = null) {
  const lock = await requestAsPromise(coordinationStore.get('full-restore-lock'), 'No se pudo verificar la restauración en curso.')
  if (lock && lock.ownerId !== ownerId) throw new FinanceStorageError('Hay una restauración en curso en otra pestaña.')
}

export function createId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export { BACKUP_STATUS_KEY, BACKUP_STATUS_CHANNEL, LEGACY_REVISION_KEY, requestAsPromise, STORES }

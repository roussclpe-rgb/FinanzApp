import { assertWritable, FinanceStorageError, incrementDataRevision, readBackupStatus, requestAsPromise, STORES, openFinanceDb } from './financeDb.js'

const mappings = {
  financialSpaces: STORES.spaces,
  entityContexts: STORES.contexts,
  accounts: STORES.accounts,
  persons: STORES.persons,
  personSettlements: STORES.settlements,
  internalCompensations: STORES.compensations,
  dailyClosings: STORES.dailyClosings,
  movements: STORES.movements,
  movementCorrections: STORES.corrections,
  initialBalanceCorrections: STORES.initialBalanceCorrections,
  transfers: STORES.transfers,
  transferCorrections: STORES.transferCorrections,
  loans: STORES.loans,
  loanRepayments: STORES.loanRepayments,
  investments: STORES.investments,
  investmentRecoveries: STORES.investmentRecoveries,
  moneyOwnershipEntries: STORES.ownershipEntries,
  monthlyBudgets: STORES.monthlyBudgets,
  expenseCategories: STORES.expenseCategories,
  appMetadata: STORES.metadata,
}
const storeNames = Object.values(mappings)
const complete = (transaction, message) => new Promise((resolve, reject) => {
  transaction.oncomplete = resolve
  transaction.onerror = () => reject(new FinanceStorageError(message, transaction.error))
  transaction.onabort = () => reject(new FinanceStorageError(message, transaction.error))
})

export async function readBackupSnapshot() {
  const db = await openFinanceDb()
  try {
    const transaction = db.transaction([...storeNames, STORES.coordination], 'readonly')
    const values = await Promise.all(Object.entries(mappings).map(async ([name, store]) => [name, await requestAsPromise(transaction.objectStore(store).getAll(), 'No se pudo leer el respaldo local.')]))
    const backupStatus = await readBackupStatus(transaction.objectStore(STORES.coordination))
    await complete(transaction, 'No se pudo completar la lectura local.')
    return { ...Object.fromEntries(values), revision: backupStatus.dataRevision, dataRevision: backupStatus.dataRevision }
  } finally { db.close() }
}

export async function replaceBackupData(data, expectedRevision, confirmedBackup, fault = null) {
  const db = await openFinanceDb()
  try {
    const transaction = db.transaction([...storeNames, STORES.coordination], 'readwrite')
    try {
      const coordination = transaction.objectStore(STORES.coordination)
      await assertWritable(coordination)
      const status = await readBackupStatus(coordination)
      if (status.dataRevision !== expectedRevision) throw new FinanceStorageError('Los datos locales cambiaron; genera nuevamente el respaldo preventivo.')
      for (const store of storeNames) transaction.objectStore(store).clear()
      if (fault === 'after-clear') throw new Error('Fallo inducido después de limpiar.')
      for (const [name, store] of Object.entries(mappings)) for (const entry of data[name]) transaction.objectStore(store).add(entry)
      if (fault === 'after-write') throw new Error('Fallo inducido después de escribir.')
      const checks = await Promise.all(Object.entries(mappings).map(async ([name, store]) => [name, await requestAsPromise(transaction.objectStore(store).count(), 'No se pudo verificar la restauración.')]))
      for (const [name, count] of checks) if (count !== data[name].length) throw new Error(`La colección ${name} no se restauró completamente.`)
      const dataRevision = await incrementDataRevision(coordination)
      coordination.put({ ...status, dataRevision, lastConfirmedBackupRevision: dataRevision, lastConfirmedAt: new Date().toISOString(), lastConfirmedExportedAt: confirmedBackup.exportedAt, lastConfirmedIntegritySha256: confirmedBackup.integritySha256, lastConfirmedSource: 'restored-file', lastAttemptAt: new Date().toISOString(), lastAttemptOutcome: 'saved', lastAttemptRevision: dataRevision, lastAttemptIntegritySha256: confirmedBackup.integritySha256 })
      await complete(transaction, 'No se pudo completar la restauración.')
    } catch (error) {
      try { transaction.abort() } catch { /* already completed */ }
      throw error
    }
  } finally { db.close() }
}

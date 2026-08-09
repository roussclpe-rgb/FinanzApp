import { BACKUP_STATUS_CHANNEL, FinanceStorageError, openFinanceDb, publishBackupStatus, readBackupStatus, STORES } from '../data/financeDb.js'
const complete = (transaction, message) => new Promise((resolve, reject) => {
  transaction.oncomplete = resolve
  transaction.onerror = () => reject(new FinanceStorageError(message, transaction.error))
  transaction.onabort = () => reject(new FinanceStorageError(message, transaction.error))
})


export async function getBackupStatus() {
  const db = await openFinanceDb()
  try {
    const transaction = db.transaction(STORES.coordination, 'readonly')
    const status = await readBackupStatus(transaction.objectStore(STORES.coordination))
    await complete(transaction, 'No se pudo leer el estado de respaldo.')
    return { ...status, backupPending: status.lastConfirmedBackupRevision === null || status.dataRevision !== status.lastConfirmedBackupRevision }
  } finally { db.close() }
}

export async function recordBackupAttempt({ outcome, snapshotRevision, exportedAt, integritySha256 }) {
  const db = await openFinanceDb()
  try {
    const transaction = db.transaction(STORES.coordination, 'readwrite')
    const coordination = transaction.objectStore(STORES.coordination)
    const status = await readBackupStatus(coordination)
    const attempted = { ...status, lastAttemptAt: new Date().toISOString(), lastAttemptOutcome: outcome, lastAttemptRevision: snapshotRevision, lastAttemptIntegritySha256: integritySha256 }
    const next = outcome === 'saved'
      ? { ...attempted, lastConfirmedBackupRevision: snapshotRevision, lastConfirmedAt: attempted.lastAttemptAt, lastConfirmedExportedAt: exportedAt, lastConfirmedIntegritySha256: integritySha256, lastConfirmedSource: 'saved' }
      : attempted
    coordination.put(next)
    await complete(transaction, 'No se pudo registrar el resultado del respaldo.')
    publishBackupStatus()
    return { ...next, backupPending: next.lastConfirmedBackupRevision === null || next.dataRevision !== next.lastConfirmedBackupRevision }
  } finally { db.close() }
}

export function listenForBackupStatus(onRefresh) {
  if (!globalThis.BroadcastChannel) return () => {}
  const channel = new globalThis.BroadcastChannel(BACKUP_STATUS_CHANNEL)
  channel.onmessage = () => onRefresh()
  return () => channel.close()
}

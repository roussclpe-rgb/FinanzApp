import { buildBackup, fileName } from '../domain/backupFormat.js'
import { validateBackup } from '../domain/backupValidation.js'
import { readBackupSnapshot, replaceBackupData } from '../data/backupRepository.js'
import { recordBackupAttempt } from './backupStatusService.js'
import { saveBackupFile } from './browserFileService.js'

const financialDataExists = (snapshot) => ['financialSpaces', 'accounts', 'persons', 'internalCompensations', 'movements', 'movementCorrections', 'initialBalanceCorrections', 'transfers', 'transferCorrections', 'loans', 'loanRepayments', 'investments', 'investmentRecoveries', 'monthlyBudgets', 'expenseCategories'].some((collection) => snapshot[collection].length > 0)

export async function createBackup() {
  const snapshot = await readBackupSnapshot()
  const backup = await buildBackup(snapshot)
  await validateBackup(backup)
  return { backup, snapshot, snapshotRevision: snapshot.dataRevision, exportedAt: backup.manifest.exportedAt, integritySha256: backup.manifest.integrity.sha256, fileName: fileName('respaldo') }
}

export async function readAndValidateBackup(text) {
  let parsed
  try { parsed = JSON.parse(text) } catch { throw new Error('No se pudo leer el archivo de respaldo.') }
  // Version migrations are intentionally explicit. Version 1 is the only supported contract today.
  return validateBackup(parsed)
}

export async function prepareRestore(text) {
  const incoming = await readAndValidateBackup(text)
  const current = await readBackupSnapshot()
  const preventive = financialDataExists(current) ? await buildBackup(current) : null
  return { incoming, current, preventive, requiresPreventiveBackup: Boolean(preventive), preventiveFileName: fileName('previo-a-restauracion') }
}

export async function recordBackupResult(result, outcome) {
  return recordBackupAttempt({ outcome, snapshotRevision: result.snapshotRevision, exportedAt: result.exportedAt, integritySha256: result.integritySha256 })
}

export async function exportBackup() {
  let result
  try {
    result = await createBackup()
    const saved = await saveBackupFile(result.backup, result.fileName)
    await recordBackupResult(result, saved.status)
    return saved
  } catch (error) {
    if (result) await recordBackupResult(result, 'failed')
    throw error
  }
}

export async function restorePrepared({ incoming, currentRevision, fault }) {
  await replaceBackupData(incoming.data, currentRevision, { exportedAt: incoming.manifest.exportedAt, integritySha256: incoming.manifest.integrity.sha256 }, fault)
}

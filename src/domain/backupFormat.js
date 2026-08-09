export const BACKUP_FORMAT = 'finanzapp.backup'
export const BACKUP_FORMAT_VERSION = 1
// This is the logical data contract, deliberately independent from IndexedDB's physical version.
export const BACKUP_SCHEMA_VERSION = 16
export const BACKUP_COLLECTIONS = ['financialSpaces', 'entityContexts', 'accounts', 'persons', 'personSettlements', 'internalCompensations', 'dailyClosings', 'movements', 'movementCorrections', 'initialBalanceCorrections', 'transfers', 'transferCorrections', 'loans', 'loanRepayments', 'investments', 'investmentRecoveries', 'moneyOwnershipEntries', 'monthlyBudgets', 'expenseCategories', 'appMetadata']
export const collectionsForSchema = (schemaVersion) => BACKUP_COLLECTIONS.filter((name) => (schemaVersion !== 4 || !['transfers', 'transferCorrections'].includes(name)) && (schemaVersion >= 6 || name !== 'loans') && (schemaVersion >= 7 || name !== 'loanRepayments') && (schemaVersion >= 8 || name !== 'persons') && (schemaVersion >= 9 || name !== 'personSettlements') && (schemaVersion >= 11 || name !== 'internalCompensations') && (schemaVersion >= 12 || name !== 'dailyClosings') && (schemaVersion >= 13 || !['investments', 'investmentRecoveries'].includes(name)) && (schemaVersion >= 14 || name !== 'moneyOwnershipEntries') && (schemaVersion >= 15 || !['entityContexts', 'monthlyBudgets'].includes(name)) && (schemaVersion >= 16 || name !== 'expenseCategories'))

const keyFor = (collection) => collection === 'appMetadata' ? 'key' : 'id'
const sorted = (value) => {
  if (Array.isArray(value)) return value.map(sorted)
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sorted(value[key])]))
}

export function canonicalizeIntegrityContent(content) {
  const data = Object.fromEntries(collectionsForSchema(content.schemaVersion).map((collection) => [collection, [...content.data[collection]].sort((a, b) => String(a[keyFor(collection)]).localeCompare(String(b[keyFor(collection)]))).map(sorted)]))
  return JSON.stringify(sorted({ format: content.format, formatVersion: content.formatVersion, schemaVersion: content.schemaVersion, exportedAt: content.exportedAt, counts: content.counts, data }))
}

export async function sha256Hex(text) {
  if (!globalThis.crypto?.subtle) throw new Error('SHA-256 no está disponible en este navegador.')
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new globalThis.TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export const countBackupData = (data, schemaVersion = BACKUP_SCHEMA_VERSION) => Object.fromEntries(collectionsForSchema(schemaVersion).map((collection) => [collection, data[collection].length]))

export async function buildBackup(snapshot, exportedAt = new Date().toISOString()) {
  const data = Object.fromEntries(BACKUP_COLLECTIONS.map((collection) => [collection, snapshot[collection]]))
  const content = { format: BACKUP_FORMAT, formatVersion: BACKUP_FORMAT_VERSION, schemaVersion: BACKUP_SCHEMA_VERSION, exportedAt, counts: countBackupData(data), data }
  return { manifest: { format: content.format, formatVersion: content.formatVersion, schemaVersion: content.schemaVersion, exportedAt: content.exportedAt, counts: content.counts, integrity: { algorithm: 'SHA-256', canonicalizationVersion: 1, sha256: await sha256Hex(canonicalizeIntegrityContent(content)) } }, data }
}

export function fileName(kind = 'respaldo', at = new Date()) {
  return `finanzapp-${kind}-${at.toISOString().replace(/[:.]/g, '-')}.finanzapp.json`
}

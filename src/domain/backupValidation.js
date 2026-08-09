import { BACKUP_FORMAT, BACKUP_FORMAT_VERSION, canonicalizeIntegrityContent, collectionsForSchema, countBackupData, sha256Hex } from './backupFormat.js'
import { projectInitialBalance } from './initialBalanceProjection.js'

const fail = (message) => { throw new Error(message) }
const iso = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value))
const id = (value) => typeof value === 'string' && value.length > 0
const cents = (value, positive = false) => Number.isSafeInteger(value) && (!positive || value > 0)
const unique = (entries, key) => new Set(entries.map((entry) => entry[key])).size === entries.length
const validExpensePeople = (movement, persons) => {
  const beneficiaries = movement.beneficiaryPersonIds ?? [], allocations = movement.responsibilityAllocations ?? []
  if (movement.type !== 'expense') return !movement.beneficiaryPersonIds && !movement.responsibilityAllocations
  return Array.isArray(beneficiaries) && new Set(beneficiaries).size === beneficiaries.length && beneficiaries.every((personId) => persons.some((person) => person.id === personId)) && Array.isArray(allocations) && new Set(allocations.map((entry) => entry?.personId)).size === allocations.length && allocations.every((entry) => entry && persons.some((person) => person.id === entry.personId) && cents(entry.amountCents, true)) && (!allocations.length || allocations.reduce((sum, entry) => sum + entry.amountCents, 0) === movement.amount)
}

function validateMetadata(entries) { if (!unique(entries, 'key') || !entries.every((entry) => id(entry.key)) || entries.length !== 1 || entries[0].key !== 'initial-finance-setup' || !iso(entries[0].completedAt)) fail('Los metadatos no corresponden al esquema restaurable.') }
function validateMovements(data) {
  const { accounts, movements, movementCorrections: corrections } = data, byId = new Map(movements.map((m) => [m.id, m])), technical = new Set()
  if (!movements.every((m) => id(m.id) && accounts.some((a) => a.id === m.accountId) && ['income', 'expense'].includes(m.type) && cents(m.amount, true) && typeof m.concept === 'string' && (m.type === 'expense' || m.category === null) && iso(m.createdAt))) fail('Los movimientos no son válidos.')
  if (!corrections.every((c) => id(c.id) && ['descriptive', 'financial', 'void'].includes(c.kind) && byId.has(c.rootMovementId) && byId.has(c.targetMovementId) && iso(c.createdAt))) fail('Las correcciones de movimientos no son válidas.')
  for (const c of corrections) { const target = byId.get(c.targetMovementId); if (c.kind === 'descriptive') { if (!c.descriptiveChanges) fail('Una corrección descriptiva está incompleta.') } else { if (!id(c.reason) || !byId.has(c.reversalMovementId) || technical.has(c.reversalMovementId)) fail('Una reversión no es válida.'); technical.add(c.reversalMovementId); const r = byId.get(c.reversalMovementId); if (r.accountId !== target.accountId || r.amount !== target.amount || r.type === target.type) fail('Una reversión no neutraliza el movimiento objetivo.'); if (c.kind === 'financial') { if (!byId.has(c.replacementMovementId) || technical.has(c.replacementMovementId)) fail('Un reemplazo no es válido.'); technical.add(c.replacementMovementId) } } }
  const roots = movements.filter((m) => !technical.has(m.id)); for (const root of roots) { let current = root.id, ended = false; for (const c of corrections.filter((c) => c.rootMovementId === root.id).sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id))) { if (ended || c.targetMovementId !== current) fail('La cadena de movimientos es inválida.'); if (c.kind === 'financial') current = c.replacementMovementId; if (c.kind === 'void') ended = true } }
}
function validateTransfers(data) {
  const { accounts, transfers, transferCorrections: corrections } = data, byId = new Map(transfers.map((t) => [t.id, t])), technical = new Set()
  if (!transfers.every((t) => id(t.id) && accounts.some((a) => a.id === t.sourceAccountId) && accounts.some((a) => a.id === t.destinationAccountId) && t.sourceAccountId !== t.destinationAccountId && cents(t.amount, true) && typeof t.concept === 'string' && iso(t.occurredAt) && iso(t.createdAt))) fail('Las transferencias no son válidas.')
  if (!corrections.every((c) => id(c.id) && ['descriptive', 'financial', 'void'].includes(c.kind) && byId.has(c.rootTransferId) && byId.has(c.targetTransferId) && iso(c.createdAt))) fail('Las correcciones de transferencias no son válidas.')
  for (const c of corrections) { const target = byId.get(c.targetTransferId); if (c.kind === 'descriptive') { if (!c.descriptiveChanges?.concept) fail('Una corrección descriptiva de transferencia está incompleta.') } else { if (!id(c.reason) || !byId.has(c.reversalTransferId) || technical.has(c.reversalTransferId)) fail('Una reversión de transferencia no es válida.'); technical.add(c.reversalTransferId); const r = byId.get(c.reversalTransferId); if (r.sourceAccountId !== target.destinationAccountId || r.destinationAccountId !== target.sourceAccountId || r.amount !== target.amount) fail('Una reversión de transferencia no neutraliza el objetivo.'); if (c.kind === 'financial') { if (!byId.has(c.replacementTransferId) || technical.has(c.replacementTransferId)) fail('Un reemplazo de transferencia no es válido.'); technical.add(c.replacementTransferId) } } }
  const roots = transfers.filter((t) => !technical.has(t.id)); for (const root of roots) { let current = root.id, ended = false; for (const c of corrections.filter((c) => c.rootTransferId === root.id).sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id))) { if (ended || c.targetTransferId !== current) fail('La cadena de transferencias es inválida.'); if (c.kind === 'financial') current = c.replacementTransferId; if (c.kind === 'void') ended = true } }
}

export async function validateBackup(file) {
  if (!file || typeof file !== 'object' || !file.manifest || !file.data) fail('El archivo no tiene el formato de FinanzApp.')
  const { manifest, data } = file, collections = collectionsForSchema(manifest.schemaVersion)
  if (manifest.format !== BACKUP_FORMAT || manifest.formatVersion !== BACKUP_FORMAT_VERSION || ![4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16].includes(manifest.schemaVersion)) fail('El formato de respaldo no es compatible.')
  if (!iso(manifest.exportedAt) || manifest.integrity?.algorithm !== 'SHA-256' || manifest.integrity?.canonicalizationVersion !== 1 || !/^[a-f0-9]{64}$/.test(manifest.integrity?.sha256 || '')) fail('El manifiesto está incompleto.')
  if (!collections.every((name) => Array.isArray(data[name]))) fail('Faltan colecciones obligatorias.')
  const counts = countBackupData(data, manifest.schemaVersion); if (!manifest.counts || !collections.every((name) => manifest.counts[name] === counts[name])) fail('Los conteos del respaldo no coinciden.')
  if (await sha256Hex(canonicalizeIntegrityContent({ format: manifest.format, formatVersion: manifest.formatVersion, schemaVersion: manifest.schemaVersion, exportedAt: manifest.exportedAt, counts: manifest.counts, data })) !== manifest.integrity.sha256) fail('La huella SHA-256 no coincide.')
  for (const name of collections) if (!unique(data[name], name === 'appMetadata' ? 'key' : 'id')) fail('Existen identificadores duplicados.')
  if (!data.financialSpaces.every((s) => id(s.id) && typeof s.name === 'string' && iso(s.createdAt) && iso(s.updatedAt) && (!s.archivedAt || iso(s.archivedAt))) || !data.accounts.every((a) => id(a.id) && data.financialSpaces.some((s) => s.id === a.spaceId) && typeof a.name === 'string' && cents(a.initialBalance) && (!a.kind || a.kind === 'standard' || (a.kind === 'credit-card' && cents(a.creditLimitCents, true) && Number.isInteger(a.closingDay) && a.closingDay >= 1 && a.closingDay <= 28 && Number.isInteger(a.dueDay) && a.dueDay >= 1 && a.dueDay <= 28 && typeof a.minimumPaymentPercent === 'number' && a.minimumPaymentPercent > 0 && a.minimumPaymentPercent <= 100)) && iso(a.createdAt) && iso(a.updatedAt))) fail('Las cuentas o espacios no son válidos.')
  validateMetadata(data.appMetadata); validateMovements(data); try { data.accounts.forEach((a) => projectInitialBalance(a, data.initialBalanceCorrections)) } catch { fail('La trazabilidad de saldos iniciales no es válida.') }
  if (!data.initialBalanceCorrections.every((c) => id(c.id) && data.accounts.some((a) => a.id === c.accountId) && cents(c.fromAmount) && cents(c.toAmount) && id(c.reason) && iso(c.createdAt))) fail('Las correcciones de saldo inicial no son válidas.')
  if (manifest.schemaVersion === 4) {
    const migratedData = { ...data, transfers: [], transferCorrections: [] }
    const migratedContent = { format: manifest.format, formatVersion: manifest.formatVersion, schemaVersion: 5, exportedAt: manifest.exportedAt, counts: countBackupData(migratedData, 5), data: migratedData }
    const migrated = {
      manifest: {
        format: migratedContent.format,
        formatVersion: migratedContent.formatVersion,
        schemaVersion: migratedContent.schemaVersion,
        exportedAt: migratedContent.exportedAt,
        counts: migratedContent.counts,
        integrity: { algorithm: 'SHA-256', canonicalizationVersion: 1, sha256: await sha256Hex(canonicalizeIntegrityContent(migratedContent)) },
      },
      data: migratedData,
    }
    return validateBackup(migrated)
  }
  if (manifest.schemaVersion === 5) {
    const migratedData = { ...data, loans: [] }
    const migratedContent = { format: manifest.format, formatVersion: manifest.formatVersion, schemaVersion: 6, exportedAt: manifest.exportedAt, counts: countBackupData(migratedData, 6), data: migratedData }
    return validateBackup({ manifest: { format: migratedContent.format, formatVersion: migratedContent.formatVersion, schemaVersion: migratedContent.schemaVersion, exportedAt: migratedContent.exportedAt, counts: migratedContent.counts, integrity: { algorithm: 'SHA-256', canonicalizationVersion: 1, sha256: await sha256Hex(canonicalizeIntegrityContent(migratedContent)) } }, data: migratedData })
  }
  if (manifest.schemaVersion === 6) {
    const migratedData = { ...data, loanRepayments: [] }
    const migratedContent = { format: manifest.format, formatVersion: manifest.formatVersion, schemaVersion: 7, exportedAt: manifest.exportedAt, counts: countBackupData(migratedData, 7), data: migratedData }
    return validateBackup({ manifest: { format: migratedContent.format, formatVersion: migratedContent.formatVersion, schemaVersion: migratedContent.schemaVersion, exportedAt: migratedContent.exportedAt, counts: migratedContent.counts, integrity: { algorithm: 'SHA-256', canonicalizationVersion: 1, sha256: await sha256Hex(canonicalizeIntegrityContent(migratedContent)) } }, data: migratedData })
  }
  if (!data.loans.every((loan) => id(loan.id) && data.financialSpaces.some((space) => space.id === loan.spaceId) && typeof loan.debtorName === 'string' && cents(loan.originalAmount, true) && cents(loan.pendingAmount) && loan.pendingAmount <= loan.originalAmount && ['new', 'old'].includes(loan.type) && iso(loan.loanedAt) && typeof loan.note === 'string' && iso(loan.createdAt) && (loan.type === 'new' ? data.accounts.some((account) => account.id === loan.originAccountId && account.spaceId === loan.spaceId) : !loan.originAccountId || data.accounts.some((account) => account.id === loan.originAccountId)))) fail('Los préstamos no son válidos.')
  if (!data.loanRepayments.every((repayment) => id(repayment.id) && data.loans.some((loan) => loan.id === repayment.loanId) && data.accounts.some((account) => account.id === repayment.receivingAccountId) && cents(repayment.amount, true) && iso(repayment.receivedAt) && typeof repayment.note === 'string' && iso(repayment.createdAt) && (!repayment.voidedAt || iso(repayment.voidedAt)))) fail('Las devoluciones no son válidas.')
  if (manifest.schemaVersion === 7) {
    const migratedData = { ...data, persons: [] }
    const migratedContent = { format: manifest.format, formatVersion: manifest.formatVersion, schemaVersion: 8, exportedAt: manifest.exportedAt, counts: countBackupData(migratedData, 8), data: migratedData }
    return validateBackup({ manifest: { format: migratedContent.format, formatVersion: migratedContent.formatVersion, schemaVersion: migratedContent.schemaVersion, exportedAt: migratedContent.exportedAt, counts: migratedContent.counts, integrity: { algorithm: 'SHA-256', canonicalizationVersion: 1, sha256: await sha256Hex(canonicalizeIntegrityContent(migratedContent)) } }, data: migratedData })
  }
  if (manifest.schemaVersion === 8) {
    const migratedData = { ...data, personSettlements: [] }
    const migratedContent = { format: manifest.format, formatVersion: manifest.formatVersion, schemaVersion: 9, exportedAt: manifest.exportedAt, counts: countBackupData(migratedData, 9), data: migratedData }
    return validateBackup({ manifest: { format: migratedContent.format, formatVersion: migratedContent.formatVersion, schemaVersion: migratedContent.schemaVersion, exportedAt: migratedContent.exportedAt, counts: migratedContent.counts, integrity: { algorithm: 'SHA-256', canonicalizationVersion: 1, sha256: await sha256Hex(canonicalizeIntegrityContent(migratedContent)) } }, data: migratedData })
  }
  if (!data.personSettlements.every((entry) => id(entry.id) && data.persons.some((person) => person.id === entry.fromPersonId) && data.persons.some((person) => person.id === entry.toPersonId) && entry.fromPersonId !== entry.toPersonId && cents(entry.amount, true) && data.accounts.some((account) => account.id === entry.destinationAccountId) && (!entry.sourceAccountId || data.accounts.some((account) => account.id === entry.sourceAccountId)) && (!entry.creditCardClosing || (id(entry.creditCardClosing.cardId) && /^\d{4}-\d{2}-\d{2}$/.test(entry.creditCardClosing.cycleId) && data.accounts.some((account) => account.id === entry.creditCardClosing.cardId && account.kind === 'credit-card'))) && iso(entry.date) && typeof entry.note === 'string' && iso(entry.createdAt))) fail('Las liquidaciones no son válidas.')
  if (manifest.schemaVersion === 9) {
    const migratedData = { ...data }
    const migratedContent = { format: manifest.format, formatVersion: manifest.formatVersion, schemaVersion: 10, exportedAt: manifest.exportedAt, counts: countBackupData(migratedData, 10), data: migratedData }
    return validateBackup({ manifest: { format: migratedContent.format, formatVersion: migratedContent.formatVersion, schemaVersion: migratedContent.schemaVersion, exportedAt: migratedContent.exportedAt, counts: migratedContent.counts, integrity: { algorithm: 'SHA-256', canonicalizationVersion: 1, sha256: await sha256Hex(canonicalizeIntegrityContent(migratedContent)) } }, data: migratedData })
  }
  if (manifest.schemaVersion >= 11 && !data.internalCompensations.every((entry) => id(entry.id) && data.accounts.some((account) => account.id === entry.sourceUsedAccountId) && (!entry.intendedAccountId || data.accounts.some((account) => account.id === entry.intendedAccountId)) && (!entry.relatedMovementId || data.movements.some((movement) => movement.id === entry.relatedMovementId)) && cents(entry.amount, true) && iso(entry.date) && typeof entry.note === 'string' && iso(entry.createdAt) && (!entry.replenishedAt || iso(entry.replenishedAt)) && (!entry.replenishmentSourceAccountId || data.accounts.some((account) => account.id === entry.replenishmentSourceAccountId)) && (!entry.cancelledAt || iso(entry.cancelledAt)))) fail('Las compensaciones no son válidas.')
  if (manifest.schemaVersion === 10) {
    const migratedData = { ...data, internalCompensations: [] }
    const migratedContent = { format: manifest.format, formatVersion: manifest.formatVersion, schemaVersion: 11, exportedAt: manifest.exportedAt, counts: countBackupData(migratedData, 11), data: migratedData }
    return validateBackup({ manifest: { format: migratedContent.format, formatVersion: migratedContent.formatVersion, schemaVersion: migratedContent.schemaVersion, exportedAt: migratedContent.exportedAt, counts: migratedContent.counts, integrity: { algorithm: 'SHA-256', canonicalizationVersion: 1, sha256: await sha256Hex(canonicalizeIntegrityContent(migratedContent)) } }, data: migratedData })
  }
  validateTransfers(data)
  if (manifest.schemaVersion === 11) {
    const migratedData = { ...data, dailyClosings: [] }
    const migratedContent = { format: manifest.format, formatVersion: manifest.formatVersion, schemaVersion: 12, exportedAt: manifest.exportedAt, counts: countBackupData(migratedData, 12), data: migratedData }
    return validateBackup({ manifest: { format: migratedContent.format, formatVersion: migratedContent.formatVersion, schemaVersion: migratedContent.schemaVersion, exportedAt: migratedContent.exportedAt, counts: migratedContent.counts, integrity: { algorithm: 'SHA-256', canonicalizationVersion: 1, sha256: await sha256Hex(canonicalizeIntegrityContent(migratedContent)) } }, data: migratedData })
  }
  if (manifest.schemaVersion === 12) {
    const migratedData = { ...data, investments: [], investmentRecoveries: [] }
    const migratedContent = { format: manifest.format, formatVersion: manifest.formatVersion, schemaVersion: 13, exportedAt: manifest.exportedAt, counts: countBackupData(migratedData, 13), data: migratedData }
    return validateBackup({ manifest: { format: migratedContent.format, formatVersion: migratedContent.formatVersion, schemaVersion: migratedContent.schemaVersion, exportedAt: migratedContent.exportedAt, counts: migratedContent.counts, integrity: { algorithm: 'SHA-256', canonicalizationVersion: 1, sha256: await sha256Hex(canonicalizeIntegrityContent(migratedContent)) } }, data: migratedData })
  }
  if (manifest.schemaVersion === 13) {
    const migratedData = { ...data, moneyOwnershipEntries: [] }
    const migratedContent = { format: manifest.format, formatVersion: manifest.formatVersion, schemaVersion: 14, exportedAt: manifest.exportedAt, counts: countBackupData(migratedData, 14), data: migratedData }
    return validateBackup({ manifest: { format: migratedContent.format, formatVersion: migratedContent.formatVersion, schemaVersion: migratedContent.schemaVersion, exportedAt: migratedContent.exportedAt, counts: migratedContent.counts, integrity: { algorithm: 'SHA-256', canonicalizationVersion: 1, sha256: await sha256Hex(canonicalizeIntegrityContent(migratedContent)) } }, data: migratedData })
  }
  if (!data.investments.every((entry) => id(entry.id) && data.financialSpaces.some((space) => space.id === entry.spaceId) && typeof entry.name === 'string' && ['new', 'old'].includes(entry.type) && Array.isArray(entry.participants) && entry.participants.length && entry.participants.every((p) => data.persons.some((person) => person.id === p.personId) && cents(p.contributedAmount, true) && Number.isSafeInteger(p.profitSharePercentage) && p.profitSharePercentage >= 0) && entry.participants.reduce((sum, p) => sum + p.profitSharePercentage, 0) === 10000 && iso(entry.date) && iso(entry.createdAt))) fail('Las inversiones no son válidas.')
  if (!data.investmentRecoveries.every((entry) => id(entry.id) && data.investments.some((investment) => investment.id === entry.investmentId) && data.accounts.some((account) => account.id === entry.destinationAccountId) && cents(entry.amount, true) && cents(entry.capitalAmount) && cents(entry.profitAmount) && entry.capitalAmount + entry.profitAmount === entry.amount && Array.isArray(entry.capitalAllocations) && Array.isArray(entry.profitAllocations) && iso(entry.date) && iso(entry.createdAt))) fail('Las recuperaciones de inversión no son válidas.')
  if (!data.moneyOwnershipEntries.every((entry) => id(entry.id) && data.accounts.some((account) => account.id === entry.accountId) && data.persons.some((person) => person.id === entry.personId) && cents(entry.amount) && typeof entry.sourceType === 'string' && iso(entry.date) && iso(entry.createdAt))) fail('Las atribuciones de propiedad no son válidas.')
  if (manifest.schemaVersion === 14) {
    const migratedData = { ...data, entityContexts: [], monthlyBudgets: [] }
    const migratedContent = { format: manifest.format, formatVersion: manifest.formatVersion, schemaVersion: 15, exportedAt: manifest.exportedAt, counts: countBackupData(migratedData, 15), data: migratedData }
    return validateBackup({ manifest: { format: migratedContent.format, formatVersion: migratedContent.formatVersion, schemaVersion: migratedContent.schemaVersion, exportedAt: migratedContent.exportedAt, counts: migratedContent.counts, integrity: { algorithm: 'SHA-256', canonicalizationVersion: 1, sha256: await sha256Hex(canonicalizeIntegrityContent(migratedContent)) } }, data: migratedData })
  }
  if (!data.entityContexts.every((entry) => id(entry.id) && typeof entry.name === 'string' && ['person', 'business'].includes(entry.type) && iso(entry.createdAt) && iso(entry.updatedAt) && (!entry.archivedAt || iso(entry.archivedAt)))) fail('Los contextos no son válidos.')
  if (!data.monthlyBudgets.every((entry) => id(entry.id) && data.entityContexts.some((context) => context.id === entry.contextId) && /^\d{4}-\d{2}$/.test(entry.month) && Array.isArray(entry.entries) && new Set(entry.entries.map((item) => item?.category)).size === entry.entries.length && entry.entries.every((item) => item && typeof item.category === 'string' && item.category && cents(item.amountCents)) && iso(entry.createdAt) && iso(entry.updatedAt))) fail('Los presupuestos mensuales no son válidos.')
  if (manifest.schemaVersion === 15) {
    const migratedData = { ...data, expenseCategories: [] }
    const migratedContent = { format: manifest.format, formatVersion: manifest.formatVersion, schemaVersion: 16, exportedAt: manifest.exportedAt, counts: countBackupData(migratedData, 16), data: migratedData }
    return validateBackup({ manifest: { format: migratedContent.format, formatVersion: migratedContent.formatVersion, schemaVersion: migratedContent.schemaVersion, exportedAt: migratedContent.exportedAt, counts: migratedContent.counts, integrity: { algorithm: 'SHA-256', canonicalizationVersion: 1, sha256: await sha256Hex(canonicalizeIntegrityContent(migratedContent)) } }, data: migratedData })
  }
  if (!data.expenseCategories.every((entry) => id(entry.id) && typeof entry.name === 'string' && entry.name.trim() && iso(entry.createdAt))) fail('Las categorías de gasto no son válidas.')
  return file
}

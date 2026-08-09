import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { canonicalizeIntegrityContent, collectionsForSchema, countBackupData, sha256Hex } from '../src/domain/backupFormat.js'
import { validateBackup } from '../src/domain/backupValidation.js'
import { projectTransfers } from '../src/domain/transferProjection.js'
import { createBackup, prepareRestore, readAndValidateBackup, restorePrepared } from '../src/services/backupRestoreService.js'
import { correctTransfer, createAccount, getHomeFinanceData, initializeFinanceData, registerTransfer } from '../src/services/financeService.js'

const clear = () => new Promise((resolve, reject) => { const request = indexedDB.deleteDatabase('finanzapp'); request.onsuccess = resolve; request.onerror = () => reject(request.error); request.onblocked = () => reject(new Error('La base de datos sigue abierta.')) })
afterEach(clear)
const stable = (value) => JSON.parse(JSON.stringify(value))

async function validV4Backup() {
  await initializeFinanceData()
  const current = (await createBackup()).backup
  const data = Object.fromEntries(collectionsForSchema(4).map((name) => [name, stable(current.data[name])]))
  const exportedAt = '2026-08-01T08:00:00.000Z'
  const content = { format: 'finanzapp.backup', formatVersion: 1, schemaVersion: 4, exportedAt, counts: countBackupData(data, 4), data }
  return { manifest: { format: content.format, formatVersion: content.formatVersion, schemaVersion: 4, exportedAt, counts: content.counts, integrity: { algorithm: 'SHA-256', canonicalizationVersion: 1, sha256: await sha256Hex(canonicalizeIntegrityContent(content)) } }, data }
}

test('valida v4, migra a v5, revalida y conserva los datos originales', async () => {
  const v4 = await validV4Backup(), migrated = await readAndValidateBackup(JSON.stringify(v4))
  assert.equal(migrated.manifest.schemaVersion, 5)
  assert.deepEqual(migrated.data.transfers, [])
  assert.deepEqual(migrated.data.transferCorrections, [])
  await validateBackup(migrated)
  for (const name of collectionsForSchema(4)) assert.deepEqual(stable(migrated.data[name]), stable(v4.data[name]))
})

test('rechaza un respaldo v4 con huella incorrecta', async () => {
  const v4 = await validV4Backup(); v4.manifest.integrity.sha256 = '0'.repeat(64)
  await assert.rejects(() => readAndValidateBackup(JSON.stringify(v4)), /SHA-256/)
})

test('round-trip conserva transferencia corregida, occurredAt y cadena de trazabilidad', async () => {
  await initializeFinanceData()
  let data = await getHomeFinanceData(); const source = data.accounts[0], space = data.spaces[0]
  await createAccount({ spaceId: space.id, name: 'Destino respaldo', initialBalanceCents: 0 })
  data = await getHomeFinanceData(); const destination = data.accounts.find((a) => a.name === 'Destino respaldo')
  await registerTransfer({ sourceAccountId: source.id, destinationAccountId: destination.id, amountCents: 5000, occurredAt: '2026-07-30T10:00:00.000Z', concept: 'Respaldo' })
  data = await getHomeFinanceData(); let projected = projectTransfers({ transfers: data.transfers, corrections: data.transferCorrections })[0]
  await correctTransfer({ rootTransferId: projected.rootTransferId, expectedLastCorrectionId: projected.lastCorrectionId, proposal: { sourceAccountId: source.id, destinationAccountId: destination.id, amountCents: 4500, occurredAt: '2026-07-29T11:00:00.000Z', concept: 'Respaldo corregido' }, reason: 'Prueba de ida y vuelta' })
  data = await getHomeFinanceData(); projected = projectTransfers({ transfers: data.transfers, corrections: data.transferCorrections })[0]
  const expected = stable(projected), backup = (await createBackup()).backup
  await registerTransfer({ sourceAccountId: destination.id, destinationAccountId: source.id, amountCents: 100, occurredAt: '2026-07-31T10:00:00.000Z', concept: 'Cambio posterior' })
  const prepared = await prepareRestore(JSON.stringify(backup)); await restorePrepared({ incoming: prepared.incoming, currentRevision: prepared.current.revision })
  const restored = await getHomeFinanceData(), restoredProjection = projectTransfers({ transfers: restored.transfers, corrections: restored.transferCorrections })[0]
  assert.deepEqual(stable(restoredProjection), expected)
  assert.equal(restored.transfers.length, 3)
  assert.equal(restored.transferCorrections.length, 1)
})

import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { accountBalanceCents, consolidatedBalanceCents, spaceSummaries } from '../src/domain/balanceCalculations.js'
import { buildInitialBalanceTrace } from '../src/domain/initialBalanceProjection.js'
import { buildMovementTrace, projectEconomicMovements } from '../src/domain/movementProjection.js'
import { createBackup, prepareRestore, restorePrepared } from '../src/services/backupRestoreService.js'
import { correctInitialBalance, correctMovement, createAccount, createFinancialSpace, getHomeFinanceData, initializeFinanceData, registerMovement, voidMovement } from '../src/services/financeService.js'

const clear = () => new Promise((resolve, reject) => { const r = indexedDB.deleteDatabase('finanzapp'); r.onsuccess = resolve; r.onerror = () => reject(r.error); r.onblocked = () => reject(new Error('La base de datos sigue abierta.')) })
afterEach(clear)
const stable = (value) => JSON.parse(JSON.stringify(value))

async function seedRichData() {
  await initializeFinanceData()
  await createFinancialSpace({ name: 'Hogar' }); await createFinancialSpace({ name: 'Trabajo' })
  let data = await getHomeFinanceData()
  const hogar = data.spaces.find((s) => s.name === 'Hogar'); const trabajo = data.spaces.find((s) => s.name === 'Trabajo')
  await createAccount({ spaceId: hogar.id, name: 'Efectivo', initialBalanceCents: 10000 })
  await createAccount({ spaceId: hogar.id, name: 'Banco', initialBalanceCents: -2500 })
  await createAccount({ spaceId: trabajo.id, name: 'Caja trabajo', initialBalanceCents: 5000 })
  data = await getHomeFinanceData(); const cash = data.accounts.find((a) => a.name === 'Efectivo'); const bank = data.accounts.find((a) => a.name === 'Banco')
  await correctInitialBalance({ accountId: cash.id, expectedCurrentBalanceCents: 10000, newInitialBalanceCents: 12000, reason: 'Saldo inicial incompleto' })
  data = await getHomeFinanceData()
  await correctInitialBalance({ accountId: cash.id, expectedLastCorrectionId: data.initialBalanceCorrections.find((c) => c.accountId === cash.id).id, expectedCurrentBalanceCents: 12000, newInitialBalanceCents: 11500, reason: 'Conciliación inicial' })
  await registerMovement({ accountId: cash.id, type: 'expense', amountCents: 2500, concept: 'Mercado', category: 'Alimentación' })
  await registerMovement({ accountId: bank.id, type: 'income', amountCents: 7000, concept: 'Sueldo', category: null })
  data = await getHomeFinanceData(); let root = projectEconomicMovements(data).find((m) => m.concept === 'Mercado')
  await correctMovement({ rootMovementId: root.rootMovementId, expectedLastCorrectedAt: root.lastCorrectedAt, proposal: { type: 'expense', amountCents: 2500, accountId: cash.id, concept: 'Mercado semanal', category: 'Alimentación' }, reason: 'Detalle' })
  data = await getHomeFinanceData(); root = projectEconomicMovements(data).find((m) => m.rootMovementId === root.rootMovementId)
  await correctMovement({ rootMovementId: root.rootMovementId, expectedLastCorrectedAt: root.lastCorrectedAt, proposal: { type: 'expense', amountCents: 3000, accountId: cash.id, concept: root.concept, category: root.category }, reason: 'Monto correcto' })
  data = await getHomeFinanceData(); const income = projectEconomicMovements(data).find((m) => m.concept === 'Sueldo')
  await voidMovement({ rootMovementId: income.rootMovementId, expectedLastCorrectedAt: income.lastCorrectedAt, reason: 'Ingreso duplicado' })
  return getHomeFinanceData()
}

function semantic(data) {
  return {
    money: consolidatedBalanceCents(data.spaces, data.accounts, data.movements, data.initialBalanceCorrections),
    spaces: spaceSummaries(data.spaces, data.accounts, data.movements, data.initialBalanceCorrections).map((s) => [s.id, s.balanceCents]).sort(),
    accounts: data.accounts.map((a) => [a.id, accountBalanceCents(a, data.movements, data.initialBalanceCorrections), buildInitialBalanceTrace(a, data.initialBalanceCorrections)]).sort((a, b) => a[0].localeCompare(b[0])),
    history: projectEconomicMovements(data).map((m) => ({ root: m.rootMovementId, current: m.currentMovementId, amount: m.amount, type: m.type, concept: m.concept, category: m.category, economicOccurredAt: m.economicOccurredAt, corrected: m.isCorrected, voided: m.isVoided })).sort((a, b) => a.economicOccurredAt.localeCompare(b.economicOccurredAt)),
    traces: projectEconomicMovements(data).map((m) => buildMovementTrace({ rootMovementId: m.rootMovementId, movements: data.movements, corrections: data.corrections })).sort((a, b) => a.root.id.localeCompare(b.root.id)),
  }
}

test('ida y vuelta conserva colecciones y proyecciones financieras completas', async () => {
  const origin = await seedRichData(); const { backup } = await createBackup(); const before = semantic(origin)
  await clear(); await initializeFinanceData(); await registerMovement({ accountId: (await getHomeFinanceData()).accounts[0].id, type: 'income', amountCents: 1, concept: 'Destino', category: null })
  const prepared = await prepareRestore(JSON.stringify(backup)); assert.ok(prepared.preventive)
  await restorePrepared({ incoming: prepared.incoming, currentRevision: prepared.current.revision, ownerId: 'test-roundtrip' })
  const restored = await getHomeFinanceData()
  assert.deepEqual(stable(restored.spaces), stable(origin.spaces)); assert.deepEqual(stable(restored.accounts), stable(origin.accounts)); assert.deepEqual(stable(restored.movements), stable(origin.movements)); assert.deepEqual(stable(restored.corrections), stable(origin.corrections)); assert.deepEqual(stable(restored.initialBalanceCorrections), stable(origin.initialBalanceCorrections));
  assert.deepEqual(stable(semantic(restored)), stable(before))
})

test('aborta y conserva exactamente la base anterior tras clear o escritura parcial', async () => {
  const origin = await seedRichData(); const { backup } = await createBackup(); const prepared = await prepareRestore(JSON.stringify(backup))
  for (const fault of ['after-clear', 'after-write']) {
    await assert.rejects(() => restorePrepared({ incoming: prepared.incoming, currentRevision: prepared.current.revision, ownerId: `test-${fault}`, fault }))
    assert.deepEqual(stable(await getHomeFinanceData()), stable(origin))
  }
})

test('una escritura de otra pestaña invalida la revisión y bloquea la restauración antes de clear', async () => {
  const data = await seedRichData(); const snapshot = await prepareRestore(JSON.stringify((await createBackup()).backup))
  await registerMovement({ accountId: data.accounts[0].id, type: 'income', amountCents: 1, concept: 'Concurrente', category: null })
  await assert.rejects(() => restorePrepared({ incoming: snapshot.incoming, currentRevision: snapshot.current.revision }), /datos locales cambiaron/)
})

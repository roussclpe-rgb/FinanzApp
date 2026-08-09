import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { createBackup, prepareRestore, restorePrepared } from '../src/services/backupRestoreService.js'
import { archivePerson, createPerson, getHomeFinanceData, initializeFinanceData, registerMovement, renamePerson } from '../src/services/financeService.js'

const clear = () => new Promise((resolve, reject) => { const request = indexedDB.deleteDatabase('finanzapp'); request.onsuccess = resolve; request.onerror = () => reject(request.error) })
afterEach(clear)

test('personas y asignaciones de gasto se persisten y se restauran', async () => {
  await initializeFinanceData()
  await createPerson({ name: 'Ana' }); await createPerson({ name: 'Luis' })
  let data = await getHomeFinanceData(); const ana = data.persons.find((person) => person.name === 'Ana'), luis = data.persons.find((person) => person.name === 'Luis')
  await renamePerson({ personId: luis.id, name: 'Luis M.' })
  await registerMovement({ accountId: data.accounts[0].id, type: 'expense', amountCents: 30000, concept: 'Compra', category: 'Otros', beneficiaryPersonIds: [ana.id], responsibilityAllocations: [{ personId: ana.id, amountCents: 12000 }, { personId: luis.id, amountCents: 18000 }] })
  await assert.rejects(() => registerMovement({ accountId: data.accounts[0].id, type: 'expense', amountCents: 100, concept: '', category: null, responsibilityAllocations: [{ personId: ana.id, amountCents: 99 }] }), /suma de responsabilidades/)
  await archivePerson({ personId: ana.id })
  data = await getHomeFinanceData(); assert.equal(data.persons.find((person) => person.id === ana.id).archivedAt !== undefined, true); assert.equal(data.persons.filter((person) => !person.archivedAt).length, 1)
  const { backup } = await createBackup(); const expected = JSON.parse(JSON.stringify({ persons: data.persons, movement: data.movements[0] }))
  await clear(); await initializeFinanceData(); const prepared = await prepareRestore(JSON.stringify(backup)); await restorePrepared({ incoming: prepared.incoming, currentRevision: prepared.current.revision })
  data = await getHomeFinanceData(); assert.deepEqual(JSON.parse(JSON.stringify({ persons: data.persons, movement: data.movements[0] })), expected)
})

test('gastos anteriores sin asignaciones siguen funcionando', async () => {
  await initializeFinanceData(); const data = await getHomeFinanceData()
  await registerMovement({ accountId: data.accounts[0].id, type: 'expense', amountCents: 100, concept: 'Antiguo', category: 'Otros' })
  assert.equal((await getHomeFinanceData()).movements[0].beneficiaryPersonIds, undefined)
})

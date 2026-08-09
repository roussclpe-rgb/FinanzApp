import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { AccountRepository } from '../src/data/accountRepository.js'
import { accountBalanceCents } from '../src/domain/balanceCalculations.js'
import { loanState } from '../src/domain/loanProjection.js'
import { archiveFinancialSpace, createAccount, createFinancialSpace, getHomeFinanceData, initializeFinanceData, registerLoan } from '../src/services/financeService.js'

const clear = () => new Promise((resolve, reject) => { const request = indexedDB.deleteDatabase('finanzapp'); request.onsuccess = resolve; request.onerror = () => reject(request.error); request.onblocked = () => reject(new Error('La base de datos sigue abierta.')) })
afterEach(clear)
const date = '2026-08-01T12:00:00.000Z'

test('crea un préstamo nuevo, descuenta la cuenta correcta y persiste por cobrar', async () => {
  await initializeFinanceData()
  const data = await getHomeFinanceData(), space = data.spaces[0], account = data.accounts[0]
  await registerLoan({ spaceId: space.id, debtorName: 'Ana', originalAmountCents: 40000, pendingAmountCents: 40000, loanedAt: date, type: 'new', originAccountId: account.id })
  const reloaded = await getHomeFinanceData(), loan = reloaded.loans[0], updated = reloaded.accounts.find((entry) => entry.id === account.id)
  assert.equal(loan.originalAmount, 40000)
  assert.equal(loan.pendingAmount, 40000)
  assert.equal(loanState(loan), 'pending')
  assert.equal(accountBalanceCents(updated, reloaded.movements, reloaded.initialBalanceCorrections, reloaded.transfers, reloaded.loans), -40000)
  await initializeFinanceData()
  assert.deepEqual((await getHomeFinanceData()).loans, [loan])
})

test('crea préstamo antiguo sin alterar cuentas y deriva estado parcial', async () => {
  await initializeFinanceData()
  const before = await getHomeFinanceData(), space = before.spaces[0], account = before.accounts[0]
  await registerLoan({ spaceId: space.id, debtorName: 'Luis', originalAmountCents: 100000, pendingAmountCents: 60000, loanedAt: date, type: 'old', note: 'Registrado después' })
  const after = await getHomeFinanceData(), loan = after.loans[0]
  assert.equal(accountBalanceCents(after.accounts.find((entry) => entry.id === account.id), after.movements, after.initialBalanceCorrections, after.transfers, after.loans), 0)
  assert.equal(loan.pendingAmount, 60000)
  assert.equal(loanState(loan), 'partial')
  assert.equal(loanState({ ...loan, pendingAmount: 0 }), 'paid')
})

test('rechaza préstamo nuevo en espacio archivado o con cuenta de otro espacio', async () => {
  await initializeFinanceData()
  let data = await getHomeFinanceData(), space = data.spaces[0], account = data.accounts[0]
  await archiveFinancialSpace({ spaceId: space.id })
  await assert.rejects(() => registerLoan({ spaceId: space.id, debtorName: 'Ana', originalAmountCents: 100, pendingAmountCents: 100, loanedAt: date, type: 'new', originAccountId: account.id }), /archivado/)
  await createFinancialSpace({ name: 'Otro espacio' })
  data = await getHomeFinanceData()
  const other = data.spaces.find((entry) => entry.name === 'Otro espacio')
  await createAccount({ spaceId: other.id, name: 'Otra cuenta', initialBalanceCents: 0 })
  const otherAccount = (await AccountRepository.list()).find((entry) => entry.name === 'Otra cuenta')
  await assert.rejects(() => registerLoan({ spaceId: other.id, debtorName: 'Ana', originalAmountCents: 100, pendingAmountCents: 100, loanedAt: date, type: 'new', originAccountId: account.id }), /cuenta de origen/)
  assert.ok(otherAccount)
})

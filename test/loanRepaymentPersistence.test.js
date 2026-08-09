import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { AccountRepository } from '../src/data/accountRepository.js'
import { accountBalanceCents } from '../src/domain/balanceCalculations.js'
import { projectLoan } from '../src/domain/loanRepaymentProjection.js'
import { archiveFinancialSpace, createAccount, createFinancialSpace, deleteLoan, getHomeFinanceData, initializeFinanceData, moveLoan, registerLoan, registerLoanRepayment, voidLoanRepayment } from '../src/services/financeService.js'

const clear = () => new Promise((resolve, reject) => { const request = indexedDB.deleteDatabase('finanzapp'); request.onsuccess = resolve; request.onerror = () => reject(request.error); request.onblocked = () => reject(new Error('La base de datos sigue abierta.')) })
afterEach(clear)
const date = '2026-08-02T12:00:00.000Z'

async function setup() { await initializeFinanceData(); const data = await getHomeFinanceData(), space = data.spaces[0], account = data.accounts[0]; await createAccount({ spaceId: space.id, name: 'Segunda cuenta', initialBalanceCents: 0 }); const second = (await AccountRepository.list()).find((a) => a.name === 'Segunda cuenta'); await registerLoan({ spaceId: space.id, debtorName: 'Ana', originalAmountCents: 10000, pendingAmountCents: 10000, loanedAt: date, type: 'new', originAccountId: account.id }); return { space, account, second, loan: (await getHomeFinanceData()).loans[0] } }
const balance = (data, account) => accountBalanceCents(data.accounts.find((a) => a.id === account.id), data.movements, data.initialBalanceCorrections, data.transfers, data.loans, data.loanRepayments)

test('registra devoluciones parciales en cuentas distintas y deriva pago total', async () => {
  const { account, second, loan } = await setup()
  await registerLoanRepayment({ loanId: loan.id, amountCents: 4000, receivingAccountId: account.id, receivedAt: date })
  await registerLoanRepayment({ loanId: loan.id, amountCents: 6000, receivingAccountId: second.id, receivedAt: date })
  const data = await getHomeFinanceData(), projected = projectLoan(data.loans[0], data.loanRepayments)
  assert.equal(balance(data, account), -6000)
  assert.equal(balance(data, second), 6000)
  assert.equal(projected.pendingAmount, 0)
  assert.equal(projected.state, 'paid')
  await assert.rejects(() => registerLoanRepayment({ loanId: loan.id, amountCents: 1, receivingAccountId: account.id, receivedAt: date }), /superar el saldo|admite/)
})

test('anular devolución conserva el registro y revierte saldo y pendiente tras recarga', async () => {
  const { account, loan } = await setup()
  await registerLoanRepayment({ loanId: loan.id, amountCents: 4000, receivingAccountId: account.id, receivedAt: date })
  let data = await getHomeFinanceData(), repayment = data.loanRepayments[0]
  await voidLoanRepayment({ repaymentId: repayment.id })
  await initializeFinanceData(); data = await getHomeFinanceData(); repayment = data.loanRepayments[0]
  assert.ok(repayment.voidedAt)
  assert.equal(balance(data, account), -10000)
  assert.equal(projectLoan(data.loans[0], data.loanRepayments).pendingAmount, 10000)
  await assert.rejects(() => voidLoanRepayment({ repaymentId: repayment.id }), /ya fue anulada/)
})

test('elimina préstamo antiguo sin historial y conserva datos al mover préstamo activo', async () => {
  await initializeFinanceData(); let data = await getHomeFinanceData(), source = data.spaces[0], account = data.accounts[0]
  await registerLoan({ spaceId: source.id, debtorName: 'Antiguo', originalAmountCents: 10000, pendingAmountCents: 6000, loanedAt: date, type: 'old' })
  const old = (await getHomeFinanceData()).loans[0]
  await deleteLoan({ loanId: old.id }); assert.equal((await getHomeFinanceData()).loans.length, 0)
  await registerLoan({ spaceId: source.id, debtorName: 'Mover', originalAmountCents: 10000, pendingAmountCents: 10000, loanedAt: date, type: 'new', originAccountId: account.id })
  const loan = (await getHomeFinanceData()).loans[0]
  await registerLoanRepayment({ loanId: loan.id, amountCents: 3000, receivingAccountId: account.id, receivedAt: date })
  await createFinancialSpace({ name: 'Destino' }); data = await getHomeFinanceData(); const destination = data.spaces.find((s) => s.name === 'Destino'), beforeRepayments = data.loanRepayments
  await moveLoan({ loanId: loan.id, spaceId: destination.id }); data = await getHomeFinanceData(); const moved = data.loans[0]
  assert.equal(moved.id, loan.id); assert.equal(moved.spaceId, destination.id); assert.deepEqual(data.loanRepayments, beforeRepayments); assert.equal(projectLoan(moved, data.loanRepayments).pendingAmount, 7000)
  await archiveFinancialSpace({ spaceId: source.id })
  await assert.rejects(() => registerLoanRepayment({ loanId: loan.id, amountCents: 100, receivingAccountId: account.id, receivedAt: date }), /cuenta receptora/)
  await archiveFinancialSpace({ spaceId: destination.id })
  await assert.rejects(() => moveLoan({ loanId: loan.id, spaceId: destination.id }), /activo|pertenece/)
})

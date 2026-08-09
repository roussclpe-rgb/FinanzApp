import assert from 'node:assert/strict'
import test from 'node:test'
import { buildInitialBalanceTrace, effectiveInitialBalanceCents, InitialBalanceIntegrityError, projectInitialBalance } from '../src/domain/initialBalanceProjection.js'

const account = { id: 'account-1', initialBalance: 10000, createdAt: '2026-08-01T10:00:00.000Z' }
const first = { id: 'correction-1', accountId: account.id, fromAmount: 10000, toAmount: 12500, reason: 'Saldo incompleto', createdAt: '2026-08-01T11:00:00.000Z' }
const second = { id: 'correction-2', accountId: account.id, previousCorrectionId: first.id, fromAmount: 12500, toAmount: -500, reason: 'Era saldo deudor', createdAt: '2026-08-01T12:00:00.000Z' }

test('usa el saldo original cuando no existen correcciones', () => {
  const projection = projectInitialBalance(account, [])
  assert.equal(projection.effectiveInitialBalanceCents, 10000)
  assert.equal(projection.lastCorrectionId, null)
  assert.deepEqual(projection.orderedCorrections, [])
})

test('deriva el saldo efectivo y la trazabilidad desde la cadena append-only', () => {
  const projection = projectInitialBalance(account, [second, first])
  assert.equal(projection.effectiveInitialBalanceCents, -500)
  assert.equal(projection.lastCorrectionId, second.id)
  assert.deepEqual(projection.orderedCorrections.map(({ id }) => id), [first.id, second.id])
  const trace = buildInitialBalanceTrace(account, [second, first])
  assert.equal(trace.original.amount, 10000)
  assert.equal(trace.effectiveInitialBalanceCents, -500)
  assert.equal(effectiveInitialBalanceCents(account, [first, second]), -500)
})

test('acepta saldo original y correcciones con cero o valores negativos', () => {
  const negativeAccount = { ...account, initialBalance: -1000 }
  const correction = { ...first, fromAmount: -1000, toAmount: 0 }
  assert.equal(effectiveInitialBalanceCents(negativeAccount, [correction]), 0)
})

test('rechaza cadenas bifurcadas, huérfanas o con importe anterior inconsistente', () => {
  const branch = { ...first, id: 'branch' }
  assert.throws(() => projectInitialBalance(account, [first, branch]), InitialBalanceIntegrityError)
  assert.throws(() => projectInitialBalance(account, [{ ...second, previousCorrectionId: 'missing' }]), InitialBalanceIntegrityError)
  assert.throws(() => projectInitialBalance(account, [{ ...first, fromAmount: 9999 }]), InitialBalanceIntegrityError)
})

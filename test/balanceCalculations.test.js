import test from 'node:test'
import assert from 'node:assert/strict'
import { accountBalanceCents, consolidatedBalanceCents, financialSpaceBalanceCents } from '../src/domain/balanceCalculations.js'

const personal = { id: 'space-1', name: 'Personal' }
const savings = { id: 'space-2', name: 'Ahorro' }
const cash = { id: 'account-1', spaceId: 'space-1', initialBalance: 10000 }
const bank = { id: 'account-2', spaceId: 'space-2', initialBalance: 5000 }
const movements = [
  { accountId: 'account-1', type: 'income', amount: 2500 },
  { accountId: 'account-1', type: 'expense', amount: 1200 },
  { accountId: 'account-2', type: 'expense', amount: 500 },
]

test('calcula el saldo de una cuenta desde saldo inicial y movimientos', () => {
  assert.equal(accountBalanceCents(cash, movements), 11300)
})

test('calcula el subtotal de un espacio con sus cuentas', () => {
  assert.equal(financialSpaceBalanceCents(personal, [cash, bank], movements), 11300)
})

test('calcula el saldo consolidado a partir de todos los espacios', () => {
  assert.equal(consolidatedBalanceCents([personal, savings], [cash, bank], movements), 15800)
})

test('propaga el saldo inicial corregido a cuenta, espacio y consolidado', () => {
  const initialBalanceCorrections = [{ id: 'initial-1', accountId: cash.id, fromAmount: 10000, toAmount: 20000, reason: 'Saldo original incorrecto', createdAt: '2026-08-01T10:00:00.000Z' }]
  assert.equal(accountBalanceCents(cash, movements, initialBalanceCorrections), 21300)
  assert.equal(financialSpaceBalanceCents(personal, [cash, bank], movements, initialBalanceCorrections), 21300)
  assert.equal(consolidatedBalanceCents([personal, savings], [cash, bank], movements, initialBalanceCorrections), 25800)
})

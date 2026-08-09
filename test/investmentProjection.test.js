import test from 'node:test'
import assert from 'node:assert/strict'
import { projectInvestment, recoveryAllocations } from '../src/domain/investmentProjection.js'

const investment = { id: 'i', type: 'new', participants: [{ personId: 'a', contributedAmount: 60000, profitSharePercentage: 5000 }, { personId: 'b', contributedAmount: 40000, profitSharePercentage: 5000 }] }

test('separa capital, ganancia y participaciones sin convertir el capital en ingreso', () => {
  const first = { id: 'r1', amount: 50000, capitalAmount: 50000, profitAmount: 0, capitalAllocations: [{ personId: 'a', amountCents: 30000 }, { personId: 'b', amountCents: 20000 }], profitAllocations: [] }
  const summary = projectInvestment(investment, [first])
  assert.equal(summary.capitalPendingCents, 50000)
  assert.equal(summary.profitCents, 0)
  const next = recoveryAllocations(investment, { capitalAmount: 50000, profitAmount: 30000 }, [first])
  assert.deepEqual(next.capitalAllocations.map((x) => x.amountCents), [30000, 20000])
  assert.deepEqual(next.profitAllocations.map((x) => x.amountCents), [15000, 15000])
})

test('una inversión cerrada reconoce la pérdida restante', () => {
  const result = projectInvestment({ ...investment, closedAt: '2026-01-01T00:00:00.000Z' }, [{ id: 'r', amount: 60000, capitalAmount: 60000, profitAmount: 0 }])
  assert.equal(result.lossCents, 40000)
  assert.equal(result.status, 'closed-loss')
})

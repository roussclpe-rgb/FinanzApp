import test from 'node:test'
import assert from 'node:assert/strict'
import { projectNetWorth } from '../src/domain/netWorthProjection.js'

const base = {
  contexts: [{ id: 'chriss' }, { id: 'ayrton' }],
  spaces: [{ id: 'chriss-space', ownerEntityId: 'chriss' }, { id: 'ayrton-space', ownerEntityId: 'ayrton' }],
  accounts: [{ id: 'chriss-account', spaceId: 'chriss-space', initialBalance: 10000 }, { id: 'ayrton-account', spaceId: 'ayrton-space', initialBalance: 2000 }],
  movements: [], initialBalanceCorrections: [], transfers: [], loanRepayments: [], settlements: [], compensations: [],
}

test('projects each context and neutralizes internal loans in Todos', () => {
  const data = { ...base, loans: [{ id: 'loan', spaceId: 'chriss-space', debtorEntityId: 'ayrton', debtorName: 'Ayrton', pendingAmount: 3000, originalAmount: 3000 }], investments: [{ id: 'investment', spaceId: 'chriss-space', ownerEntityId: 'chriss', name: 'Capital', type: 'new', participants: [{ personId: 'p', contributedAmount: 4000, profitSharePercentage: 10000 }], createdAt: '2026-01-01' }], investmentRecoveries: [] }
  const chriss = projectNetWorth({ ...data, activeEntityId: 'chriss' })
  const ayrton = projectNetWorth({ ...data, activeEntityId: 'ayrton' })
  const all = projectNetWorth(data)
  assert.deepEqual([chriss.availableCents, chriss.receivablesCents, chriss.investmentsCents, chriss.payablesCents, chriss.totalCents], [10000, 3000, 4000, 0, 17000])
  assert.deepEqual([ayrton.availableCents, ayrton.receivablesCents, ayrton.payablesCents, ayrton.totalCents], [2000, 0, 3000, -1000])
  assert.deepEqual([all.receivablesCents, all.payablesCents, all.totalCents], [0, 0, 16000])
})

test('does not duplicate a recovery already included in an account', () => {
  const data = { ...base, loans: [], investments: [{ id: 'investment', spaceId: 'chriss-space', ownerEntityId: 'chriss', name: 'Capital', type: 'old', participants: [{ personId: 'p', contributedAmount: 4000, profitSharePercentage: 10000 }], createdAt: '2026-01-01' }], investmentRecoveries: [{ id: 'recovery', investmentId: 'investment', amount: 1000, capitalAmount: 1000, profitAmount: 0, destinationAccountId: 'chriss-account', alreadyRegisteredInAccount: true, date: '2026-01-02' }] }
  const netWorth = projectNetWorth({ ...data, activeEntityId: 'chriss' })
  assert.deepEqual([netWorth.availableCents, netWorth.investmentsCents, netWorth.totalCents], [10000, 3000, 13000])
})

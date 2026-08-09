import { accountBalanceCents } from './balanceCalculations.js'
import { projectInvestment } from './investmentProjection.js'
import { projectLoan } from './loanRepaymentProjection.js'

const sum = (rows) => rows.reduce((total, row) => total + row.amountCents, 0)

export function projectNetWorth({ activeEntityId = 'all', contexts = [], spaces = [], accounts = [], movements = [], initialBalanceCorrections = [], transfers = [], loans = [], loanRepayments = [], settlements = [], compensations = [], investments = [], investmentRecoveries = [] } = {}) {
  const activeSpaces = spaces.filter((space) => !space.archivedAt)
  const scopeSpaces = activeEntityId === 'all' ? activeSpaces : activeSpaces.filter((space) => space.ownerEntityId === activeEntityId)
  const scopeSpaceIds = new Set(scopeSpaces.map((space) => space.id))
  const scopeAccounts = accounts.filter((account) => scopeSpaceIds.has(account.spaceId)).map((account) => ({
    ...account,
    amountCents: accountBalanceCents(account, movements, initialBalanceCorrections, transfers, loans, loanRepayments, settlements, compensations, investments, investmentRecoveries),
  }))
  const managedContextIds = new Set(contexts.map((context) => context.id))
  const loansByPerspective = loans.map((loan) => {
    const creditorEntityId = spaces.find((space) => space.id === loan.spaceId)?.ownerEntityId || null
    const projected = projectLoan(loan, loanRepayments)
    return { ...projected, creditorEntityId, amountCents: projected.pendingAmount }
  }).filter((loan) => !loan.voidedAt && loan.amountCents > 0)
  const internalConsolidatedLoan = (loan) => activeEntityId === 'all' && managedContextIds.has(loan.creditorEntityId) && managedContextIds.has(loan.debtorEntityId)
  const receivables = loansByPerspective.filter((loan) => !internalConsolidatedLoan(loan) && (activeEntityId === 'all' ? scopeSpaceIds.has(loan.spaceId) : loan.creditorEntityId === activeEntityId))
  const payables = loansByPerspective.filter((loan) => !internalConsolidatedLoan(loan) && activeEntityId !== 'all' && loan.debtorEntityId === activeEntityId)
  const investmentRows = investments.filter((investment) => !investment.archivedAt && (activeEntityId === 'all' || investment.ownerEntityId === activeEntityId || scopeSpaceIds.has(investment.spaceId))).map((investment) => {
    const projected = projectInvestment(investment, investmentRecoveries.filter((recovery) => recovery.investmentId === investment.id))
    return { ...projected, amountCents: projected.capitalPendingCents }
  }).filter((investment) => investment.amountCents > 0)
  const availableCents = sum(scopeAccounts)
  const receivablesCents = sum(receivables)
  const investmentsCents = sum(investmentRows)
  const payablesCents = sum(payables)
  return {
    availableCents, receivablesCents, investmentsCents, payablesCents,
    totalCents: availableCents + receivablesCents + investmentsCents - payablesCents,
    accounts: scopeAccounts, receivables, investments: investmentRows, payables,
  }
}

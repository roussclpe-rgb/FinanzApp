import { effectiveInitialBalanceCents } from './initialBalanceProjection.js'

export function accountBalanceCents(account, movements, initialBalanceCorrections = [], transfers = [], loans = [], loanRepayments = [], settlements = [], compensations = [], investments = [], investmentRecoveries = []) {
  const afterMovements = movements.reduce((balance, movement) => {
    if (movement.accountId !== account.id) return balance
    return movement.type === 'income' ? balance + movement.amount : balance - movement.amount
  }, effectiveInitialBalanceCents(account, initialBalanceCorrections))
  const afterTransfers = transfers.reduce((balance, transfer) => balance + (transfer.destinationAccountId === account.id ? transfer.amount : 0) - (transfer.sourceAccountId === account.id ? transfer.amount : 0), afterMovements)
  const afterLoans = loans.reduce((balance, loan) => balance - (!loan.voidedAt && loan.type === 'new' && loan.originAccountId === account.id ? loan.originalAmount : 0), afterTransfers)
  const afterRepayments = loanRepayments.reduce((balance, repayment) => balance + (!repayment.voidedAt && repayment.receivingAccountId === account.id ? repayment.amount : 0), afterLoans)
  const afterSettlements = settlements.reduce((balance, settlement) => balance + (settlement.destinationAccountId === account.id ? settlement.amount : 0) - (settlement.sourceAccountId === account.id ? settlement.amount : 0), afterRepayments)
  const afterCompensations = compensations.reduce((balance, entry) => !entry.cancelledAt && entry.replenishedAt ? balance + (entry.sourceUsedAccountId === account.id ? entry.amount : 0) - (entry.replenishmentSourceAccountId === account.id ? entry.amount : 0) : balance, afterSettlements)
  const afterInvestments = investments.reduce((balance, investment) => balance - (!investment.archivedAt && investment.type === 'new' ? investment.participants.reduce((sum, p) => sum + (p.originAccountId === account.id ? p.contributedAmount : 0), 0) : 0), afterCompensations)
  return investmentRecoveries.reduce((balance, recovery) => balance + (!recovery.cancelledAt && !recovery.alreadyRegisteredInAccount && recovery.destinationAccountId === account.id ? recovery.amount : 0), afterInvestments)
}

export function financialSpaceBalanceCents(space, accounts, movements, initialBalanceCorrections = [], transfers = [], loans = [], loanRepayments = [], settlements = [], compensations = [], investments = [], investmentRecoveries = []) {
  return accounts.filter((account) => account.spaceId === space.id)
    .reduce((total, account) => total + accountBalanceCents(account, movements, initialBalanceCorrections, transfers, loans, loanRepayments, settlements, compensations, investments, investmentRecoveries), 0)
}

export function consolidatedBalanceCents(spaces, accounts, movements, initialBalanceCorrections = [], transfers = [], loans = [], loanRepayments = [], settlements = [], compensations = [], investments = [], investmentRecoveries = []) {
  return spaces.reduce((total, space) => total + financialSpaceBalanceCents(space, accounts, movements, initialBalanceCorrections, transfers, loans, loanRepayments, settlements, compensations, investments, investmentRecoveries), 0)
}

export function spaceSummaries(spaces, accounts, movements, initialBalanceCorrections = [], transfers = [], loans = [], loanRepayments = [], settlements = [], compensations = [], investments = [], investmentRecoveries = []) {
  return spaces.map((space) => ({ ...space, balanceCents: financialSpaceBalanceCents(space, accounts, movements, initialBalanceCorrections, transfers, loans, loanRepayments, settlements, compensations, investments, investmentRecoveries) }))
}

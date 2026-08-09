export function loanState(loan) {
  if (loan.voidedAt) return 'voided'
  if (loan.pendingAmount === 0) return 'paid'
  if (loan.pendingAmount === loan.originalAmount) return 'pending'
  return 'partial'
}

export function projectLoans(loans = []) {
  return loans.map((loan) => ({ ...loan, state: loanState(loan) }))
}

export function outstandingLoansCents(loans = []) {
  return loans.reduce((total, loan) => total + loan.pendingAmount, 0)
}

export function activeRepaymentsForLoan(loanId, repayments = []) {
  return repayments.filter((repayment) => repayment.loanId === loanId && !repayment.voidedAt)
}

export function pendingLoanAmount(loan, repayments = []) {
  if (loan.voidedAt) return 0
  return loan.pendingAmount - activeRepaymentsForLoan(loan.id, repayments).reduce((total, repayment) => total + repayment.amount, 0)
}

export function projectLoan(loan, repayments = []) {
  const pendingAmount = pendingLoanAmount(loan, repayments)
  return { ...loan, pendingAmount, state: loan.voidedAt ? 'voided' : pendingAmount === 0 ? 'paid' : pendingAmount === loan.pendingAmount ? 'pending' : 'partial' }
}

export function projectLoanRepayments(repayments = []) { return [...repayments].sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt)) }

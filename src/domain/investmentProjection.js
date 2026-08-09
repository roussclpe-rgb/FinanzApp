const active = (recoveries) => recoveries.filter((entry) => !entry.cancelledAt)

export function allocateCents(amount, weighted) {
  const total = weighted.reduce((sum, item) => sum + item.weight, 0)
  if (!total || !amount) return weighted.map((item) => ({ ...item, amountCents: 0 }))
  let assigned = 0
  return weighted.map((item, index) => {
    const amountCents = index === weighted.length - 1 ? amount - assigned : Math.floor(amount * item.weight / total)
    assigned += amountCents
    return { ...item, amountCents }
  })
}

export function projectInvestment(investment, recoveries = []) {
  const rows = active(recoveries).sort((a, b) => Date.parse(a.date) - Date.parse(b.date) || a.id.localeCompare(b.id))
  const capitalInitialCents = investment.participants.reduce((sum, item) => sum + item.contributedAmount, 0)
  const totalReceivedCents = rows.reduce((sum, entry) => sum + entry.amount, 0)
  const capitalRecoveredCents = rows.reduce((sum, entry) => sum + entry.capitalAmount, 0) + (investment.type === 'old' ? investment.historicalCapitalRecoveredCents || 0 : 0)
  const profitCents = rows.reduce((sum, entry) => sum + entry.profitAmount, 0) + (investment.type === 'old' ? investment.historicalProfitCents || 0 : 0)
  const capitalPendingCents = Math.max(0, capitalInitialCents - capitalRecoveredCents)
  const lossCents = investment.closedAt ? Math.max(0, capitalPendingCents) : 0
  const status = investment.archivedAt ? 'archived' : investment.closedAt ? (profitCents > 0 ? 'closed-profit' : lossCents > 0 ? 'closed-loss' : 'capital-recovered') : capitalRecoveredCents === 0 ? 'active' : capitalPendingCents ? 'partial' : 'capital-recovered'
  return { ...investment, capitalInitialCents, capitalRecoveredCents, capitalPendingCents, profitCents, lossCents, totalReceivedCents, status }
}

export function recoveryAllocations(investment, recovery, previousRecoveries = []) {
  const prior = projectInvestment(investment, previousRecoveries)
  const recoveredByPerson = new Map()
  for (const entry of active(previousRecoveries)) for (const allocation of entry.capitalAllocations || []) recoveredByPerson.set(allocation.personId, (recoveredByPerson.get(allocation.personId) || 0) + allocation.amountCents)
  const capitalAllocations = allocateCents(recovery.capitalAmount, investment.participants.map((p) => ({ personId: p.personId, weight: Math.max(0, p.contributedAmount - (recoveredByPerson.get(p.personId) || 0)) })))
  const profitAllocations = allocateCents(recovery.profitAmount, investment.participants.map((p) => ({ personId: p.personId, weight: p.profitSharePercentage })))
  return { capitalAllocations, profitAllocations, prior }
}

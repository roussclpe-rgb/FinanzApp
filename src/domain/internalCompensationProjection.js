export function projectInternalCompensations({ compensations = [], accounts = [], movements = [] } = {}) {
  const accountsById = new Map(accounts.map((account) => [account.id, account]))
  const movementsById = new Map(movements.map((movement) => [movement.id, movement]))
  return compensations.map((entry) => ({ ...entry, sourceUsedAccount: accountsById.get(entry.sourceUsedAccountId), intendedAccount: accountsById.get(entry.intendedAccountId), relatedMovement: movementsById.get(entry.relatedMovementId), pendingCents: entry.cancelledAt || entry.replenishedAt ? 0 : entry.amount, status: entry.cancelledAt ? 'cancelled' : entry.replenishedAt ? 'settled' : 'pending' }))
}

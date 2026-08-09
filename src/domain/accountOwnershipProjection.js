export function projectAccountOwnership({ account, physicalBalanceCents, entries = [], persons = [] }) {
  const active = entries.filter((entry) => entry.accountId === account.id && !entry.cancelledAt)
  const explicit = new Map()
  for (const entry of active) explicit.set(entry.personId, (explicit.get(entry.personId) || 0) + entry.amount)
  const explicitlyAllocated = [...explicit.values()].reduce((sum, amount) => sum + amount, 0)
  const unassignedAmount = Math.max(0, physicalBalanceCents - explicitlyAllocated)
  if (account.ownerPersonId && unassignedAmount) explicit.set(account.ownerPersonId, (explicit.get(account.ownerPersonId) || 0) + unassignedAmount)
  const ownershipBreakdown = [...explicit.entries()].filter(([, amount]) => amount).map(([personId, amount]) => ({ personId, person: persons.find((person) => person.id === personId) || null, amount }))
  const ownerAvailableAmount = account.ownerPersonId ? explicit.get(account.ownerPersonId) || 0 : 0
  const thirdPartyAmount = ownershipBreakdown.filter((item) => item.personId !== account.ownerPersonId).reduce((sum, item) => sum + Math.max(0, item.amount), 0)
  return { physicalBalance: physicalBalanceCents, accountOwnerPersonId: account.ownerPersonId || null, ownershipBreakdown, thirdPartyAmount, ownerAvailableAmount, unassignedAmount: account.ownerPersonId ? 0 : unassignedAmount }
}

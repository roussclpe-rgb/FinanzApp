import { projectEconomicMovements } from './movementProjection.js'

const pairKey = (left, right) => [left, right].sort().join(':')

export function projectPersonBalances({ accounts = [], movements = [], corrections = [], persons = [], settlements = [], investmentRecoveries = [] } = {}) {
  const people = new Map(persons.map((person) => [person.id, person])), accountsById = new Map(accounts.map((account) => [account.id, account])), pairs = new Map(), unattributed = []
  for (const movement of projectEconomicMovements({ movements, corrections })) {
    if (movement.isVoided || movement.type !== 'expense' || !movement.responsibilityAllocations?.length) continue
    const payerId = accountsById.get(movement.accountId)?.ownerPersonId
    if (!payerId || !people.has(payerId)) { unattributed.push(movement); continue }
    for (const allocation of movement.responsibilityAllocations) {
      if (allocation.personId === payerId || !people.has(allocation.personId)) continue
      const key = pairKey(payerId, allocation.personId), pair = pairs.get(key) ?? { personAId: [payerId, allocation.personId].sort()[0], personBId: [payerId, allocation.personId].sort()[1], obligations: [] }
      pair.obligations.push({ debtorPersonId: allocation.personId, creditorPersonId: payerId, amountCents: allocation.amountCents, movementId: movement.rootMovementId, concept: movement.concept, createdAt: movement.createdAt })
      pairs.set(key, pair)
    }
  }
  for (const recovery of investmentRecoveries) {
    if (recovery.cancelledAt) continue
    const receiverId = accountsById.get(recovery.destinationAccountId)?.ownerPersonId
    if (!receiverId || !people.has(receiverId)) continue
    const allocations = [...(recovery.capitalAllocations || []), ...(recovery.profitAllocations || [])]
    for (const allocation of allocations) {
      if (allocation.personId === receiverId || !people.has(allocation.personId) || !allocation.amountCents) continue
      const key = pairKey(receiverId, allocation.personId), pair = pairs.get(key) ?? { personAId: [receiverId, allocation.personId].sort()[0], personBId: [receiverId, allocation.personId].sort()[1], obligations: [] }
      pair.obligations.push({ debtorPersonId: receiverId, creditorPersonId: allocation.personId, amountCents: allocation.amountCents, investmentRecoveryId: recovery.id, concept: 'Recuperación de inversión', createdAt: recovery.createdAt })
      pairs.set(key, pair)
    }
  }
  return { relationships: [...pairs.values()].map((pair) => {
    const grossAToB = pair.obligations.filter((entry) => entry.debtorPersonId === pair.personAId).reduce((sum, entry) => sum + entry.amountCents, 0), grossBToA = pair.obligations.filter((entry) => entry.debtorPersonId === pair.personBId).reduce((sum, entry) => sum + entry.amountCents, 0)
    const settledAToB = settlements.filter((entry) => entry.fromPersonId === pair.personAId && entry.toPersonId === pair.personBId && !entry.cancelledAt).reduce((sum, entry) => sum + entry.amount, 0), settledBToA = settlements.filter((entry) => entry.fromPersonId === pair.personBId && entry.toPersonId === pair.personAId && !entry.cancelledAt).reduce((sum, entry) => sum + entry.amount, 0)
    const aToB = grossAToB - settledAToB, bToA = grossBToA - settledBToA
    return { ...pair, personA: people.get(pair.personAId), personB: people.get(pair.personBId), grossAToB, grossBToA, settledAToB, settledBToA, aToB, bToA, netCents: Math.abs(aToB - bToA), netDebtorPersonId: aToB === bToA ? null : aToB > bToA ? pair.personAId : pair.personBId, netCreditorPersonId: aToB === bToA ? null : aToB > bToA ? pair.personBId : pair.personAId }
  }), unattributed }
}

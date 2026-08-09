import { accountBalanceCents } from './balanceCalculations.js'
import { projectEconomicMovements } from './movementProjection.js'

const nextDateForDay = (day, from = new Date()) => {
  const date = new Date(from.getFullYear(), from.getMonth(), Math.min(day, 28), 12)
  if (date < from) date.setMonth(date.getMonth() + 1)
  return date
}

export function creditCardSummary(account, movements = [], initialBalanceCorrections = [], transfers = [], now = new Date()) {
  const balanceCents = accountBalanceCents(account, movements, initialBalanceCorrections, transfers)
  const debtCents = Math.max(0, -balanceCents)
  const limitCents = account.creditLimitCents || 0
  const percent = account.minimumPaymentPercent || 0
  return {
    balanceCents,
    debtCents,
    availableCents: Math.max(0, limitCents - debtCents),
    minimumPaymentCents: Math.min(debtCents, Math.round(debtCents * percent / 100)),
    closingAt: account.closingDay ? nextDateForDay(account.closingDay, now) : null,
    dueAt: account.dueDay ? nextDateForDay(account.dueDay, now) : null,
  }
}

export function cardInstallments({ cardId, movements = [], corrections = [] } = {}) {
  return projectEconomicMovements({ movements, corrections })
    .filter((movement) => !movement.isVoided && movement.accountId === cardId && movement.type === 'expense' && movement.installmentCount > 1)
    .map((movement) => ({ ...movement, installmentAmountCents: Math.round(movement.amount / movement.installmentCount) }))
}

const atNoon = (value) => {
  const date = new Date(value)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12)
}
const cycleDates = (account, now) => {
  const end = nextDateForDay(account.closingDay, now)
  const start = new Date(end.getFullYear(), end.getMonth() - 1, end.getDate(), 12)
  return { start, end, id: end.toISOString().slice(0, 10) }
}
const allocationForPart = (allocations, total, part) => allocations.map((entry, index) => ({
  personId: entry.personId,
  amountCents: index === allocations.length - 1 ? part - allocations.slice(0, -1).reduce((sum, item) => sum + Math.round(item.amountCents * part / total), 0) : Math.round(entry.amountCents * part / total),
}))

// A statement is intentionally a projection: it never creates movements or balances.
export function creditCardClosingResponsibility({ account, movements = [], corrections = [], persons = [], settlements = [], now = new Date() } = {}) {
  if (!account?.closingDay) return null
  const cycle = cycleDates(account, now)
  const byPerson = new Map(persons.map((person) => [person.id, { person, amountCents: 0, contributedCents: 0, pendingCents: 0, details: [] }]))
  let unassignedCents = 0
  const inCycle = (date) => date > cycle.start && date <= cycle.end
  for (const movement of projectEconomicMovements({ movements, corrections })) {
    if (movement.isVoided || movement.accountId !== account.id || movement.type !== 'expense') continue
    const occurrences = movement.installmentCount > 1
      ? Array.from({ length: movement.installmentCount }, (_, index) => {
          const date = atNoon(movement.economicOccurredAt); date.setMonth(date.getMonth() + index)
          const before = Math.round(movement.amount * index / movement.installmentCount)
          const through = Math.round(movement.amount * (index + 1) / movement.installmentCount)
          return { date, amountCents: through - before, installmentNumber: index + 1 }
        })
      : [{ date: atNoon(movement.economicOccurredAt), amountCents: movement.amount, installmentNumber: null }]
    for (const occurrence of occurrences) {
      if (!inCycle(occurrence.date)) continue
      const details = movement.responsibilityAllocations?.length ? allocationForPart(movement.responsibilityAllocations, movement.amount, occurrence.amountCents) : []
      if (!details.length) { unassignedCents += occurrence.amountCents; continue }
      for (const allocation of details) {
        const row = byPerson.get(allocation.personId)
        if (!row) { unassignedCents += allocation.amountCents; continue }
        row.amountCents += allocation.amountCents
        row.details.push({ movementId: movement.rootMovementId, concept: movement.concept, category: movement.category, date: occurrence.date.toISOString(), amountCents: occurrence.amountCents, responsibilityCents: allocation.amountCents, installmentNumber: occurrence.installmentNumber })
      }
    }
  }
  const rows = [...byPerson.values()].filter((row) => row.amountCents > 0)
  for (const row of rows) {
    row.contributedCents = settlements.filter((entry) => !entry.cancelledAt && entry.fromPersonId === row.person.id && entry.toPersonId === account.ownerPersonId && entry.creditCardClosing?.cardId === account.id && entry.creditCardClosing?.cycleId === cycle.id).reduce((sum, entry) => sum + entry.amount, 0)
    row.pendingCents = Math.max(0, row.amountCents - row.contributedCents)
  }
  const totalCents = rows.reduce((sum, row) => sum + row.amountCents, unassignedCents)
  return { ...cycle, totalCents, unassignedCents, rows }
}

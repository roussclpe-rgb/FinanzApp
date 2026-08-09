export const spacesForEntityContext = (spaces, activeEntityId) => activeEntityId === 'all'
  ? spaces
  : spaces.filter((space) => space.ownerEntityId === activeEntityId)

export const accountsForEntityContext = (accounts, spaces, activeEntityId) => {
  const spaceIds = new Set(spacesForEntityContext(spaces, activeEntityId).map((space) => space.id))
  return accounts.filter((account) => spaceIds.has(account.spaceId))
}

export const recordsForEntityAccounts = (records, accounts, keys) => {
  const accountIds = new Set(accounts.map((account) => account.id))
  return records.filter((record) => keys.some((key) => accountIds.has(record[key])))
}

export function loanPerspective(loan, spaces, activeEntityId) {
  const creditorEntityId = spaces.find((space) => space.id === loan.spaceId)?.ownerEntityId || null
  const debtorEntityId = loan.debtorEntityId || null
  if (activeEntityId === 'all') return { visible: true, role: 'all', creditorEntityId, debtorEntityId }
  if (creditorEntityId === activeEntityId) return { visible: true, role: 'creditor', creditorEntityId, debtorEntityId }
  if (debtorEntityId === activeEntityId) return { visible: true, role: 'debtor', creditorEntityId, debtorEntityId }
  return { visible: false, role: null, creditorEntityId, debtorEntityId }
}

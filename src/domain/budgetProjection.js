import { projectEconomicMovements } from './movementProjection.js'
import { DEFAULT_EXPENSE_CATEGORIES } from './expenseCategories.js'

export const BUDGET_CATEGORIES = DEFAULT_EXPENSE_CATEGORIES
const uncategorized = null
const monthOf = (value) => value.slice(0, 7)
const scopeAccountIds = (contextId, accounts, spaces) => new Set(accounts.filter((account) => spaces.some((space) => space.id === account.spaceId && space.ownerEntityId === contextId)).map((account) => account.id))

export function budgetCategoryDetails({ contextId, month, category, accounts = [], spaces = [], movements = [], corrections = [] } = {}) {
  const accountIds = scopeAccountIds(contextId, accounts, spaces)
  return projectEconomicMovements({ movements, corrections }).filter((movement) => movement.type === 'expense' && !movement.isVoided && accountIds.has(movement.accountId) && monthOf(movement.economicOccurredAt) === month && (category === undefined || (category === uncategorized ? !movement.category : movement.category === category)))
}

export function projectMonthlyBudget({ contextId, month, budgets = [], categories = [], accounts = [], spaces = [], movements = [], corrections = [] } = {}) {
  const budget = budgets.find((entry) => entry.contextId === contextId && entry.month === month) || null
  const amounts = new Map((budget?.entries || []).map((entry) => [entry.category, entry.amountCents]))
  const expenses = budgetCategoryDetails({ contextId, month, category: undefined, accounts, spaces, movements, corrections })
  const spent = new Map()
  for (const movement of expenses) {
    const category = movement.category || uncategorized
    spent.set(category, (spent.get(category) || 0) + movement.amount)
  }
  const names = [...new Set([...BUDGET_CATEGORIES, ...categories.map((category) => category.name || category), ...amounts.keys(), ...[...spent.keys()].filter(Boolean)])]
  const rows = names.map((category) => {
    const budgetedCents = amounts.get(category) || 0, spentCents = spent.get(category) || 0
    return { category, budgetedCents, spentCents, availableCents: budgetedCents - spentCents, isUncategorized: false }
  })
  if (spent.get(uncategorized)) rows.push({ category: 'Sin categoría', budgetedCents: null, spentCents: spent.get(uncategorized), availableCents: null, isUncategorized: true })
  return { budget, rows }
}

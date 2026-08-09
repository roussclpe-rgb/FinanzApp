export const DEFAULT_EXPENSE_CATEGORIES = ['Alimentación', 'Transporte', 'Hogar', 'Otros']
export const categoryKey = (name) => name.trim().toLocaleLowerCase()
export const categoryNames = (categories = [], movements = []) => [...new Map([...DEFAULT_EXPENSE_CATEGORIES, ...categories.map((category) => category.name), ...movements.filter((movement) => movement.type === 'expense' && movement.category).map((movement) => movement.category)].map((name) => [categoryKey(name), name])).values()]

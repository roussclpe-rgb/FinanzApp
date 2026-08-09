import { requestAsPromise, STORES, withStore } from './financeDb.js'

export const ExpenseCategoryRepository = {
  list: () => withStore(STORES.expenseCategories, 'readonly', (store) => requestAsPromise(store.getAll(), 'No se pudieron leer las categorías.')),
  create: (category) => withStore(STORES.expenseCategories, 'readwrite', (store) => requestAsPromise(store.add(category), 'No se pudo crear la categoría.')),
}

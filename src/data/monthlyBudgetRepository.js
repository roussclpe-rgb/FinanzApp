import { requestAsPromise, STORES, withStore } from './financeDb.js'

export const MonthlyBudgetRepository = {
  list: () => withStore(STORES.monthlyBudgets, 'readonly', (store) => requestAsPromise(store.getAll(), 'No se pudieron leer los presupuestos.')),
  create: (budget) => withStore(STORES.monthlyBudgets, 'readwrite', (store) => requestAsPromise(store.add(budget), 'No se pudo crear el presupuesto.')),
  update: (budget) => withStore(STORES.monthlyBudgets, 'readwrite', (store) => requestAsPromise(store.put(budget), 'No se pudo actualizar el presupuesto.')),
}

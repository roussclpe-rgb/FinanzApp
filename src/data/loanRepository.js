import { requestAsPromise, STORES, withStore } from './financeDb.js'

export const LoanRepository = {
  list: () => withStore(STORES.loans, 'readonly', (store) => requestAsPromise(store.getAll(), 'No se pudieron leer los préstamos.')),
}

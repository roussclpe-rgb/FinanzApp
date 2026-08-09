import { requestAsPromise, STORES, withStore } from './financeDb.js'

export const InitialBalanceCorrectionRepository = {
  list: () => withStore(STORES.initialBalanceCorrections, 'readonly', (store) => requestAsPromise(store.getAll(), 'No se pudieron leer las correcciones de saldo inicial.')),
  listByAccount: (accountId) => withStore(STORES.initialBalanceCorrections, 'readonly', (store) => requestAsPromise(store.index('accountId').getAll(accountId), 'No se pudieron leer las correcciones de saldo inicial de la cuenta.')),
}

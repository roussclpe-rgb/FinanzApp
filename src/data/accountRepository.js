import { requestAsPromise, STORES, withStore } from './financeDb.js'

export const AccountRepository = {
  list: () => withStore(STORES.accounts, 'readonly', (store) => requestAsPromise(store.getAll(), 'No se pudieron leer las cuentas.')),
  create: (account) => withStore(STORES.accounts, 'readwrite', (store) => requestAsPromise(store.add(account), 'No se pudo crear la cuenta.')),
  update: (account) => withStore(STORES.accounts, 'readwrite', (store) => requestAsPromise(store.put(account), 'No se pudo actualizar la cuenta.')),
  exists: (accountId) => withStore(STORES.accounts, 'readonly', (store) => requestAsPromise(store.getKey(accountId), 'No se pudo validar la cuenta.').then(Boolean)),
}

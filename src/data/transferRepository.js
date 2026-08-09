import { STORES, withStore, requestAsPromise } from './financeDb.js'

export const TransferRepository = {
  list: () => withStore(STORES.transfers, 'readonly', (store) => requestAsPromise(store.getAll(), 'No se pudieron leer las transferencias.')),
  create: (transfer) => withStore(STORES.transfers, 'readwrite', (store) => requestAsPromise(store.add(transfer), 'No se pudo guardar la transferencia.')),
}

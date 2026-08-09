import { STORES, withStore, requestAsPromise } from './financeDb.js'

export const TransferCorrectionRepository = {
  list: () => withStore(STORES.transferCorrections, 'readonly', (store) => requestAsPromise(store.getAll(), 'No se pudieron leer las correcciones de transferencias.')),
}

import { requestAsPromise, STORES, withStore } from './financeDb.js'

export const MovementCorrectionRepository = {
  list: () => withStore(STORES.corrections, 'readonly', (store) => requestAsPromise(store.getAll(), 'No se pudieron leer las correcciones.')),
}

import { requestAsPromise, STORES, withStore } from './financeDb.js'

export const MovementRepository = {
  list: () => withStore(STORES.movements, 'readonly', (store) => requestAsPromise(store.getAll(), 'No se pudieron leer los movimientos.')),
  create: (movement) => withStore(STORES.movements, 'readwrite', (store) => requestAsPromise(store.add(movement), 'No se pudo registrar el movimiento.')),
  update: (movement) => withStore(STORES.movements, 'readwrite', (store) => requestAsPromise(store.put(movement), 'No se pudo actualizar el movimiento.')),
}

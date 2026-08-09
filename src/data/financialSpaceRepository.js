import { requestAsPromise, STORES, withStore } from './financeDb.js'

export const FinancialSpaceRepository = {
  list: () => withStore(STORES.spaces, 'readonly', (store) => requestAsPromise(store.getAll(), 'No se pudieron leer los espacios financieros.')),
  create: (space) => withStore(STORES.spaces, 'readwrite', (store) => requestAsPromise(store.add(space), 'No se pudo crear el espacio financiero.')),
  update: (space) => withStore(STORES.spaces, 'readwrite', (store) => requestAsPromise(store.put(space), 'No se pudo actualizar el espacio financiero.')),
  remove: (spaceId) => withStore(STORES.spaces, 'readwrite', (store) => requestAsPromise(store.delete(spaceId), 'No se pudo eliminar el espacio financiero.')),
  exists: (spaceId) => withStore(STORES.spaces, 'readonly', (store) => requestAsPromise(store.getKey(spaceId), 'No se pudo validar el espacio financiero.').then(Boolean)),
}

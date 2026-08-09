import { STORES, withStore, requestAsPromise } from './financeDb.js'

export const InternalCompensationRepository = {
  list: () => withStore(STORES.compensations, 'readonly', (store) => requestAsPromise(store.getAll(), 'No se pudieron leer las reposiciones pendientes.')),
  create: (entry) => withStore(STORES.compensations, 'readwrite', (store) => requestAsPromise(store.add(entry), 'No se pudo guardar la compensación.')),
  update: (entry) => withStore(STORES.compensations, 'readwrite', (store) => requestAsPromise(store.put(entry), 'No se pudo actualizar la compensación.')),
}

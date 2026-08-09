import { requestAsPromise, STORES, withStore } from './financeDb.js'

export const PersonRepository = {
  list: () => withStore(STORES.persons, 'readonly', (store) => requestAsPromise(store.getAll(), 'No se pudieron leer las personas.')),
  create: (person) => withStore(STORES.persons, 'readwrite', (store) => requestAsPromise(store.add(person), 'No se pudo crear la persona.')),
  update: (person) => withStore(STORES.persons, 'readwrite', (store) => requestAsPromise(store.put(person), 'No se pudo actualizar la persona.')),
}

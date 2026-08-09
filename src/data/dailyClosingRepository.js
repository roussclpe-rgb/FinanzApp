import { STORES, withStore, requestAsPromise } from './financeDb.js'
export const DailyClosingRepository = { list: () => withStore(STORES.dailyClosings, 'readonly', (s) => requestAsPromise(s.getAll(), 'No se pudieron leer los cierres.')), create: (e) => withStore(STORES.dailyClosings, 'readwrite', (s) => requestAsPromise(s.add(e), 'No se pudo guardar el cierre.')) }

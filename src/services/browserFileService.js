export async function saveBackupFile(backup, name) {
  const text = JSON.stringify(backup, null, 2)
  const blob = new globalThis.Blob([text], { type: 'application/json;charset=utf-8' })
  if (globalThis.showSaveFilePicker) {
    try {
      const handle = await globalThis.showSaveFilePicker({ suggestedName: name, types: [{ description: 'Respaldo FinanzApp', accept: { 'application/json': ['.finanzapp.json'] } }] })
      const writable = await handle.createWritable(); await writable.write(blob); await writable.close()
      return { status: 'saved' }
    } catch (error) {
      if (error?.name === 'AbortError') return { status: 'cancelled' }
      throw error
    }
  }
  const url = globalThis.URL.createObjectURL(blob); const anchor = document.createElement('a')
  anchor.href = url; anchor.download = name; anchor.click()
  globalThis.setTimeout(() => globalThis.URL.revokeObjectURL(url), 0)
  return { status: 'delivered' }
}

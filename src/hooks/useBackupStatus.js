import { useCallback, useEffect, useState } from 'react'
import { getBackupStatus, listenForBackupStatus } from '../services/backupStatusService.js'

export function useBackupStatus() {
  const [status, setStatus] = useState(null)
  const refresh = useCallback(async () => {
    try { setStatus(await getBackupStatus()) } catch { setStatus(null) }
  }, [])
  useEffect(() => { refresh(); return listenForBackupStatus(refresh) }, [refresh])
  useEffect(() => {
    const onFocus = () => refresh()
    const onVisibility = () => { if (document.visibilityState === 'visible') refresh() }
    window.addEventListener('focus', onFocus); document.addEventListener('visibilitychange', onVisibility)
    return () => { window.removeEventListener('focus', onFocus); document.removeEventListener('visibilitychange', onVisibility) }
  }, [refresh])
  useEffect(() => {
    if (!status?.backupPending) return undefined
    const warn = (event) => { event.preventDefault(); event.returnValue = true }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [status?.backupPending])
  return { status, refresh }
}

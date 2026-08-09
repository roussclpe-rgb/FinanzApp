const format = (value) => value ? new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : null

export function BackupStatusIndicator({ status, onCreate, busy = false }) {
  if (!status) return null
  const confirmedAt = format(status.lastConfirmedAt)
  const detail = !status.backupPending
    ? `Último respaldo: ${confirmedAt}`
    : status.lastConfirmedBackupRevision === null
      ? 'Aún no hay un respaldo confirmado'
      : `Último respaldo confirmado: ${confirmedAt}`
  const delivered = status.backupPending && status.lastAttemptOutcome === 'delivered'
  return <div className="backup-status" aria-live="polite"><strong>{status.backupPending ? 'Respaldo pendiente' : detail}</strong>{status.backupPending && <small>{detail}</small>}{delivered && <small>FinanzApp entregó el archivo al navegador, pero no pudo confirmar el guardado.</small>}{status.backupPending && <button type="button" disabled={busy} onClick={onCreate}>Crear respaldo</button>}</div>
}

import React, { useMemo, useState } from 'react'
import { ArrowLeftRight, MoreHorizontal, Plus, X } from 'lucide-react'
import { buildTransferTrace, projectTransfers } from '../domain/transferProjection.js'
import { groupTransferHistory } from '../domain/transferHistory.js'
import { ContextualHelp } from './ContextualHelp.jsx'
import { contextualHelp } from '../content/contextualHelp.js'

const currency = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' })
const localDateTime = (value) => {
  const date = new Date(value)
  const offset = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}
const emptyForm = () => ({ sourceAccountId: '', destinationAccountId: '', amount: '', occurredAt: localDateTime(new Date()), concept: '', reason: '' })
const parseCents = (value) => /^\d+(\.\d{1,2})?$/.test(value.trim().replace(',', '.')) ? Math.round(Number(value.trim().replace(',', '.')) * 100) : null
const timestamp = (value) => new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))

export function TransfersPage({ loading, error, accounts, spaces, transfers, transferCorrections, onCreate, onCorrect, onVoid, onRetry }) {
  const [mode, setMode] = useState(null)
  const [target, setTarget] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [message, setMessage] = useState('')
  const rows = useMemo(() => projectTransfers({ transfers, corrections: transferCorrections }), [transfers, transferCorrections])
  const groups = groupTransferHistory({ transfers: rows, accounts, spaces })
  const account = (id) => accounts.find((entry) => entry.id === id)
  const spaceForAccount = (entry) => spaces.find((space) => space.id === entry?.spaceId)
  const accountLabel = (id) => {
    const entry = account(id), space = spaceForAccount(entry)
    return entry ? `${space?.name ?? ''}${space ? ' · ' : ''}${entry.name}` : 'Cuenta no disponible'
  }
  const sourceSpace = spaceForAccount(account(form.sourceAccountId))
  const destinationSpace = spaceForAccount(account(form.destinationAccountId))
  const amountCents = parseCents(form.amount)
  const formattedAmount = amountCents === null ? 'S/ 0.00' : currency.format(amountCents / 100)
  const crossesSpaces = Boolean(sourceSpace && destinationSpace && sourceSpace.id !== destinationSpace.id)
  const trace = target && buildTransferTrace({ rootTransferId: target.rootTransferId, transfers, corrections: transferCorrections })
  const ownership = globalThis.__finanzAppTransferOwnership || { persons: [], entries: [] }
  const thirdPartyOwners = (accountId) => [...new Set(ownership.entries.filter((entry) => entry.accountId === accountId && !entry.cancelledAt && entry.amount > 0).map((entry) => entry.personId))]
  const sourceThirdPartyOwners = thirdPartyOwners(form.sourceAccountId).filter((personId) => personId !== account(form.sourceAccountId)?.ownerPersonId)
  const quickYape = accounts.find((entry) => /yape/i.test(entry.name))
  const quickCash = accounts.find((entry) => /efectivo/i.test(entry.name))

  const open = (row = null) => {
    setTarget(row)
    setMessage('')
    setForm(row ? { sourceAccountId: row.sourceAccountId, destinationAccountId: row.destinationAccountId, amount: String(row.amount / 100), occurredAt: localDateTime(row.occurredAt), concept: row.concept || '', reason: '' } : emptyForm())
    setMode(row ? 'correct' : 'create')
  }
  const openMove = (sourceAccountId = '', destinationAccountId = '') => { setTarget(null); setMessage(''); setForm({ ...emptyForm(), sourceAccountId, destinationAccountId, ownershipPersonId: '' }); setMode('move') }
  const submit = async (event) => {
    event.preventDefault()
    if (amountCents === null) return setMessage('Ingresa un importe válido.')
    const payload = { sourceAccountId: form.sourceAccountId, destinationAccountId: form.destinationAccountId, amountCents, occurredAt: new Date(form.occurredAt).toISOString(), concept: form.concept }
    const result = mode === 'move' ? await onCreate({ ...payload, preserveOwnership: true, ownershipPersonId: form.ownershipPersonId || null }) : mode === 'create' ? await onCreate(payload) : await onCorrect({ rootTransferId: target.rootTransferId, expectedLastCorrectionId: target.lastCorrectionId, proposal: payload, reason: form.reason })
    if (result.ok) setMode(null); else setMessage(result.message)
  }

  if (loading) return <section className="content movements-page"><p className="movements-feedback">Cargando transferencias…</p></section>
  if (error) return <section className="content movements-page"><p className="movements-feedback">No se pudieron cargar las transferencias.</p><button className="secondary" onClick={onRetry}>Reintentar</button></section>

  return <section className="content movements-page transfers-page" aria-labelledby="page-title">
    <div className="page-heading"><div><h1 id="page-title">Transferencias</h1><p className="transfer-move-description">Mueve dinero entre tus cuentas, billeteras o efectivo sin registrarlo como ingreso o gasto.</p></div><div className="transfer-page-actions"><button className="secondary" onClick={() => openMove()}><ArrowLeftRight size={16}/>Mover entre mis medios</button><button className="secondary" onClick={() => open()}><Plus size={16}/>Nueva transferencia</button></div></div>
    {quickYape && quickCash && <div className="transfer-quick-actions"><button className="secondary" onClick={() => openMove(quickYape.id, quickCash.id)}>Yape → Efectivo</button><button className="secondary" onClick={() => openMove(quickCash.id, quickYape.id)}>Efectivo → Yape</button></div>}
    {groups.length ? <div className="movement-history">{groups.map((group) => <section className="movement-day" key={group.key}><h2>{group.label}</h2><div className="movement-list">{group.transfers.map((row) => <article className={`movement-item transfer ${row.isVoided ? 'voided' : ''}`} key={row.rootTransferId}>
      <div className="movement-copy"><div className="movement-mainline"><span className="movement-type"><ArrowLeftRight size={16}/>Transferencia{row.isVoided ? <span className="movement-status voided-status">Anulada</span> : row.isCorrected ? <span className="movement-status">Corregida</span> : null}</span><div className="movement-account-time"><span className="movement-account">{row.sourceSpaceName ? `${row.sourceSpaceName} · ` : ''}{row.sourceName} → {row.destinationSpaceName ? `${row.destinationSpaceName} · ` : ''}{row.destinationName}</span><time className="movement-time" dateTime={row.occurredAt}>{row.timeLabel}</time></div></div>{row.concept && <div className="movement-extras"><span>{row.concept}</span></div>}</div>
      <strong className="movement-amount">{currency.format(row.amount / 100)}</strong>
      <div className="movement-actions"><button className="movement-menu-trigger" onClick={() => { setTarget(row); setMessage(''); setForm({ ...emptyForm(), reason: '' }); setMode('menu') }} aria-label="Acciones de transferencia"><MoreHorizontal size={18}/></button></div>
    </article>)}</div></section>)}</div> : <p className="movements-feedback">Aún no tienes transferencias registradas.</p>}

    {mode && <aside className="drawer correction-drawer transfer-drawer" aria-modal="true" role="dialog" aria-labelledby="transfer-drawer-title">
      <div className="drawer-head"><h2 id="transfer-drawer-title">{mode === 'move' ? 'Mover entre mis medios' : mode === 'create' ? 'Nueva transferencia' : mode === 'correct' ? 'Corregir transferencia' : mode === 'trace' ? 'Trazabilidad' : mode === 'void' ? 'Anular transferencia' : 'Transferencia'}</h2><button className="icon-button" onClick={() => setMode(null)} aria-label="Cerrar"><X size={21}/></button></div>
      {(mode === 'create' || mode === 'correct' || mode === 'move') && <form onSubmit={submit}><div className="form-body">
        {mode === 'move' && <p className="correction-context">Cambia dónde tienes tu dinero sin registrarlo como ingreso o gasto. <ContextualHelp content={contextualHelp.moveBetweenOwnAccounts}/></p>}
        <p className="correction-context">Es un traslado interno. No cambia Mi dinero.</p>
        <label>Desde<select value={form.sourceAccountId} onChange={(event) => setForm({ ...form, sourceAccountId: event.target.value })}><option value="">Selecciona una cuenta</option>{accounts.map((entry) => <option key={entry.id} value={entry.id}>{accountLabel(entry.id)}</option>)}</select></label>
        <label>Hacia<select value={form.destinationAccountId} onChange={(event) => setForm({ ...form, destinationAccountId: event.target.value })}><option value="">Selecciona una cuenta</option>{accounts.filter((entry) => entry.id !== form.sourceAccountId).map((entry) => <option key={entry.id} value={entry.id}>{accountLabel(entry.id)}</option>)}</select></label>
        <label>Importe<input inputMode="decimal" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })}/></label>
        <label>Fecha y hora<input type="datetime-local" value={form.occurredAt} onChange={(event) => setForm({ ...form, occurredAt: event.target.value })}/></label>
        <label>Concepto <span className="optional">Opcional</span><input value={form.concept} onChange={(event) => setForm({ ...form, concept: event.target.value })}/></label>
        {mode === 'move' && sourceThirdPartyOwners.length > 0 && <label>Dinero de<select value={form.ownershipPersonId} onChange={(event) => setForm({ ...form, ownershipPersonId: event.target.value })}><option value="">Propio</option>{sourceThirdPartyOwners.map((personId) => <option key={personId} value={personId}>{ownership.persons.find((person) => person.id === personId)?.name || 'Persona archivada'}</option>)}</select></label>}
        {mode === 'correct' && <label>Motivo <span className="optional">Solo para cambios financieros</span><textarea value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })}/></label>}
        <p className="correction-note">{mode === 'move' ? <><b>{accountLabel(form.sourceAccountId)}</b> −{formattedAmount}<br/>↓<br/><b>{accountLabel(form.destinationAccountId)}</b> +{formattedAmount}<br/><b>Tu patrimonio no cambia.</b></> : <>Se descontarán {formattedAmount} de {accountLabel(form.sourceAccountId)} y se añadirán a {accountLabel(form.destinationAccountId)}. <b>Mi dinero no cambia.</b></>}</p>
        {crossesSpaces && <div className="transfer-space-impact" aria-label="Cambio de distribución entre espacios"><span>{sourceSpace.name}: − {formattedAmount}</span><span>{destinationSpace.name}: + {formattedAmount}</span></div>}
        {message && <span className="field-error" role="alert">{message}</span>}
      </div><div className="drawer-actions"><button type="button" className="secondary" onClick={() => setMode(null)}>Cancelar</button><button className="primary">{mode === 'move' ? 'Mover dinero' : mode === 'create' ? 'Confirmar transferencia' : 'Guardar corrección'}</button></div></form>}
      {mode === 'menu' && <div className="confirmation-body transfer-menu"><button className="secondary" disabled={target.isVoided} onClick={() => open(target)}>Corregir transferencia</button><button className="secondary" onClick={() => setMode('trace')}>Ver trazabilidad</button><button className="danger" disabled={target.isVoided} onClick={() => setMode('void')}>Anular transferencia</button></div>}
      {mode === 'void' && <div className="confirmation-body"><p>El traslado quedará registrado como <b>Anulado</b> y ya no tendrá efecto vigente.</p><label>Motivo<textarea value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })}/></label>{message && <span className="field-error" role="alert">{message}</span>}<div className="drawer-actions"><button className="secondary" onClick={() => setMode(null)}>Cancelar</button><button className="danger" onClick={async () => { const result = await onVoid({ rootTransferId: target.rootTransferId, expectedLastCorrectionId: target.lastCorrectionId, reason: form.reason }); if (result.ok) setMode(null); else setMessage(result.message) }}>Confirmar anulación</button></div></div>}
      {mode === 'trace' && trace && <div className="trace-body"><p className="trace-current-summary">Ocurrió: {timestamp(trace.values.occurredAt)}</p>{trace.events.map((event, index) => <section className="trace-event" key={`${event.kind}-${event.createdAt}-${index}`}><b>{event.kind === 'original' ? 'Registro original' : event.kind === 'financial' ? 'Corrección financiera' : event.kind === 'void' ? 'Anulación' : 'Corrección descriptiva'}</b><time dateTime={event.createdAt}>Registrado: {timestamp(event.createdAt)}</time>{event.occurredAt && <span>Fecha económica: {timestamp(event.occurredAt)}</span>}{event.reason && <small>Motivo: {event.reason}</small>}</section>)}</div>}
    </aside>}
  </section>
}

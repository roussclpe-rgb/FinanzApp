import React from 'react'
import { ArrowRight, Info, X } from 'lucide-react'
import { buildInitialBalanceTrace } from '../domain/initialBalanceProjection.js'

const currency = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' })
const money = (amountCents) => currency.format(amountCents / 100)
const dateTime = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short' })

export function InitialBalanceDrawer({ drawer, account, corrections, form, setForm, preview, onContinue, onConfirm, onBack, onClose, formError }) {
  const trace = drawer === 'account-initial-balance-trace' ? buildInitialBalanceTrace(account, corrections) : null
  const confirmation = drawer === 'account-initial-balance-confirm'
  const title = drawer === 'account-initial-balance-trace' ? 'Trazabilidad del saldo inicial' : confirmation ? 'Confirmar corrección' : 'Corregir saldo inicial'
  const hasMovements = account.movementCount > 0
  const nextCurrentBalance = preview?.newCurrentBalanceCents ?? account.balanceCents

  return <aside className={`drawer initial-balance-drawer ${drawer === 'account-initial-balance-trace' ? 'initial-balance-trace-drawer' : ''}`} aria-modal="true" role="dialog" aria-labelledby="drawer-title">
    <div className="drawer-head"><div><p className="eyebrow">Cuentas · {account.name}</p><h2 id="drawer-title">{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Cerrar"><X size={21}/></button></div>

    {drawer === 'account-initial-balance-correct' && <form onSubmit={onContinue} noValidate>
      <div className="form-body">
        <div className="initial-balance-current"><span>Saldo inicial vigente</span><strong>{money(account.effectiveInitialBalanceCents)}</strong></div>
        <label>Nuevo saldo inicial<div className="money-input"><span>S/</span><input autoFocus inputMode="decimal" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} aria-invalid={Boolean(formError)} /></div></label>
        <label>Motivo<textarea value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} aria-invalid={Boolean(formError)} /></label>
        <div className="initial-balance-impact"><span>Saldo actual</span><div><strong>{money(account.balanceCents)}</strong><ArrowRight size={16} aria-hidden="true"/><strong>{money(nextCurrentBalance)}</strong></div></div>
        {hasMovements && <div className="initial-balance-warning"><Info size={18} aria-hidden="true"/><p>Estás corrigiendo el punto de partida histórico de la cuenta. Cambiará el saldo actual y sus saldos derivados. Si falta una operación posterior, regístrala o corrige ese movimiento en lugar de cambiar el saldo inicial.</p></div>}
        {formError && <span className="field-error" role="alert">{formError}</span>}
      </div>
      <div className="drawer-actions"><button type="button" className="secondary" onClick={onClose}>Cancelar</button><button type="submit" className="primary">Continuar</button></div>
    </form>}

    {confirmation && <div className="confirmation-body initial-balance-confirmation">
      <div className="initial-balance-change"><span>Saldo inicial</span><div><strong>{money(account.effectiveInitialBalanceCents)}</strong><ArrowRight size={16} aria-hidden="true"/><strong>{money(preview.newInitialBalanceCents)}</strong></div></div>
      <div className="initial-balance-change"><span>Saldo actual</span><div><strong>{money(account.balanceCents)}</strong><ArrowRight size={16} aria-hidden="true"/><strong>{money(preview.newCurrentBalanceCents)}</strong></div></div>
      <div className="initial-balance-reason"><span>Motivo</span><p>{form.reason.trim()}</p></div>
      {hasMovements && <div className="initial-balance-warning"><Info size={18} aria-hidden="true"/><p>Esto corrige el punto de partida histórico. Si la diferencia corresponde a una operación posterior, registra o corrige ese movimiento.</p></div>}
      {formError && <span className="field-error" role="alert">{formError}</span>}
      <div className="drawer-actions"><button type="button" className="secondary" onClick={onBack}>Volver</button><button type="button" className="primary" onClick={onConfirm}>Confirmar corrección</button></div>
    </div>}

    {drawer === 'account-initial-balance-trace' && <div className="initial-balance-trace-body">
      <div className="initial-balance-current"><span>Saldo inicial vigente</span><strong>{money(trace.effectiveInitialBalanceCents)}</strong></div>
      <ol className="initial-balance-timeline">
        <li><span className="timeline-dot"/><div><b>Saldo inicial original</b><time dateTime={trace.original.createdAt}>{dateTime.format(new Date(trace.original.createdAt))}</time><strong>{money(trace.original.amount)}</strong></div></li>
        {trace.corrections.map((correction) => <li key={correction.id}><span className="timeline-dot"/><div><b>Corrección</b><time dateTime={correction.createdAt}>{dateTime.format(new Date(correction.createdAt))}</time><strong>{money(correction.fromAmount)} <i>→</i> {money(correction.toAmount)}</strong><small>Motivo: {correction.reason}</small></div></li>)}
      </ol>
    </div>}
  </aside>
}

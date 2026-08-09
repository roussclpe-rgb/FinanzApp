import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Banknote, CalendarCheck, ChevronRight, CircleDollarSign, CreditCard, History, Landmark, Menu, MoreHorizontal, PanelLeftClose, PanelLeftOpen, Pencil, Plus, Users, WalletCards, X } from 'lucide-react'
import './styles.css'
import { InitialBalanceDrawer } from './components/InitialBalanceDrawer.jsx'
import { BackupRestorePage } from './components/BackupRestorePage.jsx'
import { BackupStatusIndicator } from './components/BackupStatusIndicator.jsx'
import { useHomeFinance } from './hooks/useHomeFinance'
import { useBackupStatus } from './hooks/useBackupStatus.js'
import { exportBackup } from './services/backupRestoreService.js'
import { accountSummaries, archiveEntityContext, createEntityContext, updateEntityContext } from './services/financeService.js'
import { groupMovementHistory } from './domain/movementHistory.js'
import { buildMovementTrace, projectEconomicMovements } from './domain/movementProjection.js'
import { TransfersPage } from './components/TransfersPage.jsx'
import { CreditCardsPage } from './components/CreditCardsPage.jsx'
import { LoansPage } from './components/LoansPage.jsx'
import { InvestmentsPage } from './components/InvestmentsPage.jsx'
import { InternalCompensationsPage } from './components/InternalCompensationsPage.jsx'
import { DailyClosingPage } from './components/DailyClosingPage.jsx'
import { ContextualHelp } from './components/ContextualHelp.jsx'
import { ContextClassificationPage } from './components/ContextClassificationPage.jsx'
import { BudgetPage } from './components/BudgetPage.jsx'
import { contextualHelp } from './content/contextualHelp.js'
import { projectPersonBalances } from './domain/personBalanceProjection.js'
import { projectAccountOwnership } from './domain/accountOwnershipProjection.js'
import { accountsForEntityContext, loanPerspective, recordsForEntityAccounts, spacesForEntityContext } from './domain/entityContextProjection.js'
import { categoryNames } from './domain/expenseCategories.js'
import { creditCardSummary } from './domain/creditCardProjection.js'
import { projectLoan } from './domain/loanRepaymentProjection.js'
import { projectInternalCompensations } from './domain/internalCompensationProjection.js'
import { projectNetWorth } from './domain/netWorthProjection.js'

const currency = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' })
let accountOwnershipData = { entries: [], add: null, move: null }
let homeUpcomingPayments = []
const parseCents = (amount) => {
  const normalized = amount.trim().replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null
  return Math.round(Number(normalized) * 100)
}
const parseSignedCents = (amount) => {
  const normalized = amount.trim().replace(',', '.')
  if (!/^-?\d+(\.\d{1,2})?$/.test(normalized)) return null
  const cents = Math.round(Number(normalized) * 100)
  return Number.isSafeInteger(cents) ? cents : null
}

function AccountsPage({ loading, error, spaces, accounts, persons = [], ownershipEntries = [], movements, initialBalanceCorrections, transfers = [], loans = [], loanRepayments = [], onAddThirdPartyMoney, onMoveThirdPartyMoney, onAdd, onRename, onCorrectInitialBalance, onTraceInitialBalance, onAddSpace, onRenameSpace, onArchiveSpace, onRestoreSpace, onDeleteSpace, onRetry }) {
  const [menuAccountId, setMenuAccountId] = useState(null)
  const [showArchived, setShowArchived] = useState(false)
  const [detailAccountId, setDetailAccountId] = useState(null)
  const [form, setForm] = useState(null)
  const [formError, setFormError] = useState('')
  const summaries = accountSummaries(spaces.filter((space) => showArchived ? space.archivedAt : !space.archivedAt), accounts, movements, initialBalanceCorrections, transfers, loans, loanRepayments)
  const activePersons = persons.filter((person) => !person.archivedAt)
  const entries = ownershipEntries.length ? ownershipEntries : accountOwnershipData.entries
  const addThirdPartyMoney = onAddThirdPartyMoney || accountOwnershipData.add
  const moveThirdPartyMoney = onMoveThirdPartyMoney || accountOwnershipData.move
  const saveOwnership = async (event) => { event.preventDefault(); const amountCents = parseCents(form.amount); if (!amountCents) return setFormError('Ingresa un monto válido.'); const result = form.type === 'attribute' ? await addThirdPartyMoney({ accountId: form.accountId, personId: form.personId, amountCents, date: form.date, note: form.note }) : await moveThirdPartyMoney({ sourceAccountId: form.accountId, destinationAccountId: form.destinationAccountId, personId: form.personId, amountCents, occurredAt: form.date, note: form.note }); if (!result.ok) return setFormError(result.message); setForm(null) }
  useEffect(() => {
    const closeMenu = (event) => { if (!event.target.closest('.account-context-actions')) setMenuAccountId(null) }
    const closeOnEscape = (event) => { if (event.key === 'Escape') setMenuAccountId(null) }
    document.addEventListener('pointerdown', closeMenu)
    window.addEventListener('keydown', closeOnEscape)
    return () => { document.removeEventListener('pointerdown', closeMenu); window.removeEventListener('keydown', closeOnEscape) }
  }, [])
  if (loading) return <section className="content accounts-page" aria-busy="true"><div className="accounts-heading"><h1>Cuentas</h1></div><p className="accounts-feedback">Cargando cuentas…</p></section>
  if (error) return <section className="content accounts-page"><div className="accounts-heading"><h1>Cuentas</h1></div><div className="accounts-feedback error-state" role="alert"><p>No se pudieron cargar las cuentas.</p><button className="secondary" onClick={onRetry}>Reintentar</button></div></section>
  const ownershipDetail = (account) => {
    const ownership = projectAccountOwnership({ account, physicalBalanceCents: account.balanceCents, entries, persons })
    const thirdParties = ownership.ownershipBreakdown.filter((item) => item.personId !== account.ownerPersonId && item.amount > 0)
    if (!account.ownerPersonId) return <section className="account-ownership"><p>Asigna una persona propietaria a esta cuenta para ver la composición del saldo.</p></section>
    return <section className="account-ownership"><h3>Composición del saldo</h3><div className="ownership-row"><span>Saldo físico <ContextualHelp content={contextualHelp.physicalBalance}/></span><b>{currency.format(ownership.physicalBalance / 100)}</b></div><div className="ownership-row"><span>Disponible propio <ContextualHelp content={contextualHelp.ownerAvailable}/></span><b>{currency.format(ownership.ownerAvailableAmount / 100)}</b></div><div className="ownership-row"><span>Dinero de otras personas <ContextualHelp content={contextualHelp.thirdPartyMoney}/></span><b>{currency.format(ownership.thirdPartyAmount / 100)}</b></div>{ownership.unassignedAmount > 0 && <div className="ownership-row"><span>Sin asignar</span><b>{currency.format(ownership.unassignedAmount / 100)}</b></div>}{thirdParties.map((item) => <div className="ownership-person" key={item.personId}><span>{item.person?.name || 'Persona archivada'} · {currency.format(item.amount / 100)}</span><button className="secondary" onClick={() => { setFormError(''); setForm({ type: 'transfer', accountId: account.id, personId: item.personId, availableCents: item.amount, amount: '', destinationAccountId: '', date: new Date().toISOString().slice(0, 10), note: '' }) }}>Entregar / trasladar</button></div>)}<button className="secondary" onClick={() => { setFormError(''); setForm({ type: 'attribute', accountId: account.id, personId: '', amount: '', date: new Date().toISOString().slice(0, 10), note: '' }) }}>Registrar dinero de otra persona</button>{form?.accountId === account.id && <form className="ownership-form" onSubmit={saveOwnership}>{form.type === 'attribute' ? <><label>Persona<select required value={form.personId} onChange={(event) => setForm({ ...form, personId: event.target.value })}><option value="">Seleccionar</option>{activePersons.filter((person) => person.id !== account.ownerPersonId).map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label><label>Monto<input required inputMode="decimal" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })}/></label></> : <><label>Persona<input readOnly value={persons.find((person) => person.id === form.personId)?.name || 'Persona'} /></label><label>Disponible<input readOnly value={currency.format(form.availableCents / 100)} /></label><label>Monto<input required inputMode="decimal" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })}/></label><label>Cuenta destino<select required value={form.destinationAccountId} onChange={(event) => setForm({ ...form, destinationAccountId: event.target.value })}><option value="">Seleccionar</option>{accounts.filter((destination) => destination.id !== account.id && destination.ownerPersonId === form.personId).map((destination) => <option key={destination.id} value={destination.id}>{destination.name}</option>)}</select></label></>}<label>Fecha<input required type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })}/></label><label>Nota <span className="optional">Opcional</span><input value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })}/></label>{formError && <span className="field-error">{formError}</span>}<div><button type="button" className="secondary" onClick={() => setForm(null)}>Cancelar</button><button className="primary">{form.type === 'attribute' ? 'Guardar atribución' : 'Entregar / trasladar'}</button></div></form>}</section>
  }
  return <section className="content accounts-page" aria-labelledby="page-title"><div className="accounts-heading"><div><h1 id="page-title">Cuentas</h1><div className="page-help-copy"><p>Indican dónde está tu dinero o dónde se registra una deuda.</p><ContextualHelp content={contextualHelp.account}/></div><div className="page-help-copy"><p>Espacios separa dinero que pertenece a distintos patrimonios, como tus finanzas personales y un negocio.</p><ContextualHelp content={contextualHelp.space}/></div></div><div className="accounts-actions"><button className="create-space" onClick={onAddSpace}><Plus size={16} aria-hidden="true" />Agregar espacio</button><button className="secondary add-account" onClick={onAdd}><Plus size={17} aria-hidden="true" />Agregar cuenta</button></div></div><button className="archived-spaces-toggle" onClick={() => setShowArchived(!showArchived)}>{showArchived ? 'Ver espacios activos' : 'Ver espacios archivados'}</button>{summaries.length === 0 ? <div className="accounts-feedback"><p>{showArchived ? 'No tienes espacios archivados.' : 'Aún no tienes espacios financieros activos.'}</p></div> : <div className="financial-spaces">{summaries.map((space) => <section className="financial-space" key={space.id} aria-labelledby={`space-${space.id}`}><header><div><h2 id={`space-${space.id}`}>{space.name}</h2><strong className="space-subtotal">{currency.format(space.balanceCents / 100)}</strong></div><div className="space-actions">{showArchived ? <button className="secondary" onClick={() => onRestoreSpace(space)}>Restaurar</button> : <><button className="rename-space" onClick={() => onRenameSpace(space)} aria-label={`Renombrar ${space.name}`} title="Renombrar espacio"><Pencil size={15} aria-hidden="true" /></button><button className={space.accounts.length ? 'secondary' : 'danger'} onClick={() => space.accounts.length ? onArchiveSpace(space) : onDeleteSpace(space)}>{space.accounts.length ? 'Archivar espacio' : 'Eliminar espacio'}</button></>}</div></header><div className="account-list">{space.accounts.length ? space.accounts.map((account) => <div className="account-item" key={account.id}><div className="account-row"><span>{account.name}</span><div><b className={account.balanceCents < 0 ? 'negative-balance' : ''}>{currency.format(account.balanceCents / 100)}</b><button className="ownership-toggle" onClick={() => { setDetailAccountId(detailAccountId === account.id ? null : account.id); setForm(null) }} aria-expanded={detailAccountId === account.id}>Propiedad</button><div className={`account-context-actions ${menuAccountId === account.id ? 'menu-open' : ''}`}><button className="account-menu-trigger" onClick={() => setMenuAccountId(menuAccountId === account.id ? null : account.id)} aria-label={`Acciones para ${account.name}`} aria-expanded={menuAccountId === account.id}><MoreHorizontal size={17} aria-hidden="true" /></button>{menuAccountId === account.id && <div className="account-context-menu" role="menu"><button role="menuitem" onClick={() => { setMenuAccountId(null); onRename(account) }}><Pencil size={15} aria-hidden="true"/>Renombrar cuenta</button><button role="menuitem" onClick={() => { setMenuAccountId(null); onCorrectInitialBalance(account) }}><Landmark size={15} aria-hidden="true"/>Corregir saldo inicial</button><button role="menuitem" onClick={() => { setMenuAccountId(null); onTraceInitialBalance(account) }}><History size={15} aria-hidden="true"/>Ver trazabilidad del saldo inicial</button></div>}</div></div></div>{detailAccountId === account.id && ownershipDetail(account)}</div>) : <p className="empty-accounts">Sin cuentas en este espacio.</p>}</div></section>)}</div>}</section>
}

function UpcomingPayments({ payments, onViewAll }) {
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const ordered = [...payments].sort((a, b) => {
    const aDate = a.dueAt ? new Date(a.dueAt) : null, bDate = b.dueAt ? new Date(b.dueAt) : null
    const aBucket = aDate ? (aDate < today ? 0 : 1) : 2, bBucket = bDate ? (bDate < today ? 0 : 1) : 2
    return aBucket - bBucket || (aDate && bDate ? aDate - bDate : 0)
  })
  const visible = ordered.slice(0, 5)
  return <section className="upcoming-payments" aria-labelledby="upcoming-payments-title"><header><div><h2 id="upcoming-payments-title">Próximos pagos</h2><span>{payments.length ? `${payments.length} pendiente${payments.length === 1 ? '' : 's'}` : 'Sin obligaciones pendientes'}</span></div>{payments.length > 5 && <button className="secondary" onClick={() => onViewAll(ordered[5].module)}>Ver todos</button>}</header>{visible.length ? <div>{visible.map((payment) => <article key={payment.id}><div><b>{payment.concept}</b><span>{payment.origin} · {payment.dueAt ? new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium' }).format(new Date(payment.dueAt)) : 'Sin fecha'}</span></div><strong>{currency.format(payment.amountCents / 100)}</strong></article>)}</div> : <p>No tienes pagos pendientes.</p>}</section>
}

function NetWorthDrawer({ summary, contexts, onClose }) {
  const contextName = (id, fallback) => contexts.find((context) => context.id === id)?.name || fallback
  const section = (title, total, rows, render, empty) => <section className="net-worth-section"><header><h3>{title}</h3><strong>{currency.format(total / 100)}</strong></header>{rows.length ? <div className="net-worth-rows">{rows.map(render)}</div> : <p>{empty}</p>}</section>
  return <><div className="drawer-overlay" onClick={onClose}/><aside className="drawer net-worth-drawer" role="dialog" aria-modal="true" aria-labelledby="net-worth-title"><div className="drawer-head"><div><p className="eyebrow">Resumen financiero</p><h2 id="net-worth-title">Detalle de patrimonio</h2></div><button className="icon-button" onClick={onClose} aria-label="Cerrar"><X size={21}/></button></div><div className="net-worth-body">
    {section('Disponible', summary.availableCents, summary.accounts, (account) => <div key={account.id}><span>{account.name}</span><b>{currency.format(account.amountCents / 100)}</b></div>, 'No hay cuentas activas en este contexto.')}
    {section('Préstamos por cobrar', summary.receivablesCents, summary.receivables, (loan) => <div key={loan.id}><span>{contextName(loan.debtorEntityId, loan.debtorName)}</span><b>{currency.format(loan.amountCents / 100)}</b></div>, 'No hay préstamos pendientes por cobrar.')}
    {section('Inversiones', summary.investmentsCents, summary.investments, (investment) => <div key={investment.id}><span>{investment.name}</span><b>{currency.format(investment.amountCents / 100)}</b></div>, 'No hay capital pendiente en inversiones.')}
    {section('Deudas por pagar', summary.payablesCents, summary.payables, (loan) => <div key={loan.id}><span>{contextName(loan.creditorEntityId, 'Acreedor sin clasificar')}</span><b>{currency.format(loan.amountCents / 100)}</b></div>, 'No hay deudas pendientes por pagar.')}
    <footer className="net-worth-total"><span>Patrimonio total</span><strong>{currency.format(summary.totalCents / 100)}</strong></footer>
  </div><div className="drawer-actions"><button className="secondary" onClick={onClose}>Cerrar</button></div></aside></>
}

function HomePage({ balanceCents, spaceSummaries, netWorth, contexts, upcomingPayments = homeUpcomingPayments, onIncome, onExpense, onAccounts, onMovements, onViewPayments = onMovements }) {
  const [showBreakdown, setShowBreakdown] = useState(false)
  const [showDetail, setShowDetail] = useState(false)
  useEffect(() => { const close = (event) => event.key === 'Escape' && (setShowDetail(false), setShowBreakdown(false)); window.addEventListener('keydown', close); return () => window.removeEventListener('keydown', close) }, [])
  return <section className="content home-page" aria-labelledby="page-title"><div className="page-heading"><h1 id="page-title">Inicio</h1></div><div className="dashboard-grid"><section className="balance-card"><div className="balance-card-top"><span>Disponible</span></div><strong>{currency.format(balanceCents / 100)}</strong><span className="balance-help">En tus cuentas</span><button className="distribution-trigger" onClick={() => setShowBreakdown((visible) => !visible)} aria-expanded={showBreakdown} aria-controls="available-distribution">Ver distribución</button><div className="home-net-worth"><span>Patrimonio total</span><b>{currency.format(netWorth.totalCents / 100)}</b><button onClick={() => setShowDetail(true)}>Ver detalle</button></div>{showBreakdown && <div id="available-distribution" className="breakdown-popover" role="dialog" aria-label="Distribución por espacio"><button className="breakdown-close" onClick={() => setShowBreakdown(false)} aria-label="Cerrar distribución"><X size={16}/></button><p>Distribución por espacio</p>{spaceSummaries.map((space) => <div className="breakdown-row" key={space.id}><span><i><Landmark size={15}/></i>{space.name}</span><b>{currency.format(space.balanceCents / 100)}</b></div>)}<div className="breakdown-total"><span>Total</span><b>{currency.format(balanceCents / 100)}</b></div></div>}</section><section className="quick-actions" aria-label="Acciones rápidas"><div className="actions"><button className="action income" onClick={onIncome}><ArrowDownLeft size={18} aria-hidden="true" />Registrar ingreso</button><button className="action expense" onClick={onExpense}><ArrowUpRight size={18} aria-hidden="true" />Registrar gasto</button></div></section></div><UpcomingPayments payments={upcomingPayments} onViewAll={onViewPayments}/><section className="access-section" aria-label="Accesos rápidos"><div className="access-cards"><button className="access-card" onClick={onAccounts}><span className="access-icon"><WalletCards size={21}/></span><span><b>Cuentas</b><small>Tus saldos</small></span><ChevronRight className="arrow" size={19}/></button><button className="access-card" onClick={onMovements}><span className="access-icon"><ArrowUpRight size={21}/></span><span><b>Movimientos</b><small>Tu historial</small></span><ChevronRight className="arrow" size={19}/></button></div></section>{showDetail && <NetWorthDrawer summary={netWorth} contexts={contexts} onClose={() => setShowDetail(false)}/>}</section>
}

function PersonsPage({ persons, onCreate, onRename, onArchive }) {
  const active = persons.filter((person) => !person.archivedAt)
  const create = async () => { const name = window.prompt('Nombre de la persona'); if (name?.trim()) await onCreate({ name }) }
  const rename = async (person) => { const name = window.prompt('Nuevo nombre', person.name); if (name?.trim()) await onRename({ personId: person.id, name }) }
  return <section className="content" aria-labelledby="page-title"><div className="page-heading"><h1 id="page-title">Personas</h1><div className="page-help-copy"><p>Permite indicar para quién fue un gasto y quién debe asumirlo.</p><ContextualHelp content={contextualHelp.person}/></div></div>{active.length ? <><button className="secondary" onClick={create}><Plus size={16}/>Agregar persona</button><div className="movement-history">{active.map((person) => <article className="movement-item" key={person.id}><div className="movement-copy"><strong>{person.name}</strong></div><div className="space-actions"><button className="secondary" onClick={() => rename(person)}>Editar</button><button className="secondary" onClick={() => onArchive({ personId: person.id })}>Archivar</button></div></article>)}</div></> : <section className="empty-section"><h2>Todavía no tienes personas registradas</h2><p>Agrega una persona para asignar gastos, responsabilidades y liquidaciones.</p><button className="primary" onClick={create}><Plus size={16}/>Agregar persona</button></section>}</section>
}

function QuickPages({ page, accounts, movements, persons, categories = globalThis.__finanzAppExpenseCategories || [], onQuick, onClassify }) {
  const [form, setForm] = useState({ type: 'expense', amount: '', accountId: accounts[0]?.id || '', concept: '', date: new Date().toISOString().slice(0, 16), category: '', beneficiaries: [], allocations: [] }), [message, setMessage] = useState('')
  const pending = movements.filter((movement) => movement.classificationStatus === 'pending')
  const saveQuick = async (event) => { event.preventDefault(); const amountCents = parseCents(form.amount); const result = await onQuick({ accountId: form.accountId, type: form.type, amountCents, concept: form.concept, occurredAt: new Date(form.date).toISOString() }); if (result.ok) { setMessage('Movimiento registrado. Pendiente de clasificar.'); setForm({ ...form, amount: '', concept: '' }) } else setMessage(result.message) }
  const classify = async (event) => { event.preventDefault(); const amountCents = parseCents(form.amount), allocations = form.allocations.map((entry) => ({ personId: entry.personId, amountCents: parseCents(entry.amount) })); const result = await onClassify({ movementId: form.movementId, category: form.category, beneficiaryPersonIds: form.beneficiaries, responsibilityAllocations: allocations }); if (result.ok) setForm({ ...form, movementId: '', category: '', beneficiaries: [], allocations: [] }); else setMessage(result.message) }
  if (page === 'Registro rápido') return <section className="content movements-page quick-registration-page"><div className="page-heading"><h1>Registro rápido</h1></div><form className="person-balance-card quick-registration-form" onSubmit={saveQuick}><div className="quick-registration-fields"><label>Tipo<select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}><option value="expense">Gasto</option><option value="income">Ingreso</option></select></label><label>Monto<input required inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })}/></label><label>Cuenta o tarjeta<select value={form.accountId} onChange={(e) => setForm({ ...form, accountId: e.target.value })}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label>Fecha<input type="datetime-local" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })}/></label><label className="quick-registration-concept">Concepto <span className="optional">Opcional</span><input value={form.concept} onChange={(e) => setForm({ ...form, concept: e.target.value })}/></label></div>{message && <span className="field-error">{message}</span>}<div className="quick-registration-actions"><button className="primary">Guardar rápido</button></div></form></section>
  return <section className="content movements-page"><div className="page-heading"><h1>Por clasificar ({pending.length})</h1><div className="page-help-copy"><p>Movimientos que registraste rápidamente y todavía necesitan información.</p><ContextualHelp content={contextualHelp.pendingClassification}/></div></div>{!pending.length ? <section className="empty-section"><h2>Todo está clasificado</h2><p>No tienes movimientos pendientes de revisar.</p></section> : <div className="movement-history">{pending.map((m) => <article className="movement-item" key={m.id}><div><b>{m.type === 'expense' ? 'Gasto' : 'Ingreso'} · {accounts.find((a) => a.id === m.accountId)?.name}</b><p>{m.concept || 'Sin concepto'} · Por clasificar</p></div><strong>{currency.format(m.amount / 100)}</strong><button className="secondary" onClick={() => { setMessage(''); setForm({ ...form, movementId: m.id, amount: String(m.amount / 100), category: m.category || '' }) }}>Clasificar</button></article>)}</div>}{form.movementId && <form className="person-balance-card" onSubmit={classify}><h2>Clasificar movimiento</h2><label>Categoría<select required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}><option value="">Seleccionar</option>{categories.map((category) => <option key={category}>{category}</option>)}</select></label><ExpensePeopleFields people={persons} amountCents={parseCents(form.amount) || 0} beneficiaries={form.beneficiaries} allocations={form.allocations} onChange={({ beneficiaries, allocations }) => setForm({ ...form, beneficiaries, allocations })}/>{message && <span className="field-error">{message}</span>}<button className="primary">Guardar clasificación</button></form>}</section>
}

function BetweenPeoplePage({ persons, accounts, movements, corrections, settlements, investmentRecoveries = [], onSetOwner, onCreateSettlement, onCancelSettlement }) {
  const [expanded, setExpanded] = useState(null), [form, setForm] = useState(null), [error, setError] = useState('')
  const { relationships, unattributed } = projectPersonBalances({ persons, accounts, movements, corrections, settlements, investmentRecoveries })
  const name = (id) => persons.find((person) => person.id === id)?.name ?? 'Persona'
  const save = async (event) => { event.preventDefault(); const result = await onCreateSettlement({ fromPersonId: form.from, toPersonId: form.to, amountCents: parseCents(form.amount), destinationAccountId: form.destination, sourceAccountId: form.source || null, date: new Date(form.date).toISOString(), note: form.note }); if (!result.ok) return setError(result.message); setForm(null) }
  return <section className="content movements-page" aria-labelledby="page-title"><div className="page-heading"><h1 id="page-title">Entre personas</h1><div className="page-help-copy"><p>Muestra cuánto debe cubrir una persona cuando otra pagó por ella.</p><ContextualHelp content={contextualHelp.betweenPeople}/></div></div>{relationships.length ? relationships.map((relationship) => { const key = relationship.personAId + relationship.personBId, debtor = relationship.netDebtorPersonId, creditor = relationship.netCreditorPersonId, pending = debtor === relationship.personAId ? relationship.aToB : relationship.bToA, history = settlements.filter((entry) => [relationship.personAId, relationship.personBId].includes(entry.fromPersonId) && [relationship.personAId, relationship.personBId].includes(entry.toPersonId)); return <article className="person-balance-card" key={key}><h2>{relationship.personA.name} ↔ {relationship.personB.name}</h2><strong>Pendiente actual: {currency.format(pending / 100)}</strong><button className="secondary" onClick={() => setForm({ from: debtor, to: creditor, amount: '', destination: '', source: '', date: new Date().toISOString().slice(0, 10), note: '' })}>Registrar liquidación</button>{form?.from === debtor && form?.to === creditor && <form className="settlement-form" onSubmit={save}><label>Monto<input required inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })}/></label><label>Recibido en<select required value={form.destination} onChange={(e) => setForm({ ...form, destination: e.target.value })}><option value="">Seleccionar</option>{accounts.filter((a) => a.ownerPersonId === creditor).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label>Pagado desde (opcional)<select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}><option value="">Medio externo</option>{accounts.filter((a) => a.ownerPersonId === debtor).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label>Fecha<input required type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })}/></label><label>Nota (opcional)<input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })}/></label>{error && <span className="field-error">{error}</span>}<button className="primary">Registrar liquidación</button></form>}<h3>Liquidaciones</h3>{history.map((entry) => <div className="settlement-row" key={entry.id}><span>{entry.date.slice(0, 10)} · {name(entry.fromPersonId)} → {name(entry.toPersonId)} · {currency.format(entry.amount / 100)}{entry.cancelledAt ? ' · Anulada' : ''}</span>{!entry.cancelledAt && <button className="secondary" onClick={() => window.confirm('¿Anular liquidación?') && onCancelSettlement({ settlementId: entry.id })}>Anular liquidación</button>}</div>)}</article> }) : <section className="empty-section"><h2>Todavía no hay saldos entre personas</h2><p>Cuando una persona pague un gasto que corresponde total o parcialmente a otra, FinanzApp mostrará aquí cuánto debe cubrir cada una.</p></section>}</section>
}

function ExpensePeopleFields({ people, amountCents, beneficiaries, allocations, onChange }) {
  const active = people.filter((person) => !person.archivedAt)
  const selected = allocations.map((entry) => entry.personId)
  const total = allocations.reduce((sum, entry) => sum + (parseCents(entry.amount) ?? 0), 0)
  useEffect(() => {
    if (allocations.length !== 1 || !amountCents) return
    const amount = (amountCents / 100).toFixed(2)
    if (allocations[0].amount !== amount) onChange({ beneficiaries, allocations: [{ ...allocations[0], amount }] })
  }, [amountCents, allocations, beneficiaries, onChange])
  const toggle = (field, personId) => {
    if (field === 'beneficiaries') return onChange({ beneficiaries: beneficiaries.includes(personId) ? beneficiaries.filter((id) => id !== personId) : [...beneficiaries, personId], allocations })
    const next = selected.includes(personId) ? allocations.filter((entry) => entry.personId !== personId) : [...allocations, { personId, amount: selected.length === 0 && amountCents ? (amountCents / 100).toFixed(2) : '' }]
    onChange({ beneficiaries, allocations: next })
  }
  const splitEvenly = () => {
    if (allocations.length !== 2 || !amountCents) return
    const first = Math.floor(amountCents / 2), second = amountCents - first
    onChange({ beneficiaries, allocations: allocations.map((entry, index) => ({ ...entry, amount: ((index === 0 ? first : second) / 100).toFixed(2) })) })
  }
  return <section className="expense-people"><fieldset><legend>¿Para quién fue? <ContextualHelp content={contextualHelp.beneficiary}/></legend>{active.length ? <div className="person-options">{active.map((person) => <label key={person.id}><input type="checkbox" checked={beneficiaries.includes(person.id)} onChange={() => toggle('beneficiaries', person.id)}/>{person.name}</label>)}</div> : <p className="field-help">Crea personas activas para poder asignar este gasto.</p>}</fieldset><fieldset><legend>¿Quién lo asume? <ContextualHelp content={contextualHelp.responsible}/></legend>{active.length ? <div className="person-options">{active.map((person) => <label key={person.id}><input type="checkbox" checked={selected.includes(person.id)} onChange={() => toggle('responsible', person.id)}/>{person.name}</label>)}</div> : null}{allocations.length > 1 && <button type="button" className="secondary split-expense" onClick={splitEvenly}>Dividir gasto 50/50</button>}{allocations.length > 0 && <div className="allocation-list">{allocations.map((entry) => <label key={entry.personId}>{active.find((person) => person.id === entry.personId)?.name ?? 'Persona archivada'}<div className="money-input"><span>S/</span><input inputMode="decimal" value={entry.amount} onChange={(event) => onChange({ beneficiaries, allocations: allocations.map((item) => item.personId === entry.personId ? { ...item, amount: event.target.value } : item) })}/></div></label>)}</div>}<div className={`allocation-summary ${total === amountCents ? 'complete' : ''}`}><span>Monto total <b>{currency.format((amountCents ?? 0) / 100)}</b></span><span>Total distribuido <b>{currency.format(total / 100)}</b></span>{total !== amountCents && <strong>Falta asignar {currency.format(((amountCents ?? 0) - total) / 100)}</strong>}</div></fieldset></section>
}

function MovementsPage({ loading, error, movements, accounts, spaces, onRetry }) {
  if (loading) return <section className="content movements-page" aria-busy="true"><div className="page-heading"><h1>Movimientos</h1></div><p className="movements-feedback">Cargando movimientos…</p></section>
  if (error) return <section className="content movements-page"><div className="page-heading"><h1>Movimientos</h1></div><div className="movements-feedback error-state" role="alert"><p>No se pudieron cargar los movimientos.</p><button className="secondary" onClick={onRetry}>Reintentar</button></div></section>
  const groups = groupMovementHistory({ movements, accounts, spaces })
  if (!groups.length) return <section className="content movements-page" aria-labelledby="page-title"><div className="page-heading"><h1 id="page-title">Movimientos</h1></div><p className="movements-feedback">Aún no tienes movimientos registrados.</p></section>
  return <section className="content movements-page" aria-labelledby="page-title"><div className="page-heading"><h1 id="page-title">Movimientos</h1></div><div className="movement-history">{groups.map((group) => <section className="movement-day" key={group.key} aria-labelledby={`day-${group.key}`}><h2 id={`day-${group.key}`}>{group.label}</h2><div className="movement-list">{group.movements.map((movement) => <article className={`movement-item ${movement.type}`} key={movement.id}><div className="movement-copy"><div className="movement-mainline"><span className="movement-type">{movement.type === 'income' ? <ArrowDownLeft size={16} aria-hidden="true" /> : <ArrowUpRight size={16} aria-hidden="true" />}{movement.type === 'income' ? 'Ingreso' : 'Gasto'}</span><div className="movement-account-time"><span className="movement-account">{movement.accountName}</span><time className="movement-time" dateTime={movement.createdAt}>{movement.timeLabel}</time></div></div>{(movement.category || movement.concept) && <div className="movement-extras">{movement.category && <span className="movement-category">{movement.category}</span>}{movement.concept && <span>{movement.concept}</span>}</div>}</div><strong className="movement-amount">{movement.type === 'income' ? '+' : '−'} {currency.format(movement.amount / 100)}</strong></article>)}</div></section>)}</div></section>
}

function MovementsPageWithCorrections({ loading, error, movements, corrections, accounts, spaces, onCorrect, onTrace, onRetry }) {
  const [menuMovementId, setMenuMovementId] = useState(null)
  if (loading) return <section className="content movements-page" aria-busy="true"><div className="page-heading"><h1>Movimientos</h1></div><p className="movements-feedback">Cargando movimientos…</p></section>
  if (error) return <section className="content movements-page"><div className="page-heading"><h1>Movimientos</h1></div><div className="movements-feedback error-state" role="alert"><p>No se pudieron cargar los movimientos.</p><button className="secondary" onClick={onRetry}>Reintentar</button></div></section>
  const groups = groupMovementHistory({ movements: projectEconomicMovements({ movements, corrections }), accounts, spaces })
  if (!groups.length) return <section className="content movements-page" aria-labelledby="page-title"><div className="page-heading"><h1 id="page-title">Movimientos</h1></div><p className="movements-feedback">Aún no tienes movimientos registrados.</p></section>
  return <section className="content movements-page" aria-labelledby="page-title">
    <div className="page-heading"><h1 id="page-title">Movimientos</h1></div>
    <div className="movement-history">{groups.map((group) => <section className="movement-day" key={group.key} aria-labelledby={`day-${group.key}`}>
      <h2 id={`day-${group.key}`}>{group.label}</h2>
      <div className="movement-list">{group.movements.map((movement) => <article className={`movement-item ${movement.type} ${movement.isVoided ? 'voided' : ''} ${menuMovementId === movement.rootMovementId ? 'menu-open' : ''}`} key={movement.rootMovementId}>
        <div className="movement-copy"><div className="movement-mainline"><span className="movement-type">{movement.type === 'income' ? <ArrowDownLeft size={16} aria-hidden="true" /> : <ArrowUpRight size={16} aria-hidden="true" />}{movement.type === 'income' ? 'Ingreso' : 'Gasto'}{movement.isVoided ? <span className="movement-status voided-status">Anulado</span> : movement.isCorrected ? <span className="movement-status">Corregido</span> : null}</span><div className="movement-account-time"><span className="movement-account">{movement.accountName}</span><time className="movement-time" dateTime={movement.createdAt}>{movement.timeLabel}</time></div></div>{(movement.category || movement.concept) && <div className="movement-extras">{movement.category && <span className="movement-category">{movement.category}</span>}{movement.concept && <span>{movement.concept}</span>}</div>}</div>
        <strong className="movement-amount">{movement.type === 'income' ? '+' : '−'} {currency.format(movement.amount / 100)}</strong>
        <div className="movement-actions"><button className="movement-menu-trigger" onClick={() => setMenuMovementId(menuMovementId === movement.rootMovementId ? null : movement.rootMovementId)} aria-label={`Acciones para ${movement.type === 'income' ? 'ingreso' : 'gasto'} de ${currency.format(movement.amount / 100)}`} aria-expanded={menuMovementId === movement.rootMovementId}><MoreHorizontal size={18} aria-hidden="true" /></button>{menuMovementId === movement.rootMovementId && <div className="movement-menu"><button disabled={movement.isVoided} onMouseDown={(event) => event.preventDefault()} onClick={() => { setMenuMovementId(null); onCorrect(movement) }}>Corregir movimiento</button><button onMouseDown={(event) => event.preventDefault()} onClick={() => { setMenuMovementId(null); onTrace(movement) }}>Ver trazabilidad</button></div>}</div>
      </article>)}</div>
    </section>)}</div>
  </section>
}

function CorrectionDrawer({ drawer, target, form, setForm, pending, voidReason, setVoidReason, accounts, movements, corrections, onSubmit, onConfirm, onOpenVoid, onVoid, onClose, formError }) {
  const accountName = (accountId) => accounts.find((account) => account.id === accountId)?.name ?? 'Cuenta no disponible'
  const value = (field, entry) => field === 'amount' ? currency.format(entry / 100) : field === 'accountId' ? accountName(entry) : field === 'type' ? (entry === 'income' ? 'Ingreso' : 'Gasto') : entry || 'Sin categoría'
  const trace = drawer === 'movement-trace' ? buildMovementTrace({ rootMovementId: target.rootMovementId, movements, corrections }) : null
  const financial = pending?.kind === 'financial'
  const title = drawer === 'movement-trace' ? 'Trazabilidad' : drawer === 'movement-void' ? 'Anular movimiento' : drawer === 'movement-confirm' ? (financial ? 'Confirmar corrección' : 'Guardar corrección') : 'Corregir movimiento'
  return <aside className={`drawer correction-drawer ${drawer === 'movement-trace' ? 'trace-drawer' : ''}`} aria-modal="true" role="dialog" aria-labelledby="drawer-title">
    <div className="drawer-head"><div><p className="eyebrow">Movimientos</p><h2 id="drawer-title">{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Cerrar"><X size={21}/></button></div>
    {drawer === 'movement-correct' && <form onSubmit={onSubmit} noValidate><div className="form-body"><p className="correction-context">{target.type === 'income' ? 'Ingreso' : 'Gasto'} · {currency.format(target.amount / 100)} · {target.accountName}</p><label>Tipo<select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value, category: event.target.value === 'income' ? '' : form.category })}><option value="income">Ingreso</option><option value="expense">Gasto</option></select></label><label>Monto<div className="money-input"><span>S/</span><input inputMode="decimal" value={form.amount} onChange={(event) => { setForm({ ...form, amount: event.target.value }); }} aria-invalid={Boolean(formError)} /></div></label><label>Cuenta<select value={form.accountId} onChange={(event) => setForm({ ...form, accountId: event.target.value })}>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>{form.type === 'expense' && <label>Categoría <span className="optional">Opcional</span><select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}><option value="">Sin categoría</option><option>Alimentación</option><option>Transporte</option><option>Hogar</option><option>Otros</option></select></label>}<label>Concepto <span className="optional">Opcional</span><input value={form.concept} onChange={(event) => setForm({ ...form, concept: event.target.value })} /></label>{formError && <span className="field-error" role="alert">{formError}</span>}<button type="button" className="void-link" onClick={onOpenVoid}>Anular movimiento</button></div><div className="drawer-actions"><button type="button" className="secondary" onClick={onClose}>Cancelar</button><button type="submit" className="primary">Continuar</button></div></form>}
    {drawer === 'movement-confirm' && <div className="confirmation-body"><p className="correction-context">{financial ? 'Revisa los cambios financieros antes de confirmar.' : 'Revisa los cambios antes de guardar.'}</p><div className="correction-changes">{pending.changes.map((change) => <div key={change.field}><b>{change.label}</b><span>{value(change.field, change.from)} <i>→</i> {value(change.field, change.to)}</span></div>)}</div><label>Motivo {financial ? null : <span className="optional">Opcional</span>}<textarea value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} aria-invalid={Boolean(formError)} /></label>{financial && <p className="correction-note">El historial conservará esta corrección.</p>}{formError && <span className="field-error" role="alert">{formError}</span>}<div className="drawer-actions"><button type="button" className="secondary" onClick={() => onClose()}>Cancelar</button><button type="button" className="primary" onClick={onConfirm}>{financial ? 'Confirmar corrección' : 'Guardar corrección'}</button></div></div>}
    {drawer === 'movement-void' && <div className="confirmation-body"><p className="correction-context">{target.type === 'income' ? 'Ingreso' : 'Gasto'} · {currency.format(target.amount / 100)} · {target.accountName}</p><p className="void-explanation">El movimiento quedará registrado como <b>Anulado</b>. No se eliminará del historial.</p><label>Motivo<textarea value={voidReason} onChange={(event) => setVoidReason(event.target.value)} aria-invalid={Boolean(formError)} /></label>{formError && <span className="field-error" role="alert">{formError}</span>}<p className="correction-note">El historial conservará esta anulación.</p><div className="drawer-actions"><button type="button" className="secondary" onClick={onClose}>Cancelar</button><button type="button" className="danger" onClick={onVoid}>Confirmar anulación</button></div></div>}
    {drawer === 'movement-trace' && <div className="trace-body">{trace ? <><p className="trace-current-summary"><span>Estado actual</span>{target.type === 'income' ? 'Ingreso' : 'Gasto'} · {currency.format(target.amount / 100)} · {target.accountName}</p><div className="trace-events">{trace.events.map((event, index) => <section className="trace-event" key={`${event.kind}-${event.createdAt}-${index}`}><b>{event.kind === 'original' ? 'Registro original' : event.kind === 'financial' ? 'Corrección financiera' : event.kind === 'descriptive' ? 'Corrección descriptiva' : 'Anulación'}</b><time dateTime={event.createdAt}>{new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(event.createdAt))}</time>{event.values && <span>{event.values.type === 'income' ? 'Ingreso' : 'Gasto'} · {currency.format(event.values.amount / 100)} · {accountName(event.values.accountId)}</span>}{event.kind === 'descriptive' && Object.entries(event.changes).map(([field, change]) => <span key={field}>{field === 'concept' ? 'Concepto' : 'Categoría'}: {change.from || 'Sin valor'} → {change.to || 'Sin valor'}</span>)}{event.kind === 'financial' && event.changes.map((change) => <span key={change.field}>{change.label}: {value(change.field, change.from)} → {value(change.field, change.to)}</span>)}{event.reason && <small>Motivo: {event.reason}</small>}</section>)}</div><section className="trace-values"><b>{trace.isVoided ? 'Últimos valores antes de la anulación' : 'Valores vigentes'}</b><span>{trace.values.type === 'income' ? 'Ingreso' : 'Gasto'} · {currency.format(trace.values.amount / 100)} · {accountName(trace.values.accountId)}</span>{trace.values.category && <span>Categoría: {trace.values.category}</span>}{trace.values.concept && <span>Concepto: {trace.values.concept}</span>}{trace.isVoided && <span className="voided-status">Anulado</span>}</section></> : <p className="movements-feedback">No se encontró la trazabilidad.</p>}</div>}
  </aside>
}

function App() {
  const [page, setPage] = useState('Inicio')
  const [drawer, setDrawer] = useState(null)
  const [movementForm, setMovementForm] = useState({ amount: '', account: '', category: '', description: '', installments: '1', beneficiaries: [], allocations: [] })
  const [correctionTarget, setCorrectionTarget] = useState(null)
  const [correctionForm, setCorrectionForm] = useState({ type: 'expense', amount: '', accountId: '', category: '', concept: '', beneficiaries: [], allocations: [], reason: '' })
  const [pendingCorrection, setPendingCorrection] = useState(null)
  const [voidReason, setVoidReason] = useState('')
  const [accountForm, setAccountForm] = useState({ name: '', spaceId: '', accountId: '', initialBalance: '0.00', kind: 'standard', creditLimit: '', closingDay: '1', dueDay: '1', minimumPaymentPercent: '10' })
  const [initialBalanceTarget, setInitialBalanceTarget] = useState(null)
  const [initialBalanceForm, setInitialBalanceForm] = useState({ amount: '', reason: '' })
  const [pendingInitialBalance, setPendingInitialBalance] = useState(null)
  const [discardConfirmation, setDiscardConfirmation] = useState(false)
  const [spaceForm, setSpaceForm] = useState({ name: '', spaceId: '' })
  const [formError, setFormError] = useState('')
  const [toast, setToast] = useState('')
  const [sidebarMode, setSidebarMode] = useState(() => localStorage.getItem('finanzapp-sidebar') === 'auto' ? 'auto' : 'fixed')
  const [activeEntityId, setActiveEntityId] = useState(() => localStorage.getItem('finanzapp-active-entity') || 'all')
  const [contextPanel, setContextPanel] = useState(null)
  const [contextForm, setContextForm] = useState({ name: '', type: 'person' })
  const [autoExpanded, setAutoExpanded] = useState(false)
  const [mobileMenu, setMobileMenu] = useState(false)
  const toastTimer = useRef()
  const returnFocusRef = useRef(null)
  const formSnapshotRef = useRef('')
  const { spaces, accounts, persons, contexts = [], settlements, compensations, dailyClosings, movements, corrections, initialBalanceCorrections, transfers, transferCorrections, loans, loanRepayments, investments, investmentRecoveries, ownershipEntries, monthlyBudgets, expenseCategories, spaceSummaries, balanceCents, loading, storageError, addMovement, addQuickMovement, classifyPendingMovement, addSettlement, cancelSettlement, addCompensation, replenishCompensation, cancelCompensation, confirmClosing, addLoan, addLoanRepayment, cancelLoanRepayment, saveLoan, changeLoanSpace, removeLoan, cancelLoan, addInvestment, addInvestmentRecovery, cancelRecovery, finishInvestment, changeInvestmentSpace, saveInvestment, removeInvestment, addThirdPartyMoney, moveThirdPartyMoney, saveMovementCorrection, cancelMovement, saveBudget, addExpenseCategory, addTransfer, saveTransferCorrection, cancelTransfer, saveAccount, changeAccountName, changeAccountSpace, setAccountOwner, saveInitialBalanceCorrection, saveFinancialSpace, changeFinancialSpaceName, archiveSpace, restoreSpace, deleteSpace, savePerson, changePersonName, archivePerson, assignSpaceContext, assignLoanDebtor, assignInvestmentOwner, reload } = useHomeFinance()
  const availableExpenseCategories = categoryNames(expenseCategories, movements)
  accountOwnershipData = { entries: ownershipEntries, add: addThirdPartyMoney, move: moveThirdPartyMoney }
  globalThis.__finanzAppTransferOwnership = { persons, entries: ownershipEntries }
  globalThis.__finanzAppExpenseCategories = availableExpenseCategories
  globalThis.__finanzAppAddExpenseCategory = addExpenseCategory
  const [restoreBusy, setRestoreBusy] = useState(false)
  const [backupExporting, setBackupExporting] = useState(false)
  const backupNoticeShown = useRef(false)
  const { status: backupStatus, refresh: refreshBackupStatus } = useBackupStatus()
  const navItems = [{ label: 'Inicio', icon: Banknote }, { label: 'Registro rápido', icon: Plus }, { label: 'Por clasificar', icon: History }, { label: 'Cierre del día', icon: CalendarCheck }, { label: 'Cuentas', icon: WalletCards }, { label: 'Tarjetas', icon: CreditCard }, { label: 'Préstamos', icon: CircleDollarSign }, { label: 'Presupuesto', icon: CalendarCheck }, { label: 'Por reponer', icon: ArrowLeftRight }, { label: 'Personas', icon: Users }, { label: 'Entre personas', icon: Users }, { label: 'Movimientos', icon: ArrowUpRight }, { label: 'Transferencias', icon: ArrowDownLeft }]
  navItems.splice(7, 0, { label: 'Inversiones', icon: Landmark })
  const sidebarExpanded = sidebarMode === 'fixed' || autoExpanded
  const notify = (message) => { clearTimeout(toastTimer.current); setToast(message); toastTimer.current = setTimeout(() => setToast(''), 3200) }
  const createBackupFromIndicator = async () => { try { setBackupExporting(true); const result = await exportBackup(); notify(result.status === 'saved' ? 'Respaldo guardado.' : result.status === 'delivered' ? 'Respaldo entregado al navegador; el guardado no pudo confirmarse.' : 'Se canceló el guardado.'); await refreshBackupStatus() } catch { notify('No se pudo generar el respaldo.') } finally { setBackupExporting(false) } }
  useEffect(() => { localStorage.setItem('finanzapp-sidebar', sidebarMode) }, [sidebarMode])
  useEffect(() => { localStorage.setItem('finanzapp-active-entity', activeEntityId) }, [activeEntityId])
  useEffect(() => { if (activeEntityId !== 'all' && !contexts.some((context) => context.id === activeEntityId && !context.archivedAt)) setActiveEntityId('all') }, [activeEntityId, contexts])
  useEffect(() => () => clearTimeout(toastTimer.current), [])
  useEffect(() => { document.body.style.overflow = drawer || mobileMenu ? 'hidden' : ''; return () => { document.body.style.overflow = '' } }, [drawer, mobileMenu])
  useEffect(() => { if (storageError) notify(storageError) }, [storageError])
  useEffect(() => {
    if (drawer !== 'expense') return undefined
    const form = document.querySelector('.drawer form')
    const description = [...form?.querySelectorAll('label') ?? []].find((label) => label.textContent.includes('Descripción'))
    if (!description) return undefined
    const categorySelect = [...form.querySelectorAll('label') ?? []].find((label) => label.textContent.includes('Categoría'))?.querySelector('select')
    const customOptions = categorySelect ? availableExpenseCategories.filter((category) => ![...categorySelect.options].some((option) => option.value === category)).map((category) => {
      const option = document.createElement('option'); option.value = category; option.textContent = category; categorySelect.append(option); return option
    }) : []
    const host = document.createElement('div'); host.className = 'expense-people-host'; description.before(host)
    const root = createRoot(host)
    root.render(<ExpensePeopleFields people={persons} amountCents={parseCents(movementForm.amount) ?? 0} beneficiaries={movementForm.beneficiaries} allocations={movementForm.allocations} onChange={({ beneficiaries, allocations }) => { setMovementForm((current) => ({ ...current, beneficiaries, allocations })); setFormError('') }}/> )
    return () => { root.unmount(); host.remove(); customOptions.forEach((option) => option.remove()) }
  }, [drawer, persons, movementForm.amount, movementForm.beneficiaries, movementForm.allocations, availableExpenseCategories])
  useEffect(() => {
    if (drawer !== 'movement-correct' || correctionForm.type !== 'expense') return undefined
    const form = document.querySelector('.correction-drawer form')
    const concept = [...form?.querySelectorAll('label') ?? []].find((label) => label.textContent.includes('Concepto'))
    if (!concept) return undefined
    const host = document.createElement('div'); host.className = 'expense-people-host'; concept.before(host)
    const root = createRoot(host)
    root.render(<ExpensePeopleFields people={persons} amountCents={parseCents(correctionForm.amount) ?? 0} beneficiaries={correctionForm.beneficiaries} allocations={correctionForm.allocations} onChange={({ beneficiaries, allocations }) => { setCorrectionForm((current) => ({ ...current, beneficiaries, allocations })); setFormError('') }}/> )
    return () => { root.unmount(); host.remove() }
  }, [drawer, persons, correctionForm.type, correctionForm.amount, correctionForm.beneficiaries, correctionForm.allocations])
  useEffect(() => { if (backupStatus?.backupPending && !backupNoticeShown.current) { backupNoticeShown.current = true; notify('Tienes cambios sin respaldar.') } }, [backupStatus])
  useEffect(() => {
    const onKeyDown = (event) => { if (event.key === 'Escape') { if (discardConfirmation) setDiscardConfirmation(false); else if (drawer) requestCloseDrawer(); else if (mobileMenu) setMobileMenu(false) } }
    window.addEventListener('keydown', onKeyDown); return () => window.removeEventListener('keydown', onKeyDown)
  }, [drawer, mobileMenu, discardConfirmation, accountForm, initialBalanceForm])
  const openDrawer = (type, account, formOverrides = {}) => {
    returnFocusRef.current = document.activeElement
    setFormError('')
    if (type === 'account-create') {
      const nextForm = { name: '', spaceId: spaces.find((space) => !space.archivedAt)?.id ?? '', accountId: '', initialBalance: '0.00', kind: 'standard', creditLimit: '', closingDay: '1', dueDay: '1', minimumPaymentPercent: '10', ...formOverrides }
      setAccountForm(nextForm); formSnapshotRef.current = JSON.stringify(nextForm)
    }
    if (type === 'account-rename') {
      const nextForm = { name: account.name, spaceId: account.spaceId, accountId: account.id, initialBalance: '0.00', kind: account.kind || 'standard', creditLimit: '', closingDay: '1', dueDay: '1', minimumPaymentPercent: '10' }
      setAccountForm(nextForm); formSnapshotRef.current = JSON.stringify(nextForm)
    }
    if (type === 'space-create') setSpaceForm({ name: '', spaceId: '' })
    if (type === 'space-rename') setSpaceForm({ name: account.name, spaceId: account.id })
    if (type === 'income' || type === 'expense') setMovementForm({ amount: '', account: accounts[0]?.id ?? '', category: '', description: '', installments: '1', beneficiaries: [], allocations: [] })
    setDrawer(type)
  }
  const closeDrawer = () => { setDrawer(null); setFormError(''); setPendingCorrection(null); setPendingInitialBalance(null); setInitialBalanceTarget(null); setDiscardConfirmation(false); formSnapshotRef.current = ''; requestAnimationFrame(() => returnFocusRef.current?.focus()) }
  const hasProtectedChanges = () => {
    if (drawer === 'account-create' || drawer === 'account-rename') return JSON.stringify(accountForm) !== formSnapshotRef.current
    if (drawer === 'account-initial-balance-correct' || drawer === 'account-initial-balance-confirm') return JSON.stringify(initialBalanceForm) !== formSnapshotRef.current
    return false
  }
  const requestCloseDrawer = () => { if (hasProtectedChanges()) setDiscardConfirmation(true); else closeDrawer() }
  const openInitialBalanceCorrection = (account) => {
    returnFocusRef.current = document.activeElement
    const nextForm = { amount: (account.effectiveInitialBalanceCents / 100).toFixed(2), reason: '' }
    setInitialBalanceTarget(account); setInitialBalanceForm(nextForm); setPendingInitialBalance(null); setFormError(''); formSnapshotRef.current = JSON.stringify(nextForm); setDrawer('account-initial-balance-correct')
  }
  const openInitialBalanceTrace = (account) => {
    returnFocusRef.current = document.activeElement
    setInitialBalanceTarget(account); setFormError(''); setDrawer('account-initial-balance-trace')
  }
  const openCorrection = (movement) => {
    returnFocusRef.current = document.activeElement
    setCorrectionTarget(movement)
    setCorrectionForm({ type: movement.type, amount: (movement.amount / 100).toFixed(2), accountId: movement.accountId, category: movement.category || '', concept: movement.concept || '', beneficiaries: movement.beneficiaryPersonIds || [], allocations: (movement.responsibilityAllocations || []).map((entry) => ({ personId: entry.personId, amount: (entry.amountCents / 100).toFixed(2) })), reason: '' })
    setVoidReason('')
    setFormError('')
    setDrawer('movement-correct')
  }
  const openTrace = (movement) => {
    returnFocusRef.current = document.activeElement
    setCorrectionTarget(movement)
    setFormError('')
    setDrawer('movement-trace')
  }
  const correctionChanges = () => {
    const amountCents = parseCents(correctionForm.amount)
    if (!amountCents || amountCents <= 0) return { error: 'Ingresa un monto mayor que cero, con hasta dos decimales.' }
    const responsibilityAllocations = correctionForm.allocations.map((entry) => ({ personId: entry.personId, amountCents: parseCents(entry.amount) }))
    if (responsibilityAllocations.some((entry) => entry.amountCents === null) || (responsibilityAllocations.length && responsibilityAllocations.reduce((sum, entry) => sum + entry.amountCents, 0) !== amountCents)) return { error: 'La distribución debe sumar exactamente el monto del gasto.' }
    const next = { type: correctionForm.type, amount: amountCents, accountId: correctionForm.accountId, concept: correctionForm.concept.trim(), category: correctionForm.type === 'expense' ? correctionForm.category || null : null, beneficiaryPersonIds: correctionForm.type === 'expense' ? correctionForm.beneficiaries : [], responsibilityAllocations: correctionForm.type === 'expense' ? responsibilityAllocations : [] }
    const fields = [['type', 'Tipo'], ['amount', 'Monto'], ['accountId', 'Cuenta'], ['concept', 'Concepto'], ['category', 'Categoría'], ['beneficiaryPersonIds', 'Para quién fue'], ['responsibilityAllocations', 'Responsabilidad']]
    const changes = fields.filter(([field]) => JSON.stringify(correctionTarget[field] ?? []) !== JSON.stringify(next[field] ?? [])).map(([field, label]) => ({ field, label, from: correctionTarget[field], to: next[field] }))
    if (!changes.length) return { error: 'No hay cambios para guardar.' }
    return { next, changes, kind: changes.some(({ field }) => ['type', 'amount', 'accountId'].includes(field)) ? 'financial' : 'descriptive' }
  }
  const submitCorrectionDraft = (event) => {
    event.preventDefault()
    const preview = correctionChanges()
    if (preview.error) { setFormError(preview.error); return }
    setFormError('')
    setPendingCorrection(preview)
    setDrawer('movement-confirm')
  }
  const confirmCorrection = async () => {
    if (pendingCorrection.kind === 'financial' && !correctionForm.reason.trim()) { setFormError('Indica el motivo de la corrección financiera.'); return }
    const result = await saveMovementCorrection({ rootMovementId: correctionTarget.rootMovementId, expectedLastCorrectedAt: correctionTarget.lastCorrectedAt, proposal: { type: pendingCorrection.next.type, amountCents: pendingCorrection.next.amount, accountId: pendingCorrection.next.accountId, concept: pendingCorrection.next.concept, category: pendingCorrection.next.category, beneficiaryPersonIds: pendingCorrection.next.beneficiaryPersonIds, responsibilityAllocations: pendingCorrection.next.responsibilityAllocations }, reason: correctionForm.reason })
    if (!result.ok) { setFormError(result.message); return }
    closeDrawer(); notify(pendingCorrection.kind === 'financial' ? 'Corrección financiera guardada.' : 'Corrección guardada.')
  }
  const submitVoid = async () => {
    if (!voidReason.trim()) { setFormError('Indica el motivo de la anulación.'); return }
    const result = await cancelMovement({ rootMovementId: correctionTarget.rootMovementId, expectedLastCorrectedAt: correctionTarget.lastCorrectedAt, reason: voidReason })
    if (!result.ok) { setFormError(result.message); return }
    closeDrawer(); notify('Movimiento anulado.')
  }
  const initialBalancePreview = (() => {
    if (!initialBalanceTarget) return null
    const newInitialBalanceCents = parseSignedCents(initialBalanceForm.amount)
    if (newInitialBalanceCents === null) return null
    return {
      newInitialBalanceCents,
      newCurrentBalanceCents: initialBalanceTarget.balanceCents + newInitialBalanceCents - initialBalanceTarget.effectiveInitialBalanceCents,
    }
  })()
  const submitInitialBalanceDraft = (event) => {
    event.preventDefault()
    if (!initialBalancePreview) { setFormError('Ingresa un saldo inicial válido, con hasta dos decimales.'); return }
    if (initialBalancePreview.newInitialBalanceCents === initialBalanceTarget.effectiveInitialBalanceCents) { setFormError('No hay cambios para guardar.'); return }
    if (!initialBalanceForm.reason.trim()) { setFormError('Indica el motivo de la corrección del saldo inicial.'); return }
    setPendingInitialBalance(initialBalancePreview); setFormError(''); setDrawer('account-initial-balance-confirm')
  }
  const confirmInitialBalanceCorrection = async () => {
    const result = await saveInitialBalanceCorrection({
      accountId: initialBalanceTarget.id,
      expectedLastCorrectionId: initialBalanceTarget.lastInitialBalanceCorrectionId,
      expectedCurrentBalanceCents: initialBalanceTarget.balanceCents,
      newInitialBalanceCents: pendingInitialBalance.newInitialBalanceCents,
      reason: initialBalanceForm.reason,
    })
    if (!result.ok) { setFormError(result.message); return }
    closeDrawer(); notify('Saldo inicial corregido.')
  }
  const submitAccount = async (event) => {
    event.preventDefault()
    let result
    if (drawer === 'account-create') {
      const initialBalanceCents = parseSignedCents(accountForm.initialBalance)
      if (initialBalanceCents === null) { setFormError('Ingresa un saldo inicial válido, con hasta dos decimales.'); return }
      const creditLimitCents = accountForm.kind === 'credit-card' ? parseCents(accountForm.creditLimit) : null
      if (accountForm.kind === 'credit-card' && (!creditLimitCents || !Number.isInteger(Number(accountForm.closingDay)) || !Number.isInteger(Number(accountForm.dueDay)) || !Number(accountForm.minimumPaymentPercent))) { setFormError('Completa los datos de la tarjeta de crédito.'); return }
      result = await saveAccount({ ...accountForm, initialBalanceCents, creditLimitCents, closingDay: Number(accountForm.closingDay), dueDay: Number(accountForm.dueDay), minimumPaymentPercent: Number(accountForm.minimumPaymentPercent) })
    } else {
      const currentAccount = accounts.find((account) => account.id === accountForm.accountId)
      if (!currentAccount) { setFormError('La cuenta ya no existe.'); return }
      if (accountForm.spaceId !== currentAccount.spaceId) {
        result = await changeAccountSpace({ accountId: accountForm.accountId, spaceId: accountForm.spaceId })
        if (!result.ok) { setFormError(result.message); return }
      }
      result = accountForm.name.trim() === currentAccount.name ? { ok: true } : await changeAccountName(accountForm)
    }
    if (!result.ok) { setFormError(result.message); return }
    closeDrawer(); notify(drawer === 'account-create' ? 'Cuenta agregada.' : 'Cuenta renombrada.')
  }
  const submitSpace = async (event) => {
    event.preventDefault()
    const result = drawer === 'space-create' ? await saveFinancialSpace(spaceForm) : await changeFinancialSpaceName({ spaceId: spaceForm.spaceId, name: spaceForm.name })
    if (!result.ok) { setFormError(result.message); return }
    closeDrawer(); notify(drawer === 'space-create' ? 'Espacio financiero agregado.' : 'Espacio financiero renombrado.')
  }
  const submitMovement = async (event) => {
    event.preventDefault(); const amountCents = parseCents(movementForm.amount)
    if (!amountCents || amountCents <= 0) { setFormError('Ingresa un monto mayor que cero, con hasta dos decimales.'); return }
    const responsibilityAllocations = movementForm.allocations.map((entry) => ({ personId: entry.personId, amountCents: parseCents(entry.amount) }))
    if (responsibilityAllocations.some((entry) => entry.amountCents === null) || (responsibilityAllocations.length && responsibilityAllocations.reduce((sum, entry) => sum + entry.amountCents, 0) !== amountCents)) { setFormError('La distribución debe sumar exactamente el monto del gasto.'); return }
    const result = await addMovement({ accountId: movementForm.account, type: drawer, amountCents, concept: movementForm.description, category: movementForm.category, installmentCount: Number(movementForm.installments), beneficiaryPersonIds: movementForm.beneficiaries, responsibilityAllocations })
    if (!result.ok) { setFormError(result.message); return }
    closeDrawer(); notify(drawer === 'income' ? 'Ingreso registrado.' : 'Gasto registrado.')
  }
  const archiveSelectedSpace = async (space) => {
    if (!window.confirm(`Archivar “${space.name}”? Dejará de aparecer entre los espacios activos. Su información financiera se conservará y podrás restaurarlo después.`)) return
    const result = await archiveSpace({ spaceId: space.id })
    if (result.ok) notify('Espacio archivado.'); else notify(result.message)
  }
  const deleteSelectedSpace = async (space) => {
    if (!window.confirm(`Eliminar definitivamente “${space.name}”? Esta acción no se puede deshacer.`)) return
    const result = await deleteSpace({ spaceId: space.id })
    if (result.ok) notify('Espacio eliminado.'); else notify(result.message)
  }
  const restoreSelectedSpace = async (space) => {
    const result = await restoreSpace({ spaceId: space.id })
    if (result.ok) notify('Espacio restaurado.'); else notify(result.message)
  }
  const selectNav = (label) => { setMobileMenu(false); setPage(label) }
  const accountDrawer = drawer === 'account-create' || drawer === 'account-rename'
  const spaceDrawer = drawer === 'space-create' || drawer === 'space-rename'
  const activeSpaces = spaces.filter((space) => !space.archivedAt)
  const activeAccounts = accounts.filter((account) => activeSpaces.some((space) => space.id === account.spaceId))
  const activeContexts = contexts.filter((context) => !context.archivedAt)
  const contextSpaces = spacesForEntityContext(spaces, activeEntityId)
  const contextAccounts = accountsForEntityContext(accounts, spaces, activeEntityId)
  const contextMovements = activeEntityId === 'all' ? movements : recordsForEntityAccounts(movements, contextAccounts, ['accountId'])
  const contextTransfers = activeEntityId === 'all' ? transfers : recordsForEntityAccounts(transfers, contextAccounts, ['sourceAccountId', 'destinationAccountId'])
  const contextLoans = loans.filter((loan) => loanPerspective(loan, spaces, activeEntityId).visible)
  const contextInvestments = activeEntityId === 'all' ? investments : investments.filter((investment) => investment.ownerEntityId === activeEntityId || contextSpaces.some((space) => space.id === investment.spaceId))
  const contextCompensations = activeEntityId === 'all' ? compensations : compensations.filter((entry) => contextAccounts.some((account) => [entry.sourceUsedAccountId, entry.intendedAccountId, entry.replenishedFromAccountId].includes(account.id)) || contextMovements.some((movement) => movement.id === entry.relatedMovementId))
  const netWorth = projectNetWorth({ activeEntityId, contexts, spaces, accounts, movements, initialBalanceCorrections, transfers, loans, loanRepayments, settlements, compensations, investments, investmentRecoveries })
  const upcomingPayments = [
    ...contextAccounts.filter((account) => account.kind === 'credit-card').map((account) => ({ account, summary: creditCardSummary(account, contextMovements, initialBalanceCorrections, contextTransfers) })).filter(({ summary }) => summary.debtCents > 0).map(({ account, summary }) => ({ id: `card:${account.id}`, concept: account.name, amountCents: summary.debtCents, dueAt: summary.dueAt?.toISOString() || null, origin: 'Tarjeta', module: 'Tarjetas' })),
    ...loans.map((loan) => ({ loan, projected: projectLoan(loan, loanRepayments) })).filter(({ loan, projected }) => projected.pendingAmount > 0 && (activeEntityId === 'all' ? Boolean(loan.debtorEntityId) : loan.debtorEntityId === activeEntityId)).map(({ loan, projected }) => ({ id: `loan:${loan.id}`, concept: activeEntityId === 'all' ? `${contexts.find((context) => context.id === spaces.find((space) => space.id === loan.spaceId)?.ownerEntityId)?.name || 'Acreedor'} → ${contexts.find((context) => context.id === loan.debtorEntityId)?.name || loan.debtorName}` : `Préstamo a ${contexts.find((context) => context.id === spaces.find((space) => space.id === loan.spaceId)?.ownerEntityId)?.name || 'acreedor'}`, amountCents: projected.pendingAmount, dueAt: null, origin: 'Préstamo', module: 'Préstamos' })),
    ...projectInternalCompensations({ compensations: contextCompensations, accounts: contextAccounts, movements: contextMovements }).filter((entry) => entry.pendingCents > 0).map((entry) => ({ id: `compensation:${entry.id}`, concept: entry.relatedMovement?.concept || entry.sourceUsedAccount?.name || 'Reposición pendiente', amountCents: entry.pendingCents, dueAt: null, origin: 'Por reponer', module: 'Por reponer' })),
  ]
  homeUpcomingPayments = upcomingPayments
  const contextSpaceSummaries = spaceSummaries.filter((space) => contextSpaces.some((contextSpace) => contextSpace.id === space.id))
  const openContextPanel = () => { setFormError(''); setContextPanel({ mode: 'list' }) }
  const saveContext = async (event) => { event.preventDefault(); if (contextPanel.mode === 'new') await createEntityContext(contextForm); else await updateEntityContext({ contextId: contextPanel.context.id, ...contextForm }); await reload(); setContextPanel({ mode: 'list' }) }
  const archiveContext = async () => { await archiveEntityContext({ contextId: contextPanel.context.id }); if (activeEntityId === contextPanel.context.id) setActiveEntityId('all'); await reload(); setContextPanel({ mode: 'list' }) }
  const contextSelector = <div className="context-selector"><label>Contexto<select value={activeEntityId} onChange={(event) => setActiveEntityId(event.target.value)}><option value="all">Todos</option>{activeContexts.map((context) => <option key={context.id} value={context.id}>{context.name}</option>)}</select></label><button type="button" onClick={openContextPanel}>Administrar contextos</button></div>
  const contextManager = contextPanel && <><div className="drawer-overlay" onClick={() => setContextPanel(null)}/><aside className="drawer context-manager" role="dialog" aria-modal="true" aria-labelledby="context-manager-title"><div className="drawer-head"><div><p className="eyebrow">Contexto global</p><h2 id="context-manager-title">Administrar contextos</h2></div><button className="icon-button" onClick={() => setContextPanel(null)} aria-label="Cerrar"><X size={21}/></button></div>{contextPanel.mode === 'list' ? <div className="context-manager-body"><button className="primary" onClick={() => { setContextForm({ name: '', type: 'person' }); setContextPanel({ mode: 'new' }) }}><Plus size={16}/>Nuevo contexto</button><div className="context-manager-list">{activeContexts.map((context) => <article key={context.id}><div><strong>{context.name}</strong><span>{context.type === 'person' ? 'Persona' : 'Negocio'}</span></div><div><button className="secondary" onClick={() => { setContextForm({ name: context.name, type: context.type }); setContextPanel({ mode: 'edit', context }) }}>Editar</button><button className="secondary" onClick={() => setContextPanel({ mode: 'archive', context })}>Archivar</button></div></article>)}</div></div> : contextPanel.mode === 'archive' ? <div className="context-manager-body context-archive"><p>¿Archivar <strong>{contextPanel.context.name}</strong>? Se conservarán sus relaciones existentes.</p><div className="drawer-actions"><button className="secondary" onClick={() => setContextPanel({ mode: 'list' })}>Cancelar</button><button className="danger" onClick={archiveContext}>Archivar</button></div></div> : <form onSubmit={saveContext}><div className="form-body"><label>Nombre<input autoFocus required value={contextForm.name} onChange={(event) => setContextForm({ ...contextForm, name: event.target.value })}/></label><label>Tipo<select value={contextForm.type} onChange={(event) => setContextForm({ ...contextForm, type: event.target.value })}><option value="person">Persona</option><option value="business">Negocio</option></select></label></div><div className="drawer-actions"><button type="button" className="secondary" onClick={() => setContextPanel({ mode: 'list' })}>Cancelar</button><button className="primary">Guardar</button></div></form>}</aside></>
  const selectedMovementAccount = accounts.find((account) => account.id === movementForm.account)
  useEffect(() => {
    if (!['Personas', 'Entre personas', 'Por reponer', 'Registro rápido', 'Por clasificar', 'Cierre del día'].includes(page)) return undefined
    const main = document.querySelector('.app-shell main'), existing = main?.lastElementChild
    if (!main || !existing) return undefined
    const host = document.createElement('div'); existing.style.display = 'none'; main.append(host)
    const root = createRoot(host)
    root.render(page === 'Por clasificar' ? <><ContextClassificationPage contexts={contexts} spaces={spaces} accounts={accounts} loans={loans} investments={investments} onAssignSpace={assignSpaceContext} onAssignLoanDebtor={assignLoanDebtor} onAssignInvestment={assignInvestmentOwner}/><QuickPages page={page} accounts={contextAccounts} movements={contextMovements} persons={persons} onQuick={addQuickMovement} onClassify={classifyPendingMovement}/></> : page === 'Registro rápido' ? <QuickPages page={page} accounts={contextAccounts} movements={contextMovements} persons={persons} onQuick={addQuickMovement} onClassify={classifyPendingMovement}/> : page === 'Personas' ? <PersonsPage persons={persons} onCreate={savePerson} onRename={changePersonName} onArchive={archivePerson}/> : page === 'Por reponer' ? <InternalCompensationsPage accounts={contextAccounts} movements={contextMovements} compensations={contextCompensations} onCreate={addCompensation} onReplenish={replenishCompensation} onCancel={cancelCompensation}/> : page === 'Cierre del día' ? <DailyClosingPage accounts={contextAccounts.filter((account) => !spaces.find((space) => space.id === account.spaceId)?.archivedAt)} movements={contextMovements} initialBalanceCorrections={initialBalanceCorrections} transfers={contextTransfers} compensations={contextCompensations} dailyClosings={dailyClosings} onConfirm={confirmClosing}/> : <BetweenPeoplePage persons={persons} accounts={accounts} movements={movements} corrections={corrections} settlements={settlements} onSetOwner={setAccountOwner} onCreateSettlement={addSettlement} onCancelSettlement={cancelSettlement}/>)
    return () => { root.unmount(); host.remove(); existing.style.display = '' }
  }, [page, persons, accounts, spaces, contexts, loans, investments, compensations, contextAccounts, contextCompensations, contextMovements, contextTransfers, dailyClosings, movements, corrections, initialBalanceCorrections, transfers, settlements, addQuickMovement, classifyPendingMovement, addCompensation, replenishCompensation, cancelCompensation, confirmClosing, savePerson, changePersonName, archivePerson, setAccountOwner, addSettlement, cancelSettlement, assignSpaceContext, assignLoanDebtor, assignInvestmentOwner])
  if (page === 'Inversiones') return <div className={`app-shell ${sidebarMode === 'auto' ? 'sidebar-auto' : ''} ${sidebarExpanded ? 'sidebar-expanded' : ''}`}><aside className="sidebar"><div className="brand"><div className="brand-mark"><CircleDollarSign size={22}/></div><span>FinanzApp</span></div>{contextSelector}<nav>{navItems.map(({ label, icon: Icon }) => <button key={label} className={`nav-item ${page === label ? 'active' : ''}`} onClick={() => selectNav(label)}><Icon size={20}/><span>{label}</span></button>)}</nav></aside><main><InvestmentsPage spaces={contextSpaces} accounts={contextAccounts.filter((account) => !spaces.find((space) => space.id === account.spaceId)?.archivedAt)} persons={persons} investments={contextInvestments} investmentRecoveries={investmentRecoveries} onCreate={addInvestment} onRecover={addInvestmentRecovery} onCancelRecovery={cancelRecovery} onClose={finishInvestment} onMove={changeInvestmentSpace} onEdit={saveInvestment} onDelete={removeInvestment}/></main>{contextManager}</div>
  return <div className={`app-shell ${sidebarMode === 'auto' ? 'sidebar-auto' : ''} ${sidebarExpanded ? 'sidebar-expanded' : ''}`}>
    <aside className="sidebar" aria-label="Navegación principal" onMouseEnter={() => sidebarMode === 'auto' && setAutoExpanded(true)} onMouseLeave={() => sidebarMode === 'auto' && setAutoExpanded(false)} onClick={() => sidebarMode === 'auto' && autoExpanded && setSidebarMode('fixed')}><div className="brand"><div className="brand-mark"><CircleDollarSign size={22}/></div><span>FinanzApp</span></div>{contextSelector}<nav>{navItems.map(({ label, icon: Icon }) => <button key={label} disabled={restoreBusy} className={`nav-item ${page === label ? 'active' : ''}`} onClick={(event) => { event.stopPropagation(); selectNav(label) }} aria-current={page === label ? 'page' : undefined}><Icon size={20}/><span>{label}</span></button>)}</nav><div className="sidebar-footer"><button className={`nav-item ${page === 'Datos' ? 'active' : ''}`} onClick={() => selectNav('Datos')}><History size={20}/><span>Datos y respaldo</span></button><BackupStatusIndicator status={backupStatus} onCreate={createBackupFromIndicator} busy={backupExporting}/><button className="mode-toggle" onClick={(event) => { event.stopPropagation(); setSidebarMode('auto'); setAutoExpanded(false) }}><span className="mode-icon">{sidebarMode === 'auto' ? <PanelLeftOpen size={19}/> : <PanelLeftClose size={19}/>}</span><span>Ocultar automáticamente</span></button></div></aside>
    <main><header className="mobile-top"><button className="icon-button" disabled={restoreBusy} onClick={() => setMobileMenu(true)} aria-label="Abrir navegación" aria-expanded={mobileMenu}><Menu size={22}/></button><span>FinanzApp</span></header>{page === 'Datos' ? <BackupRestorePage onRestored={reload} onBusy={setRestoreBusy}/> : page === 'Presupuesto' ? <BudgetPage activeEntityId={activeEntityId} budgets={monthlyBudgets} accounts={accounts} spaces={spaces} movements={movements} corrections={corrections} onSave={saveBudget}/> : page === 'Transferencias' ? <TransfersPage loading={loading} error={storageError} accounts={accounts.filter((account) => !spaces.find((space) => space.id === account.spaceId)?.archivedAt)} availableAccountIds={new Set(contextAccounts.map((account) => account.id))} spaces={spaces.filter((space) => !space.archivedAt)} transfers={contextTransfers} transferCorrections={transferCorrections} onCreate={addTransfer} onCorrect={saveTransferCorrection} onVoid={cancelTransfer} onRetry={reload}/> : page === 'Préstamos' ? <LoansPage spaces={spaces} accounts={accounts.filter((account) => !spaces.find((space) => space.id === account.spaceId)?.archivedAt)} loans={contextLoans} loanRepayments={loanRepayments} contexts={activeContexts} activeEntityId={activeEntityId} onCreate={addLoan} onRepay={addLoanRepayment} onVoidRepayment={cancelLoanRepayment} onUpdate={saveLoan} onMove={changeLoanSpace} onDelete={removeLoan} onVoid={cancelLoan}/> : page === 'Tarjetas' ? <CreditCardsPage accounts={contextAccounts.filter((account) => !spaces.find((space) => space.id === account.spaceId)?.archivedAt)} movements={contextMovements} corrections={corrections} initialBalanceCorrections={initialBalanceCorrections} transfers={contextTransfers} onAdd={() => openDrawer('account-create', null, { kind: 'credit-card', spaceId: contextSpaces.find((space) => !space.archivedAt)?.id ?? '' })} onPay={(card) => { selectNav('Transferencias'); notify(`Registra una transferencia hacia ${card.name} para pagarla.`) }}/> : page === 'Cuentas' ? <AccountsPage loading={loading} error={storageError} spaces={contextSpaces} accounts={contextAccounts} movements={movements} initialBalanceCorrections={initialBalanceCorrections} transfers={transfers} loans={loans} loanRepayments={loanRepayments} onAdd={() => openDrawer('account-create')} onRename={(account) => openDrawer('account-rename', account)} onCorrectInitialBalance={openInitialBalanceCorrection} onTraceInitialBalance={openInitialBalanceTrace} onAddSpace={() => openDrawer('space-create')} onRenameSpace={(space) => openDrawer('space-rename', space)} onArchiveSpace={archiveSelectedSpace} onRestoreSpace={restoreSelectedSpace} onDeleteSpace={deleteSelectedSpace} onRetry={reload}/> : page === 'Movimientos' ? <MovementsPageWithCorrections loading={loading} error={storageError} movements={contextMovements} corrections={corrections} accounts={contextAccounts.filter((account) => !spaces.find((space) => space.id === account.spaceId)?.archivedAt)} spaces={contextSpaces.filter((space) => !space.archivedAt)} onCorrect={openCorrection} onTrace={openTrace} onRetry={reload}/> : <HomePage balanceCents={contextSpaceSummaries.reduce((sum, space) => sum + space.balanceCents, 0)} spaceSummaries={contextSpaceSummaries.filter((space) => !space.archivedAt)} netWorth={netWorth} contexts={contexts} onIncome={() => openDrawer('income')} onExpense={() => openDrawer('expense')} onAccounts={() => selectNav('Cuentas')} onMovements={() => selectNav('Movimientos')}/>}</main>
    {mobileMenu && <><div className="mobile-menu-overlay" onClick={() => setMobileMenu(false)}/><nav className="mobile-nav" aria-label="Navegación principal"><div><span>FinanzApp</span><button className="icon-button" onClick={() => setMobileMenu(false)} aria-label="Cerrar navegación"><X size={21}/></button></div>{navItems.map(({ label, icon: Icon }) => <button key={label} className={`nav-item ${page === label ? 'active' : ''}`} onClick={() => selectNav(label)}><Icon size={20}/><span>{label}</span></button>)}<button className={`nav-item ${page === 'Datos' ? 'active' : ''}`} onClick={() => selectNav('Datos')}><History size={20}/><span>Datos y respaldo</span></button><BackupStatusIndicator status={backupStatus} onCreate={createBackupFromIndicator} busy={backupExporting}/></nav></>}
    {contextManager}
    {drawer && <>
      <div className="drawer-overlay" onClick={requestCloseDrawer}/>
      {['movement-correct', 'movement-confirm', 'movement-void', 'movement-trace'].includes(drawer) ? <CorrectionDrawer drawer={drawer} target={correctionTarget} form={correctionForm} setForm={setCorrectionForm} pending={pendingCorrection} voidReason={voidReason} setVoidReason={setVoidReason} accounts={accounts} movements={movements} corrections={corrections} onSubmit={submitCorrectionDraft} onConfirm={confirmCorrection} onOpenVoid={() => { setFormError(''); setDrawer('movement-void') }} onVoid={submitVoid} onClose={requestCloseDrawer} formError={formError} /> : ['account-initial-balance-correct', 'account-initial-balance-confirm', 'account-initial-balance-trace'].includes(drawer) ? <InitialBalanceDrawer drawer={drawer} account={initialBalanceTarget} corrections={initialBalanceCorrections} form={initialBalanceForm} setForm={(next) => { setInitialBalanceForm(next); setFormError('') }} preview={pendingInitialBalance ?? initialBalancePreview} onContinue={submitInitialBalanceDraft} onConfirm={confirmInitialBalanceCorrection} onBack={() => { setFormError(''); setDrawer('account-initial-balance-correct') }} onClose={requestCloseDrawer} formError={formError}/> : <aside className="drawer" aria-modal="true" role="dialog" aria-labelledby="drawer-title">
        <div className="drawer-head"><div><p className="eyebrow">{accountDrawer || spaceDrawer ? 'Cuentas' : 'Nuevo movimiento'}</p><h2 id="drawer-title">{drawer === 'account-create' ? 'Agregar cuenta' : drawer === 'account-rename' ? 'Renombrar cuenta' : drawer === 'space-create' ? 'Agregar espacio' : drawer === 'space-rename' ? 'Renombrar espacio' : drawer === 'income' ? 'Registrar ingreso' : 'Registrar gasto'}</h2></div><button className="icon-button" onClick={requestCloseDrawer} aria-label="Cerrar"><X size={21}/></button></div>
        {accountDrawer ? <form onSubmit={submitAccount} noValidate><div className="form-body"><label>Nombre de la cuenta<input autoFocus value={accountForm.name} onChange={(event) => { setAccountForm({ ...accountForm, name: event.target.value }); setFormError('') }} aria-invalid={Boolean(formError)} /></label>{drawer === 'account-create' && <><label>Tipo de cuenta<select value={accountForm.kind} onChange={(event) => setAccountForm({ ...accountForm, kind: event.target.value })}><option value="standard">Cuenta normal</option><option value="credit-card">Tarjeta de crédito</option></select></label><label>Espacio financiero<select value={accountForm.spaceId} onChange={(event) => setAccountForm({ ...accountForm, spaceId: event.target.value })}>{spaces.map((space) => <option key={space.id} value={space.id}>{space.name}</option>)}</select></label><label>Saldo inicial<div className="money-input"><span>S/</span><input inputMode="decimal" value={accountForm.initialBalance} onChange={(event) => { setAccountForm({ ...accountForm, initialBalance: event.target.value }); setFormError('') }} aria-invalid={Boolean(formError)} /></div><small className="field-help">Para una tarjeta con deuda, usa un importe negativo.</small></label>{accountForm.kind === 'credit-card' && <><label>Límite de crédito<div className="money-input"><span>S/</span><input inputMode="decimal" value={accountForm.creditLimit} onChange={(event) => setAccountForm({ ...accountForm, creditLimit: event.target.value })} placeholder="0.00"/></div></label><label>Día de cierre<input type="number" min="1" max="28" value={accountForm.closingDay} onChange={(event) => setAccountForm({ ...accountForm, closingDay: event.target.value })}/></label><label>Día de vencimiento<input type="number" min="1" max="28" value={accountForm.dueDay} onChange={(event) => setAccountForm({ ...accountForm, dueDay: event.target.value })}/></label><label>Pago mínimo (%)<input type="number" min="1" max="100" step="0.01" value={accountForm.minimumPaymentPercent} onChange={(event) => setAccountForm({ ...accountForm, minimumPaymentPercent: event.target.value })}/></label></>}</>}{drawer === 'account-rename' && <label>Espacio financiero<select value={accountForm.spaceId} onChange={(event) => { setAccountForm({ ...accountForm, spaceId: event.target.value }); setFormError('') }}><option value={accountForm.spaceId}>Mantener en el espacio actual</option>{spaces.filter((space) => space.id !== accountForm.spaceId).map((space) => <option key={space.id} value={space.id}>{space.name}</option>)}</select><small className="field-help">Selecciona otro espacio para mover la cuenta. Sus saldos e historial no cambiarán.</small></label>}{formError && <span className="field-error" role="alert">{formError}</span>}</div><div className="drawer-actions"><button type="button" className="secondary" onClick={requestCloseDrawer}>Cancelar</button><button type="submit" className="primary" disabled={!accountForm.name.trim() || (drawer === 'account-create' && !accountForm.spaceId)}>Guardar</button></div></form> : spaceDrawer ? <form onSubmit={submitSpace} noValidate><div className="form-body"><label>Nombre del espacio financiero<input autoFocus value={spaceForm.name} onChange={(event) => { setSpaceForm({ ...spaceForm, name: event.target.value }); setFormError('') }} aria-invalid={Boolean(formError)} /></label>{formError && <span className="field-error" role="alert">{formError}</span>}</div><div className="drawer-actions"><button type="button" className="secondary" onClick={closeDrawer}>Cancelar</button><button type="submit" className="primary" disabled={!spaceForm.name.trim()}>Guardar</button></div></form> : <form onSubmit={submitMovement} noValidate><div className="form-body"><label>Monto<div className="money-input"><span>S/</span><input autoFocus inputMode="decimal" value={movementForm.amount} onChange={(event) => { setMovementForm({ ...movementForm, amount: event.target.value }); setFormError('') }} placeholder="0.00" aria-invalid={Boolean(formError)} /></div></label><label>Cuenta<select value={movementForm.account} onChange={(event) => setMovementForm({ ...movementForm, account: event.target.value, installments: event.target.value === movementForm.account ? movementForm.installments : '1' })}>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>{drawer === 'expense' && selectedMovementAccount?.kind === 'credit-card' && <label>Cuotas<select value={movementForm.installments} onChange={(event) => setMovementForm({ ...movementForm, installments: event.target.value })}>{[1, 2, 3, 6, 9, 12, 18, 24, 36].map((count) => <option key={count} value={count}>{count} {count === 1 ? 'cuota' : 'cuotas'}</option>)}</select><small className="field-help">El gasto se registra hoy; las cuotas quedan visibles como recordatorio.</small></label>}{drawer === 'expense' && <label>Categoría<select value={movementForm.category} onChange={(event) => setMovementForm({ ...movementForm, category: event.target.value })}><option value="">Selecciona una categoría</option><option>Alimentación</option><option>Transporte</option><option>Hogar</option><option>Otros</option></select></label>}<label>Descripción <span className="optional">Opcional</span><input value={movementForm.description} onChange={(event) => setMovementForm({ ...movementForm, description: event.target.value })}/></label>{formError && <span className="field-error" role="alert">{formError}</span>}</div><div className="drawer-actions"><button type="button" className="secondary" onClick={closeDrawer}>Cancelar</button><button type="submit" className="primary" disabled={!movementForm.account}>Guardar</button></div></form>}
      </aside>}
    </>}
    {discardConfirmation && <div className="modal-overlay"><section className="discard-modal" role="dialog" aria-modal="true" aria-labelledby="discard-title"><h2 id="discard-title">¿Descartar cambios?</h2><p>Los datos escritos no se guardarán.</p><div><button className="secondary" onClick={() => setDiscardConfirmation(false)}>Seguir editando</button><button className="danger" onClick={closeDrawer}>Descartar</button></div></section></div>}
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>
}

createRoot(document.getElementById('root')).render(<App/>)

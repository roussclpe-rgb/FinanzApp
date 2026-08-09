import { useEffect, useState } from 'react'
import { Pencil, Plus, X } from 'lucide-react'
import { budgetCategoryDetails, projectMonthlyBudget } from '../domain/budgetProjection.js'

const currency = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' })
const currentMonth = () => new Date().toISOString().slice(0, 7)
const centsToInput = (cents) => cents ? (cents / 100).toFixed(2) : ''
const parseCents = (value) => /^\d+(?:\.\d{1,2})?$/.test(value.trim()) ? Math.round(Number(value) * 100) : null
const date = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium' })
const percent = (spent, budgeted) => budgeted > 0 ? Math.round((spent / budgeted) * 100) : 0

export function BudgetPage({ activeEntityId, budgets, categories = globalThis.__finanzAppExpenseCategories || [], accounts, spaces, movements, corrections, onSave, onAddCategory = globalThis.__finanzAppAddExpenseCategory }) {
  const [month, setMonth] = useState(currentMonth)
  const [form, setForm] = useState({})
  const [drawer, setDrawer] = useState(null)
  const [categoryName, setCategoryName] = useState('')
  const [message, setMessage] = useState('')
  const projection = activeEntityId === 'all' ? null : projectMonthlyBudget({ contextId: activeEntityId, month, budgets, categories, accounts, spaces, movements, corrections })
  const names = categories.map((category) => category.name || category)

  useEffect(() => {
    const budget = budgets.find((entry) => entry.contextId === activeEntityId && entry.month === month)
    setForm(Object.fromEntries(names.map((category) => [category, centsToInput(budget?.entries.find((entry) => entry.category === category)?.amountCents || 0)])))
    setDrawer(null); setMessage('')
  }, [activeEntityId, month, budgets, categories])

  if (activeEntityId === 'all') return <section className="content budget-page"><div className="page-heading"><h1>Presupuesto</h1></div><section className="empty-section"><h2>Selecciona un contexto</h2><p>Elige un contexto para crear o administrar su presupuesto mensual.</p></section></section>

  const save = async (event) => {
    event.preventDefault()
    const entries = []
    for (const category of names) {
      const raw = (form[category] || '').trim()
      if (!raw) continue
      const amountCents = parseCents(raw)
      if (amountCents === null) return setMessage('Ingresa montos válidos con hasta dos decimales.')
      entries.push({ category, amountCents })
    }
    const result = await onSave({ contextId: activeEntityId, month, entries })
    if (result.ok) { setDrawer(null); setMessage('') } else setMessage(result.message)
  }
  const addCategory = async (event) => {
    event.preventDefault()
    const result = await onAddCategory({ name: categoryName })
    if (result.ok) { setCategoryName(''); setDrawer('edit') } else setMessage(result.message)
  }
  const openDetail = (row) => setDrawer({ ...row, movements: budgetCategoryDetails({ contextId: activeEntityId, month, category: row.isUncategorized ? null : row.category, accounts, spaces, movements, corrections }) })
  const totals = projection.rows.filter((row) => !row.isUncategorized).reduce((total, row) => ({ budgeted: total.budgeted + row.budgetedCents, spent: total.spent + row.spentCents }), { budgeted: 0, spent: 0 })
  const used = percent(totals.spent, totals.budgeted)

  return <section className="content budget-page" aria-labelledby="page-title"><div className="page-heading budget-heading"><div><h1 id="page-title">Presupuesto</h1><p>Planifica y revisa los gastos reales del contexto seleccionado.</p></div><div className="budget-actions"><label className="budget-month">Mes<input type="month" value={month} onChange={(event) => setMonth(event.target.value)}/></label><button className="secondary" onClick={() => { setMessage(''); setDrawer('edit') }}><Pencil size={16}/>Editar presupuesto</button></div></div>
    <section className="investment-card budget-overview"><div className="investment-card-head"><div><h2>Resumen del mes</h2><span>{used}% utilizado</span></div><strong>{currency.format(totals.spent / 100)}</strong></div><div className="budget-metrics"><div><span>Presupuestado</span><strong>{currency.format(totals.budgeted / 100)}</strong></div><div><span>Gastado</span><strong>{currency.format(totals.spent / 100)}</strong></div><div><span>Disponible</span><strong>{currency.format((totals.budgeted - totals.spent) / 100)}</strong></div></div><div className="investment-progress"><div><span>Uso del presupuesto</span><span>{used}%</span></div><i><b style={{ width: `${Math.min(100, used)}%` }}/></i></div></section>
    <section className="budget-cards"><div className="budget-cards-head"><h2>Categorías</h2><button className="secondary" onClick={() => { setMessage(''); setDrawer('category') }}><Plus size={16}/>Agregar categoría</button></div>{projection.rows.map((row) => { const rowPercent = row.isUncategorized ? 0 : percent(row.spentCents, row.budgetedCents); return <article className="investment-card budget-category-card" key={row.category}><div className="investment-card-head"><div><h2>{row.category}</h2><span>{row.isUncategorized ? 'Gasto sin clasificar' : `${rowPercent}% utilizado`}</span></div><button className="secondary" onClick={() => openDetail(row)}>Ver detalle</button></div><div className="budget-metrics"><div><span>Presupuesto</span><strong>{row.budgetedCents === null ? '—' : currency.format(row.budgetedCents / 100)}</strong></div><div><span>Gastado</span><strong>{currency.format(row.spentCents / 100)}</strong></div><div><span>Disponible</span><strong>{row.availableCents === null ? '—' : currency.format(row.availableCents / 100)}</strong></div></div>{!row.isUncategorized && <div className="investment-progress"><div><span>Uso</span><span>{rowPercent}%</span></div><i><b style={{ width: `${Math.min(100, rowPercent)}%` }}/></i></div>}</article> })}</section>
    {drawer === 'edit' && <aside className="drawer budget-drawer" role="dialog" aria-modal="true"><div className="drawer-head"><h2>Editar presupuesto</h2><button className="icon-button" onClick={() => setDrawer(null)} aria-label="Cerrar"><X size={21}/></button></div><form onSubmit={save}><div className="form-body">{names.map((category) => <label key={category}>{category}<div className="money-input"><span>S/</span><input inputMode="decimal" placeholder="0.00" value={form[category] || ''} onChange={(event) => setForm({ ...form, [category]: event.target.value })}/></div></label>)}{message && <p className="field-error" role="status">{message}</p>}</div><div className="drawer-actions"><button type="button" className="secondary" onClick={() => setDrawer(null)}>Cancelar</button><button className="primary">Guardar presupuesto</button></div></form></aside>}
    {drawer === 'category' && <aside className="drawer budget-drawer" role="dialog" aria-modal="true"><div className="drawer-head"><h2>Agregar categoría</h2><button className="icon-button" onClick={() => setDrawer(null)} aria-label="Cerrar"><X size={21}/></button></div><form onSubmit={addCategory}><div className="form-body"><label>Nombre<input autoFocus value={categoryName} onChange={(event) => setCategoryName(event.target.value)}/></label>{message && <p className="field-error" role="status">{message}</p>}</div><div className="drawer-actions"><button type="button" className="secondary" onClick={() => setDrawer(null)}>Cancelar</button><button className="primary">Agregar categoría</button></div></form></aside>}
    {drawer && typeof drawer === 'object' && <aside className="drawer budget-detail" role="dialog" aria-modal="true" aria-labelledby="budget-detail-title"><div className="drawer-head"><h2 id="budget-detail-title">{drawer.category}</h2><button className="icon-button" onClick={() => setDrawer(null)} aria-label="Cerrar"><X size={21}/></button></div><div className="form-body budget-detail-list">{drawer.movements.length ? drawer.movements.map((movement) => <article key={movement.rootMovementId}><div><b>{movement.concept || 'Sin concepto'}</b><span>{date.format(new Date(movement.economicOccurredAt))} · {accounts.find((account) => account.id === movement.accountId)?.name || 'Cuenta no disponible'}</span></div><strong>{currency.format(movement.amount / 100)}</strong></article>) : <p>No hay movimientos para esta categoría.</p>}</div><div className="drawer-actions"><b>Total: {currency.format(drawer.spentCents / 100)}</b><button className="secondary" onClick={() => setDrawer(null)}>Cerrar</button></div></aside>}
  </section>
}

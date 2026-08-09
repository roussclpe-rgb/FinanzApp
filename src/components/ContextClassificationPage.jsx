import { useMemo, useState } from 'react'

const currency = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' })

export function ContextClassificationPage({ contexts, spaces, accounts, loans, investments, onAssignSpace, onAssignLoanDebtor, onAssignInvestment }) {
  const [selection, setSelection] = useState({})
  const [message, setMessage] = useState('')
  const activeContexts = contexts.filter((context) => !context.archivedAt)
  const rows = useMemo(() => {
    const spaceRows = spaces.filter((space) => !space.ownerEntityId).map((space) => {
      const linkedAccounts = accounts.filter((account) => account.spaceId === space.id)
      return { id: `space:${space.id}`, kind: 'Espacio', name: space.name, relation: `${linkedAccounts.length} cuenta(s), incluyendo ${linkedAccounts.filter((account) => account.kind === 'credit-card').length} tarjeta(s), sin contexto`, assign: (contextId) => onAssignSpace({ spaceId: space.id, ownerEntityId: contextId }) }
    })
    const loanRows = loans.filter((loan) => !loan.debtorEntityId).map((loan) => {
      const space = spaces.find((entry) => entry.id === loan.spaceId)
      return { id: `loan:${loan.id}`, kind: 'Préstamo', name: loan.debtorName || 'Deudor sin nombre', amount: loan.pendingAmount, relation: `Acreedor: ${space?.ownerEntityId ? space.name : 'sin contexto identificable'} · deudor sin contexto`, assign: (contextId) => onAssignLoanDebtor({ loanId: loan.id, debtorEntityId: contextId }) }
    })
    const investmentRows = investments.filter((investment) => !investment.ownerEntityId && !spaces.find((space) => space.id === investment.spaceId)?.ownerEntityId).map((investment) => ({ id: `investment:${investment.id}`, kind: 'Inversión', name: investment.name, relation: `Espacio administrativo sin contexto · ${investment.participants.length} participante(s) heredado(s)`, assign: (contextId) => onAssignInvestment({ investmentId: investment.id, ownerEntityId: contextId }) }))
    return [...spaceRows, ...loanRows, ...investmentRows]
  }, [accounts, investments, loans, onAssignInvestment, onAssignLoanDebtor, onAssignSpace, spaces])
  const assign = async (row) => {
    const contextId = selection[row.id]
    if (!contextId) return setMessage('Selecciona un contexto activo.')
    const result = await row.assign(contextId)
    if (!result.ok) setMessage(result.message)
    else setMessage('Contexto asignado. El registro ya no requiere clasificación.')
  }
  return <section className="content movements-page" aria-labelledby="page-title"><div className="page-heading"><h1 id="page-title">Por clasificar ({rows.length})</h1><p>Asigna manualmente solo los datos heredados que no tienen contexto suficiente. Esta acción no cambia saldos, importes ni historial.</p></div>{!rows.length ? <section className="empty-section"><h2>Todo tiene contexto</h2><p>No hay registros heredados pendientes de clasificación manual.</p></section> : <div className="movement-history">{rows.map((row) => <article className="movement-item" key={row.id}><div className="movement-copy"><b>{row.kind} · {row.name}</b><p>{row.relation}</p>{row.amount !== undefined && <strong>{currency.format(row.amount / 100)}</strong>}</div><div className="space-actions"><select value={selection[row.id] || ''} onChange={(event) => setSelection({ ...selection, [row.id]: event.target.value })}><option value="">Asignar a contexto</option>{activeContexts.map((context) => <option key={context.id} value={context.id}>{context.name}</option>)}</select><button className="primary" onClick={() => assign(row)}>Asignar</button></div></article>)}</div>}{message && <p className="field-error" role="status">{message}</p>}</section>
}

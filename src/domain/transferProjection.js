const order = (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id)
export const cloneTransferValues = (t) => ({ sourceAccountId: t.sourceAccountId, destinationAccountId: t.destinationAccountId, amount: t.amount, occurredAt: t.occurredAt, concept: t.concept?.trim() || '' })
export const compareTransferValues = (a, b) => [['sourceAccountId', 'Desde'], ['destinationAccountId', 'Hacia'], ['amount', 'Importe'], ['occurredAt', 'Fecha y hora'], ['concept', 'Concepto']].filter(([key]) => a[key] !== b[key]).map(([field, label]) => ({ field, label, from: a[field], to: b[field] }))

export function projectTransfers({ transfers = [], corrections = [] } = {}) {
  const byId = new Map(transfers.map((t) => [t.id, t]))
  const technical = new Set(corrections.flatMap((c) => [c.reversalTransferId, c.replacementTransferId]).filter(Boolean))
  const byRoot = new Map()
  for (const correction of corrections) byRoot.set(correction.rootTransferId, [...(byRoot.get(correction.rootTransferId) ?? []), correction])
  return transfers.filter((t) => !technical.has(t.id)).map((root) => {
    let current = root; let visible = cloneTransferValues(root); let voided = false
    const chain = (byRoot.get(root.id) ?? []).sort(order)
    for (const c of chain) {
      if (c.targetTransferId !== current.id) continue
      if (c.kind === 'descriptive') visible = { ...visible, concept: c.descriptiveChanges?.concept?.to?.trim() || '' }
      if (c.kind === 'financial') { const replacement = byId.get(c.replacementTransferId); if (replacement) { current = replacement; visible = cloneTransferValues(replacement) } }
      if (c.kind === 'void') voided = true
    }
    const last = chain.at(-1)
    return { ...current, ...visible, id: root.id, rootTransferId: root.id, currentTransferId: current.id, createdAt: root.createdAt, lastCorrectedAt: last?.createdAt ?? null, lastCorrectionId: last?.id ?? null, isCorrected: chain.length > 0, isVoided: voided }
  })
}

export function buildTransferTrace({ rootTransferId, transfers = [], corrections = [] } = {}) {
  const row = projectTransfers({ transfers, corrections }).find((t) => t.rootTransferId === rootTransferId)
  if (!row) return null
  const root = transfers.find((t) => t.id === rootTransferId)
  const chain = corrections.filter((c) => c.rootTransferId === rootTransferId).sort(order)
  return { root, values: cloneTransferValues(row), isVoided: row.isVoided, events: [{ kind: 'original', createdAt: root.createdAt, occurredAt: root.occurredAt, values: cloneTransferValues(root) }, ...chain.map((c) => ({ ...c, changes: c.kind === 'descriptive' ? c.descriptiveChanges : null }))] }
}

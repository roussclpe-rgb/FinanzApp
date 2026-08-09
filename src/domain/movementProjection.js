const correctionOrder = (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id)

const cloneEconomicValues = (movement) => ({
  type: movement.type,
  amount: movement.amount,
  accountId: movement.accountId,
  concept: movement.concept?.trim() || '',
  category: movement.type === 'expense' ? movement.category || null : null,
  installmentCount: movement.installmentCount || 1,
  beneficiaryPersonIds: movement.type === 'expense' ? movement.beneficiaryPersonIds || [] : [],
  responsibilityAllocations: movement.type === 'expense' ? movement.responsibilityAllocations || [] : [],
})

const normalizeValues = (values) => ({ ...values, category: values.type === 'expense' ? values.category || null : null })

const applyDescriptiveChanges = (values, changes = {}) => normalizeValues({
  ...values,
  ...(changes.concept ? { concept: changes.concept.to?.trim() || '' } : {}),
  ...(changes.category ? { category: changes.category.to || null } : {}),
})

const same = (left, right) => JSON.stringify(left) === JSON.stringify(right)
const compareEconomicValues = (before, after) => [
  ['type', 'Tipo'], ['amount', 'Monto'], ['accountId', 'Cuenta'], ['concept', 'Concepto'], ['category', 'Categoría'], ['installmentCount', 'Cuotas'],
  ['beneficiaryPersonIds', 'Para quién fue'], ['responsibilityAllocations', 'Responsabilidad'],
].filter(([key]) => !same(before[key], after[key])).map(([key, label]) => ({ field: key, label, from: before[key], to: after[key] }))

export function projectEconomicMovements({ movements = [], corrections = [] } = {}) {
  const movementById = new Map(movements.map((movement) => [movement.id, movement]))
  const reversalIds = new Set(corrections.map((correction) => correction.reversalMovementId).filter(Boolean))
  const replacementIds = new Set(corrections.map((correction) => correction.replacementMovementId).filter(Boolean))
  const correctionsByRoot = new Map()
  for (const correction of corrections) {
    const list = correctionsByRoot.get(correction.rootMovementId) ?? []
    list.push(correction)
    correctionsByRoot.set(correction.rootMovementId, list)
  }
  const roots = movements.filter((movement) => !reversalIds.has(movement.id) && !replacementIds.has(movement.id))

  return roots.map((root) => {
    const chain = (correctionsByRoot.get(root.id) ?? []).sort(correctionOrder)
    let currentMovement = root
    let visible = cloneEconomicValues(root)
    let voided = false
    for (const correction of chain) {
      if (correction.targetMovementId !== currentMovement.id) continue
      if (correction.kind === 'descriptive') visible = applyDescriptiveChanges(visible, correction.descriptiveChanges)
      if (correction.kind === 'financial' && correction.replacementMovementId) {
        const replacement = movementById.get(correction.replacementMovementId)
        if (replacement) { currentMovement = replacement; visible = cloneEconomicValues(replacement) }
      }
      if (correction.kind === 'void') voided = true
    }
    const lastCorrection = chain.at(-1)
    return {
      ...currentMovement,
      ...visible,
      id: root.id,
      rootMovementId: root.id,
      currentMovementId: currentMovement.id,
      createdAt: root.createdAt,
      economicOccurredAt: root.createdAt,
      lastCorrectedAt: lastCorrection?.createdAt ?? null,
      isCorrected: chain.length > 0,
      isVoided: voided,
    }
  })
}

export function buildMovementTrace({ rootMovementId, movements = [], corrections = [] } = {}) {
  const movementById = new Map(movements.map((movement) => [movement.id, movement]))
  const root = movementById.get(rootMovementId)
  if (!root) return null
  const chain = corrections.filter((correction) => correction.rootMovementId === rootMovementId).sort(correctionOrder)
  let currentMovement = root
  let visible = cloneEconomicValues(root)
  const events = [{ kind: 'original', createdAt: root.createdAt, values: visible }]
  for (const correction of chain) {
    if (correction.targetMovementId !== currentMovement.id) continue
    if (correction.kind === 'descriptive') {
      visible = applyDescriptiveChanges(visible, correction.descriptiveChanges)
      events.push({ kind: 'descriptive', createdAt: correction.createdAt, changes: correction.descriptiveChanges, reason: correction.reason || null })
    }
    if (correction.kind === 'financial') {
      const replacement = movementById.get(correction.replacementMovementId)
      if (!replacement) continue
      const nextValues = cloneEconomicValues(replacement)
      events.push({ kind: 'financial', createdAt: correction.createdAt, changes: compareEconomicValues(visible, nextValues), reason: correction.reason })
      currentMovement = replacement
      visible = nextValues
    }
    if (correction.kind === 'void') events.push({ kind: 'void', createdAt: correction.createdAt, reason: correction.reason })
  }
  return { root, events, values: visible, isVoided: chain.at(-1)?.kind === 'void' }
}

export { cloneEconomicValues, compareEconomicValues, normalizeValues }

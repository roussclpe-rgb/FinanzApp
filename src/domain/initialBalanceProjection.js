export class InitialBalanceIntegrityError extends Error {
  constructor(message) { super(message); this.name = 'InitialBalanceIntegrityError' }
}

const previousKey = (correction) => correction.previousCorrectionId ?? null

export function projectInitialBalance(account, corrections = []) {
  if (!account || !Number.isSafeInteger(account.initialBalance)) throw new InitialBalanceIntegrityError('El saldo inicial original no es válido.')
  const accountCorrections = corrections.filter((correction) => correction.accountId === account.id)
  const byPrevious = new Map()

  for (const correction of accountCorrections) {
    const key = previousKey(correction)
    if (byPrevious.has(key)) throw new InitialBalanceIntegrityError('La cadena de correcciones del saldo inicial está bifurcada.')
    byPrevious.set(key, correction)
  }

  let effectiveInitialBalanceCents = account.initialBalance
  let lastCorrectionId = null
  let lastCorrectedAt = null
  const orderedCorrections = []
  const visited = new Set()

  while (byPrevious.has(lastCorrectionId)) {
    const correction = byPrevious.get(lastCorrectionId)
    if (visited.has(correction.id)) throw new InitialBalanceIntegrityError('La cadena de correcciones del saldo inicial contiene un ciclo.')
    if (!Number.isSafeInteger(correction.fromAmount) || !Number.isSafeInteger(correction.toAmount)) throw new InitialBalanceIntegrityError('Una corrección del saldo inicial contiene un importe inválido.')
    if (correction.fromAmount !== effectiveInitialBalanceCents) throw new InitialBalanceIntegrityError('Una corrección no coincide con el saldo inicial vigente anterior.')
    visited.add(correction.id)
    orderedCorrections.push(correction)
    effectiveInitialBalanceCents = correction.toAmount
    lastCorrectionId = correction.id
    lastCorrectedAt = correction.createdAt
  }

  if (visited.size !== accountCorrections.length) throw new InitialBalanceIntegrityError('La cadena de correcciones del saldo inicial contiene relaciones huérfanas.')

  return { effectiveInitialBalanceCents, lastCorrectionId, lastCorrectedAt, orderedCorrections }
}

export const effectiveInitialBalanceCents = (account, corrections = []) => projectInitialBalance(account, corrections).effectiveInitialBalanceCents

export function buildInitialBalanceTrace(account, corrections = []) {
  const projection = projectInitialBalance(account, corrections)
  return {
    original: { amount: account.initialBalance, createdAt: account.createdAt },
    corrections: projection.orderedCorrections,
    effectiveInitialBalanceCents: projection.effectiveInitialBalanceCents,
    lastCorrectionId: projection.lastCorrectionId,
  }
}

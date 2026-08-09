import { AccountRepository } from '../data/accountRepository.js'
import { FinancialSpaceRepository } from '../data/financialSpaceRepository.js'
import { assertWritable, createId, FinanceStorageError, incrementDataRevision, publishBackupStatus, requestAsPromise, STORES, openFinanceDb } from '../data/financeDb.js'
import { MovementRepository } from '../data/movementRepository.js'
import { MonthlyBudgetRepository } from '../data/monthlyBudgetRepository.js'
import { ExpenseCategoryRepository } from '../data/expenseCategoryRepository.js'
import { PersonRepository } from '../data/personRepository.js'
import { PersonSettlementRepository } from '../data/personSettlementRepository.js'
import { InternalCompensationRepository } from '../data/internalCompensationRepository.js'
import { DailyClosingRepository } from '../data/dailyClosingRepository.js'
import { projectPersonBalances } from '../domain/personBalanceProjection.js'
import { accountBalanceCents, consolidatedBalanceCents, spaceSummaries } from '../domain/balanceCalculations.js'
import { projectInitialBalance } from '../domain/initialBalanceProjection.js'
import { cloneEconomicValues, compareEconomicValues, normalizeValues, projectEconomicMovements } from '../domain/movementProjection.js'
import { cloneTransferValues, compareTransferValues, projectTransfers } from '../domain/transferProjection.js'
import { pendingLoanAmount } from '../domain/loanRepaymentProjection.js'
import { creditCardClosingResponsibility } from '../domain/creditCardProjection.js'
import { projectInvestment, recoveryAllocations } from '../domain/investmentProjection.js'
import { projectAccountOwnership } from '../domain/accountOwnershipProjection.js'
import { DEFAULT_EXPENSE_CATEGORIES, categoryKey } from '../domain/expenseCategories.js'

const now = () => new Date().toISOString()
const normalizedSpaceName = (name) => name.trim().toLocaleLowerCase()
const INITIAL_FINANCE_SETUP_KEY = 'initial-finance-setup'
const DEFAULT_CONTEXTS = [{ id: 'chriss', name: 'Chriss', type: 'person' }, { id: 'ayrton', name: 'Ayrton', type: 'person' }, { id: 'dl8', name: 'DL8', type: 'business' }, { id: 'agua', name: 'Agua', type: 'business' }]
const completedFinanceWrite = () => { publishBackupStatus(); return getHomeFinanceData() }
const isArchived = (space) => Boolean(space?.archivedAt)

async function assertSpaceIsActive(spaceId) {
  const spaces = await FinancialSpaceRepository.list()
  const space = spaces.find((item) => item.id === spaceId)
  if (!space) throw new FinanceStorageError('El espacio financiero seleccionado ya no existe.')
  if (isArchived(space)) throw new FinanceStorageError('El espacio financiero estÃ¡ archivado.')
  return space
}

async function assertAccountsAreActive(accountIds) {
  const [accounts, spaces] = await Promise.all([AccountRepository.list(), FinancialSpaceRepository.list()])
  const spacesById = new Map(spaces.map((space) => [space.id, space]))
  for (const accountId of accountIds) {
    const account = accounts.find((item) => item.id === accountId)
    if (!account) throw new FinanceStorageError('Una cuenta seleccionada ya no existe.')
    if (isArchived(spacesById.get(account.spaceId))) throw new FinanceStorageError('No puedes registrar operaciones en un espacio archivado.')
  }
  return accounts
}

export async function initializeFinanceData() {
  const db = await openFinanceDb()
  try {
    const transaction = db.transaction([STORES.spaces, STORES.accounts, STORES.contexts, STORES.movements, STORES.corrections, STORES.initialBalanceCorrections, STORES.transfers, STORES.transferCorrections, STORES.loans, STORES.loanRepayments, STORES.expenseCategories, STORES.metadata, STORES.coordination], 'readwrite')
    const spaces = transaction.objectStore(STORES.spaces)
    const accounts = transaction.objectStore(STORES.accounts)
    const movements = transaction.objectStore(STORES.movements)
    const corrections = transaction.objectStore(STORES.corrections)
    const initialBalanceCorrections = transaction.objectStore(STORES.initialBalanceCorrections)
    const metadata = transaction.objectStore(STORES.metadata)
    const coordination = transaction.objectStore(STORES.coordination)
    await assertWritable(coordination)
    const contexts = transaction.objectStore(STORES.contexts)
    const expenseCategories = transaction.objectStore(STORES.expenseCategories)
    if ((await requestAsPromise(contexts.count(), 'No se pudieron validar los contextos.')) === 0) DEFAULT_CONTEXTS.forEach((context) => contexts.add({ ...context, archivedAt: null, createdAt: now(), updatedAt: now() }))
    if ((await requestAsPromise(expenseCategories.count(), 'No se pudieron validar las categorías.')) === 0) DEFAULT_EXPENSE_CATEGORIES.forEach((name) => expenseCategories.add({ id: createId(), name, createdAt: now() }))
    const setup = await requestAsPromise(metadata.get(INITIAL_FINANCE_SETUP_KEY), 'No se pudo validar la inicializaciÃ³n local.')
    if (!setup) {
      const entityCounts = await Promise.all([
        requestAsPromise(spaces.count(), 'No se pudieron validar los espacios financieros.'),
        requestAsPromise(accounts.count(), 'No se pudieron validar las cuentas.'),
        requestAsPromise(movements.count(), 'No se pudieron validar los movimientos.'),
        requestAsPromise(corrections.count(), 'No se pudieron validar las correcciones.'),
        requestAsPromise(initialBalanceCorrections.count(), 'No se pudieron validar las correcciones de saldo inicial.'),
        requestAsPromise(transaction.objectStore(STORES.transfers).count(), 'No se pudieron validar las transferencias.'),
        requestAsPromise(transaction.objectStore(STORES.transferCorrections).count(), 'No se pudieron validar las correcciones de transferencias.'),
        requestAsPromise(transaction.objectStore(STORES.loans).count(), 'No se pudieron validar los prÃ©stamos.'),
        requestAsPromise(transaction.objectStore(STORES.loanRepayments).count(), 'No se pudieron validar las devoluciones.'),
      ])
      const createdAt = now()
      if (entityCounts.every((count) => count === 0)) {
        const personal = { id: createId(), name: 'Personal', createdAt, updatedAt: createdAt }
        spaces.add(personal)
        accounts.add({ id: createId(), spaceId: personal.id, name: 'Cuenta principal', initialBalance: 0, createdAt, updatedAt: createdAt })
      }
      metadata.add({ key: INITIAL_FINANCE_SETUP_KEY, completedAt: createdAt })
      await incrementDataRevision(coordination)
    }
    await new Promise((resolve, reject) => {
      transaction.oncomplete = resolve
      transaction.onerror = () => reject(new FinanceStorageError('No se pudo inicializar la informaciÃ³n local.', transaction.error))
      transaction.onabort = () => reject(new FinanceStorageError('Se cancelÃ³ la inicializaciÃ³n local.', transaction.error))
    })
  } finally { db.close() }
}

export async function getHomeFinanceData() {
  await initializeFinanceData()
  const db = await openFinanceDb()
  try {
    const transaction = db.transaction([STORES.spaces, STORES.accounts, STORES.persons, STORES.contexts, STORES.settlements, STORES.compensations, STORES.dailyClosings, STORES.movements, STORES.corrections, STORES.initialBalanceCorrections, STORES.transfers, STORES.transferCorrections, STORES.loans, STORES.loanRepayments, STORES.investments, STORES.investmentRecoveries, STORES.ownershipEntries, STORES.monthlyBudgets, STORES.expenseCategories], 'readonly')
    const [spaces, accounts, persons, contexts, settlements, compensations, dailyClosings, movements, corrections, initialBalanceCorrections, transfers, transferCorrections, loans, loanRepayments, investments, investmentRecoveries, ownershipEntries, monthlyBudgets, expenseCategories] = await Promise.all([
      requestAsPromise(transaction.objectStore(STORES.spaces).getAll(), 'No se pudieron leer los espacios financieros.'),
      requestAsPromise(transaction.objectStore(STORES.accounts).getAll(), 'No se pudieron leer las cuentas.'),
      requestAsPromise(transaction.objectStore(STORES.persons).getAll(), 'No se pudieron leer las personas.'),
      requestAsPromise(transaction.objectStore(STORES.contexts).getAll(), 'No se pudieron leer los contextos.'),
      requestAsPromise(transaction.objectStore(STORES.settlements).getAll(), 'No se pudieron leer las liquidaciones.'),
      requestAsPromise(transaction.objectStore(STORES.compensations).getAll(), 'No se pudieron leer las reposiciones pendientes.'),
      requestAsPromise(transaction.objectStore(STORES.dailyClosings).getAll(), 'No se pudieron leer los cierres.'),
      requestAsPromise(transaction.objectStore(STORES.movements).getAll(), 'No se pudieron leer los movimientos.'),
      requestAsPromise(transaction.objectStore(STORES.corrections).getAll(), 'No se pudieron leer las correcciones.'),
      requestAsPromise(transaction.objectStore(STORES.initialBalanceCorrections).getAll(), 'No se pudieron leer las correcciones de saldo inicial.'),
      requestAsPromise(transaction.objectStore(STORES.transfers).getAll(), 'No se pudieron leer las transferencias.'),
      requestAsPromise(transaction.objectStore(STORES.transferCorrections).getAll(), 'No se pudieron leer las correcciones de transferencias.'),
      requestAsPromise(transaction.objectStore(STORES.loans).getAll(), 'No se pudieron leer los prÃ©stamos.'),
      requestAsPromise(transaction.objectStore(STORES.loanRepayments).getAll(), 'No se pudieron leer las devoluciones.'),
      requestAsPromise(transaction.objectStore(STORES.investments).getAll(), 'No se pudieron leer las inversiones.'),
      requestAsPromise(transaction.objectStore(STORES.investmentRecoveries).getAll(), 'No se pudieron leer las recuperaciones de inversiones.'),
      requestAsPromise(transaction.objectStore(STORES.ownershipEntries).getAll(), 'No se pudieron leer las atribuciones de propiedad.'),
      requestAsPromise(transaction.objectStore(STORES.monthlyBudgets).getAll(), 'No se pudieron leer los presupuestos.'),
      requestAsPromise(transaction.objectStore(STORES.expenseCategories).getAll(), 'No se pudieron leer las categorías.'),
    ])
    const derivedOwnershipEntries = investmentRecoveries.filter((recovery) => !recovery.cancelledAt).flatMap((recovery) => [...(recovery.capitalAllocations || []), ...(recovery.profitAllocations || [])].map((allocation, index) => ({ id: `investment-recovery:${recovery.id}:${index}:${allocation.personId}`, accountId: recovery.destinationAccountId, personId: allocation.personId, amount: allocation.amountCents, sourceType: 'investment-recovery', sourceId: recovery.id, date: recovery.date, createdAt: recovery.createdAt })))
    return { spaces, accounts, persons, contexts, settlements, compensations, dailyClosings, movements, corrections, initialBalanceCorrections, transfers, transferCorrections, loans, loanRepayments, investments, investmentRecoveries, ownershipEntries: [...ownershipEntries, ...derivedOwnershipEntries], monthlyBudgets, expenseCategories, spaceSummaries: spaceSummaries(spaces, accounts, movements, initialBalanceCorrections, transfers, loans, loanRepayments, settlements, compensations, investments, investmentRecoveries), balanceCents: consolidatedBalanceCents(spaces, accounts, movements, initialBalanceCorrections, transfers, loans, loanRepayments, settlements, compensations, investments, investmentRecoveries) }
  } finally { db.close() }
}

export async function confirmDailyClosing({ date, snapshots }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Array.isArray(snapshots) || !snapshots.length || snapshots.some((s) => !s.accountId || !Number.isSafeInteger(s.calculatedCents) || !Number.isSafeInteger(s.actualCents) || s.actualCents !== s.calculatedCents)) throw new FinanceStorageError('Todos los saldos deben coincidir para confirmar el dÃ­a.')
  await DailyClosingRepository.create({ id: createId(), date, status: 'reconciled', snapshots: snapshots.map((s) => ({ ...s, differenceCents: s.actualCents - s.calculatedCents })), closedAt: now(), createdAt: now() })
  return completedFinanceWrite()
}

export async function createAccount({ spaceId, name, initialBalanceCents, kind = 'standard', creditLimitCents = null, closingDay = null, dueDay = null, minimumPaymentPercent = null, ownerPersonId = null }) {
  const normalizedName = name.trim()
  if (!normalizedName) throw new FinanceStorageError('Ingresa un nombre para la cuenta.')
  if (!Number.isSafeInteger(initialBalanceCents)) throw new FinanceStorageError('Ingresa un saldo inicial vÃ¡lido, con hasta dos decimales.')
  if (!['standard', 'credit-card'].includes(kind)) throw new FinanceStorageError('El tipo de cuenta no es vÃ¡lido.')
  if (kind === 'credit-card' && (!Number.isSafeInteger(creditLimitCents) || creditLimitCents <= 0 || !Number.isInteger(closingDay) || closingDay < 1 || closingDay > 28 || !Number.isInteger(dueDay) || dueDay < 1 || dueDay > 28 || typeof minimumPaymentPercent !== 'number' || minimumPaymentPercent <= 0 || minimumPaymentPercent > 100)) throw new FinanceStorageError('Completa los datos de la tarjeta de crÃ©dito.')
  await assertSpaceIsActive(spaceId)
  if (ownerPersonId) { const persons = await PersonRepository.list(); if (!persons.some((person) => person.id === ownerPersonId)) throw new FinanceStorageError('La persona propietaria ya no existe.') }
  const createdAt = now()
  await AccountRepository.create({ id: createId(), spaceId, name: normalizedName, initialBalance: initialBalanceCents, kind, ...(ownerPersonId ? { ownerPersonId } : {}), ...(kind === 'credit-card' ? { creditLimitCents, closingDay, dueDay, minimumPaymentPercent } : {}), createdAt, updatedAt: createdAt })
  return completedFinanceWrite()
}

export async function createFinancialSpace({ name, ownerEntityId = null }) {
  const normalizedName = name.trim()
  if (!normalizedName) throw new FinanceStorageError('Ingresa un nombre para el espacio financiero.')
  const spaces = await FinancialSpaceRepository.list()
  if (spaces.some((space) => normalizedSpaceName(space.name) === normalizedSpaceName(normalizedName))) throw new FinanceStorageError('Ya existe un espacio financiero con ese nombre.')
  if (ownerEntityId) {
    const db = await openFinanceDb()
    try {
      const contexts = await requestAsPromise(db.transaction(STORES.contexts, 'readonly').objectStore(STORES.contexts).getAll(), 'No se pudieron validar los contextos.')
      if (!contexts.some((context) => context.id === ownerEntityId && !context.archivedAt)) throw new FinanceStorageError('El contexto propietario ya no está disponible.')
    } finally { db.close() }
  }
  const createdAt = now()
  await FinancialSpaceRepository.create({ id: createId(), name: normalizedName, ...(ownerEntityId ? { ownerEntityId } : {}), createdAt, updatedAt: createdAt })
  return completedFinanceWrite()
}

export async function registerLoan({ spaceId, debtorName, debtorEntityId = null, originalAmountCents, pendingAmountCents, loanedAt, type, originAccountId = null, note = '' }) {
  const debtor = debtorName?.trim() || ''
  if (!debtor) throw new FinanceStorageError('Ingresa el nombre de la persona o entidad deudora.')
  if (!['new', 'old'].includes(type)) throw new FinanceStorageError('El tipo de prÃ©stamo no es vÃ¡lido.')
  if (!Number.isSafeInteger(originalAmountCents) || originalAmountCents <= 0) throw new FinanceStorageError('El importe original debe ser mayor que cero.')
  if (!Number.isSafeInteger(pendingAmountCents) || pendingAmountCents < 0 || pendingAmountCents > originalAmountCents) throw new FinanceStorageError('El saldo pendiente debe estar entre cero y el importe original.')
  if (!validOccurredAt(loanedAt)) throw new FinanceStorageError('Ingresa una fecha vÃ¡lida para el prÃ©stamo.')
  const db = await openFinanceDb()
  try {
    const transaction = db.transaction([STORES.spaces, STORES.accounts, STORES.contexts, STORES.loans, STORES.coordination], 'readwrite')
    try {
      const coordination = transaction.objectStore(STORES.coordination)
      await assertWritable(coordination)
      const [space, origin, debtorContext] = await Promise.all([
        requestAsPromise(transaction.objectStore(STORES.spaces).get(spaceId), 'No se pudo validar el espacio financiero.'),
        originAccountId ? requestAsPromise(transaction.objectStore(STORES.accounts).get(originAccountId), 'No se pudo validar la cuenta de origen.') : Promise.resolve(null),
        debtorEntityId ? requestAsPromise(transaction.objectStore(STORES.contexts).get(debtorEntityId), 'No se pudo validar el contexto deudor.') : Promise.resolve(null),
      ])
      if (!space) throw new FinanceStorageError('El espacio financiero seleccionado ya no existe.')
      if (isArchived(space)) throw new FinanceStorageError('No puedes crear prÃ©stamos en un espacio archivado.')
      if (type === 'new' && (!origin || origin.spaceId !== spaceId)) throw new FinanceStorageError('La cuenta de origen debe estar activa y pertenecer al espacio seleccionado.')
      if (type === 'new' && isArchived(space)) throw new FinanceStorageError('No puedes usar una cuenta de un espacio archivado.')
      if (type === 'old' && origin && origin.spaceId !== spaceId) throw new FinanceStorageError('La cuenta referencial debe pertenecer al espacio seleccionado.')
      if (debtorEntityId && (!debtorContext || debtorContext.archivedAt)) throw new FinanceStorageError('El contexto deudor ya no está disponible.')
      transaction.objectStore(STORES.loans).add({ id: createId(), spaceId, debtorName: debtor, ...(debtorEntityId ? { debtorEntityId } : {}), originalAmount: originalAmountCents, pendingAmount: type === 'new' ? originalAmountCents : pendingAmountCents, loanedAt, type, ...(originAccountId ? { originAccountId } : {}), note: note.trim(), createdAt: now() })
      await incrementDataRevision(coordination)
      await new Promise((resolve, reject) => { transaction.oncomplete = resolve; transaction.onerror = () => reject(new FinanceStorageError('No se pudo registrar el prÃ©stamo.', transaction.error)); transaction.onabort = () => reject(new FinanceStorageError('Se cancelÃ³ el prÃ©stamo.', transaction.error)) })
    } catch (error) { try { transaction.abort() } catch {} throw error }
  } finally { db.close() }
  return completedFinanceWrite()
}

export async function registerLoanRepayment({ loanId, amountCents, receivingAccountId, receivedAt, note = '' }) {
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) throw new FinanceStorageError('El importe de la devoluciÃ³n debe ser mayor que cero.')
  if (!validOccurredAt(receivedAt)) throw new FinanceStorageError('Ingresa una fecha vÃ¡lida para la devoluciÃ³n.')
  const db = await openFinanceDb()
  try {
    const transaction = db.transaction([STORES.loans, STORES.loanRepayments, STORES.accounts, STORES.spaces, STORES.coordination], 'readwrite')
    try {
      const coordination = transaction.objectStore(STORES.coordination); await assertWritable(coordination)
      const [loan, repayments, account, spaces] = await Promise.all([
        requestAsPromise(transaction.objectStore(STORES.loans).get(loanId), 'No se pudo validar el prÃ©stamo.'),
        requestAsPromise(transaction.objectStore(STORES.loanRepayments).index('loanId').getAll(loanId), 'No se pudieron validar las devoluciones.'),
        requestAsPromise(transaction.objectStore(STORES.accounts).get(receivingAccountId), 'No se pudo validar la cuenta receptora.'),
        requestAsPromise(transaction.objectStore(STORES.spaces).getAll(), 'No se pudieron validar los espacios.'),
      ])
      if (!loan || loan.voidedAt) throw new FinanceStorageError('El prÃ©stamo ya no admite devoluciones.')
      const space = spaces.find((item) => item.id === loan.spaceId)
      if (!space || isArchived(space)) throw new FinanceStorageError('El espacio del prÃ©stamo estÃ¡ archivado.')
      if (!account || account.spaceId !== loan.spaceId || isArchived(spaces.find((item) => item.id === account.spaceId))) throw new FinanceStorageError('La cuenta receptora debe estar activa y pertenecer al espacio actual del prÃ©stamo.')
      const pending = pendingLoanAmount(loan, repayments)
      if (amountCents > pending) throw new FinanceStorageError('La devoluciÃ³n no puede superar el saldo pendiente.')
      transaction.objectStore(STORES.loanRepayments).add({ id: createId(), loanId, amount: amountCents, receivingAccountId, receivedAt, note: note.trim(), createdAt: now() })
      await incrementDataRevision(coordination)
      await new Promise((resolve, reject) => { transaction.oncomplete = resolve; transaction.onerror = () => reject(new FinanceStorageError('No se pudo registrar la devoluciÃ³n.', transaction.error)); transaction.onabort = () => reject(new FinanceStorageError('Se cancelÃ³ la devoluciÃ³n.', transaction.error)) })
    } catch (error) { try { transaction.abort() } catch {} throw error }
  } finally { db.close() }
  return completedFinanceWrite()
}

export async function voidLoanRepayment({ repaymentId }) {
  const db = await openFinanceDb()
  try {
    const transaction = db.transaction([STORES.loanRepayments, STORES.loans, STORES.spaces, STORES.coordination], 'readwrite')
    try {
      const coordination = transaction.objectStore(STORES.coordination); await assertWritable(coordination)
      const repayment = await requestAsPromise(transaction.objectStore(STORES.loanRepayments).get(repaymentId), 'No se pudo validar la devoluciÃ³n.')
      if (!repayment) throw new FinanceStorageError('La devoluciÃ³n ya no existe.')
      if (repayment.voidedAt) throw new FinanceStorageError('La devoluciÃ³n ya fue anulada.')
      const loan = await requestAsPromise(transaction.objectStore(STORES.loans).get(repayment.loanId), 'No se pudo validar el prÃ©stamo.')
      const space = loan && await requestAsPromise(transaction.objectStore(STORES.spaces).get(loan.spaceId), 'No se pudo validar el espacio.')
      if (!loan || !space || isArchived(space)) throw new FinanceStorageError('No puedes modificar una devoluciÃ³n de un espacio archivado.')
      transaction.objectStore(STORES.loanRepayments).put({ ...repayment, voidedAt: now() })
      await incrementDataRevision(coordination)
      await new Promise((resolve, reject) => { transaction.oncomplete = resolve; transaction.onerror = () => reject(new FinanceStorageError('No se pudo anular la devoluciÃ³n.', transaction.error)); transaction.onabort = () => reject(new FinanceStorageError('Se cancelÃ³ la anulaciÃ³n.', transaction.error)) })
    } catch (error) { try { transaction.abort() } catch {} throw error }
  } finally { db.close() }
  return completedFinanceWrite()
}

export async function updateLoan({ loanId, debtorName, note, loanedAt, originalAmountCents, pendingAmountCents }) {
  const db = await openFinanceDb()
  try {
    const transaction = db.transaction([STORES.loans, STORES.loanRepayments, STORES.spaces, STORES.coordination], 'readwrite')
    try {
      const coordination = transaction.objectStore(STORES.coordination); await assertWritable(coordination)
      const loan = await requestAsPromise(transaction.objectStore(STORES.loans).get(loanId), 'No se pudo validar el prÃ©stamo.')
      const repayments = loan && await requestAsPromise(transaction.objectStore(STORES.loanRepayments).index('loanId').getAll(loanId), 'No se pudieron validar las devoluciones.')
      const space = loan && await requestAsPromise(transaction.objectStore(STORES.spaces).get(loan.spaceId), 'No se pudo validar el espacio.')
      if (!loan || loan.voidedAt || !space || isArchived(space)) throw new FinanceStorageError('El prÃ©stamo no se puede editar.')
      const next = { ...loan, debtorName: debtorName?.trim() || loan.debtorName, note: note?.trim() ?? loan.note, loanedAt: loanedAt ?? loan.loanedAt }
      if (!validOccurredAt(next.loanedAt)) throw new FinanceStorageError('Ingresa una fecha vÃ¡lida.')
      const hasRepayments = repayments.some((repayment) => !repayment.voidedAt)
      if (originalAmountCents !== undefined || pendingAmountCents !== undefined) {
        if (loan.type === 'new' || hasRepayments) throw new FinanceStorageError('Los importes financieros no se pueden modificar despuÃ©s de generar historial.')
        if (!Number.isSafeInteger(originalAmountCents) || originalAmountCents <= 0 || !Number.isSafeInteger(pendingAmountCents) || pendingAmountCents < 0 || pendingAmountCents > originalAmountCents) throw new FinanceStorageError('Los importes no son vÃ¡lidos.')
        next.originalAmount = originalAmountCents; next.pendingAmount = pendingAmountCents
      }
      transaction.objectStore(STORES.loans).put(next); await incrementDataRevision(coordination)
      await new Promise((resolve, reject) => { transaction.oncomplete = resolve; transaction.onerror = () => reject(new FinanceStorageError('No se pudo editar el prÃ©stamo.', transaction.error)); transaction.onabort = () => reject(new FinanceStorageError('Se cancelÃ³ la ediciÃ³n.', transaction.error)) })
    } catch (error) { try { transaction.abort() } catch {} throw error }
  } finally { db.close() }
  return completedFinanceWrite()
}

export async function moveLoan({ loanId, spaceId }) {
  const [loans, spaces] = await Promise.all([requestLoanList(), FinancialSpaceRepository.list()])
  const loan = loans.find((item) => item.id === loanId), destination = spaces.find((item) => item.id === spaceId)
  if (!loan) throw new FinanceStorageError('El prÃ©stamo ya no existe.')
  if (!destination || isArchived(destination)) throw new FinanceStorageError('El espacio destino debe estar activo.')
  if (loan.spaceId === spaceId) throw new FinanceStorageError('El prÃ©stamo ya pertenece a ese espacio.')
  const db = await openFinanceDb(); try { const tx = db.transaction([STORES.loans, STORES.coordination], 'readwrite'); await assertWritable(tx.objectStore(STORES.coordination)); tx.objectStore(STORES.loans).put({ ...loan, spaceId }); await incrementDataRevision(tx.objectStore(STORES.coordination)); await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(new FinanceStorageError('No se pudo mover el prÃ©stamo.', tx.error)); tx.onabort = () => reject(new FinanceStorageError('Se cancelÃ³ el traslado.', tx.error)) }) } finally { db.close() }
  return completedFinanceWrite()
}

async function requestLoanList() { const db = await openFinanceDb(); try { return await requestAsPromise(db.transaction(STORES.loans, 'readonly').objectStore(STORES.loans).getAll(), 'No se pudieron leer los prÃ©stamos.') } finally { db.close() } }

export async function deleteLoan({ loanId }) {
  const db = await openFinanceDb(); try { const tx = db.transaction([STORES.loans, STORES.loanRepayments, STORES.coordination], 'readwrite'); await assertWritable(tx.objectStore(STORES.coordination)); const [loan, repayments] = await Promise.all([requestAsPromise(tx.objectStore(STORES.loans).get(loanId), 'No se pudo validar el prÃ©stamo.'), requestAsPromise(tx.objectStore(STORES.loanRepayments).index('loanId').getAll(loanId), 'No se pudieron validar las devoluciones.')]); if (!loan) throw new FinanceStorageError('El prÃ©stamo ya no existe.'); if (loan.type === 'new' || repayments.length) throw new FinanceStorageError('Este prÃ©stamo conserva historial y no puede eliminarse.'); tx.objectStore(STORES.loans).delete(loanId); await incrementDataRevision(tx.objectStore(STORES.coordination)); await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(new FinanceStorageError('No se pudo eliminar el prÃ©stamo.', tx.error)); tx.onabort = () => reject(new FinanceStorageError('Se cancelÃ³ la eliminaciÃ³n.', tx.error)) }) } finally { db.close() }
  return completedFinanceWrite()
}

export async function voidLoan({ loanId }) {
  const db = await openFinanceDb(); try { const tx = db.transaction([STORES.loans, STORES.loanRepayments, STORES.coordination], 'readwrite'); await assertWritable(tx.objectStore(STORES.coordination)); const [loan, repayments] = await Promise.all([requestAsPromise(tx.objectStore(STORES.loans).get(loanId), 'No se pudo validar el prÃ©stamo.'), requestAsPromise(tx.objectStore(STORES.loanRepayments).index('loanId').getAll(loanId), 'No se pudieron validar las devoluciones.')]); if (!loan) throw new FinanceStorageError('El prÃ©stamo ya no existe.'); if (loan.type === 'new' || repayments.length) throw new FinanceStorageError('Por seguridad, este prÃ©stamo con historial financiero no se puede anular automÃ¡ticamente.'); tx.objectStore(STORES.loans).put({ ...loan, voidedAt: now() }); await incrementDataRevision(tx.objectStore(STORES.coordination)); await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(new FinanceStorageError('No se pudo anular el prÃ©stamo.', tx.error)); tx.onabort = () => reject(new FinanceStorageError('Se cancelÃ³ la anulaciÃ³n.', tx.error)) }) } finally { db.close() }
  return completedFinanceWrite()
}

const validateParticipants = (participants) => {
  if (!Array.isArray(participants) || !participants.length || new Set(participants.map((p) => p.personId)).size !== participants.length || participants.some((p) => !p.personId || !Number.isSafeInteger(p.contributedAmount) || p.contributedAmount <= 0 || !Number.isSafeInteger(p.profitSharePercentage) || p.profitSharePercentage < 0)) throw new FinanceStorageError('Los participantes de la inversiÃ³n no son vÃ¡lidos.')
  if (participants.reduce((sum, p) => sum + p.profitSharePercentage, 0) !== 10000) throw new FinanceStorageError('El reparto de ganancias debe sumar exactamente 100%.')
}

export async function registerInvestment({ spaceId, name, date, note = '', type, participants, historicalCapitalRecoveredCents = 0, historicalProfitCents = 0 }) {
  const normalized = name?.trim() || ''
  if (!normalized || !['new', 'old'].includes(type) || !validOccurredAt(date)) throw new FinanceStorageError('Completa los datos de la inversiÃ³n.')
  validateParticipants(participants)
  if (!Number.isSafeInteger(historicalCapitalRecoveredCents) || historicalCapitalRecoveredCents < 0 || !Number.isSafeInteger(historicalProfitCents) || historicalProfitCents < 0) throw new FinanceStorageError('Los importes histÃ³ricos no son vÃ¡lidos.')
  const db = await openFinanceDb(); try { const tx = db.transaction([STORES.spaces, STORES.accounts, STORES.persons, STORES.investments, STORES.coordination], 'readwrite'); await assertWritable(tx.objectStore(STORES.coordination)); const [space, accounts, persons] = await Promise.all([requestAsPromise(tx.objectStore(STORES.spaces).get(spaceId), 'No se pudo validar el espacio.'), requestAsPromise(tx.objectStore(STORES.accounts).getAll(), 'No se pudieron validar las cuentas.'), requestAsPromise(tx.objectStore(STORES.persons).getAll(), 'No se pudieron validar las personas.')]); if (!space || isArchived(space)) throw new FinanceStorageError('El espacio seleccionado no estÃ¡ activo.'); if (participants.some((p) => !persons.some((person) => person.id === p.personId))) throw new FinanceStorageError('Una persona participante ya no existe.'); if (type === 'new' && participants.some((p) => !p.originAccountId || !accounts.some((a) => a.id === p.originAccountId))) throw new FinanceStorageError('Cada aporte nuevo debe indicar una cuenta de origen.'); tx.objectStore(STORES.investments).add({ id: createId(), spaceId, name: normalized, date, note: note.trim(), type, participants, historicalCapitalRecoveredCents, historicalProfitCents, createdAt: now() }); await incrementDataRevision(tx.objectStore(STORES.coordination)); await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(new FinanceStorageError('No se pudo registrar la inversiÃ³n.', tx.error)); tx.onabort = () => reject(new FinanceStorageError('Se cancelÃ³ la inversiÃ³n.', tx.error)) }) } finally { db.close() }
  return completedFinanceWrite()
}

export async function registerInvestmentRecovery({ investmentId, date, amountCents, capitalAmountCents = null, profitAmountCents = null, destinationAccountId, alreadyRegisteredInAccount = false, note = '' }) {
  if (!validOccurredAt(date) || !Number.isSafeInteger(amountCents) || amountCents <= 0) throw new FinanceStorageError('La recuperaciÃ³n no es vÃ¡lida.')
  const db = await openFinanceDb();
  try { const tx = db.transaction([STORES.investments, STORES.investmentRecoveries, STORES.accounts, STORES.spaces, STORES.coordination], 'readwrite');
  await assertWritable(tx.objectStore(STORES.coordination));
  const [investment, recoveries, account] = await Promise.all([requestAsPromise(tx.objectStore(STORES.investments).get(investmentId), 'No se pudo validar la inversiÃ³n.'), requestAsPromise(tx.objectStore(STORES.investmentRecoveries).index('investmentId').getAll(investmentId), 'No se pudieron validar las recuperaciones.'), requestAsPromise(tx.objectStore(STORES.accounts).get(destinationAccountId), 'No se pudo validar la cuenta receptora.')]);
  if (!investment || investment.closedAt || investment.archivedAt || !account) throw new FinanceStorageError('La inversiÃ³n no admite recuperaciones.');
  if (alreadyRegisteredInAccount && investment.type !== 'old') throw new FinanceStorageError('Solo las inversiones antiguas pueden registrar dinero ya existente.');
  const projected = projectInvestment(investment, recoveries);
  const capitalAmount = capitalAmountCents ?? Math.min(amountCents, projected.capitalPendingCents), profitAmount = profitAmountCents ?? amountCents - capitalAmount;
  if (!Number.isSafeInteger(capitalAmount) || !Number.isSafeInteger(profitAmount) || capitalAmount < 0 || profitAmount < 0 || capitalAmount + profitAmount !== amountCents || capitalAmount > projected.capitalPendingCents) throw new FinanceStorageError('La separaciÃ³n entre capital y ganancia no es vÃ¡lida.');
  const recovery = { id: createId(), investmentId, date, amount: amountCents, capitalAmount, profitAmount, destinationAccountId, note: note.trim(), createdAt: now() };
  recovery.alreadyRegisteredInAccount = alreadyRegisteredInAccount;
  const allocations = recoveryAllocations(investment, recovery, recoveries);
  tx.objectStore(STORES.investmentRecoveries).add({ ...recovery, capitalAllocations: allocations.capitalAllocations, profitAllocations: allocations.profitAllocations });
  await incrementDataRevision(tx.objectStore(STORES.coordination));
  await new Promise((resolve, reject) => { tx.oncomplete = resolve;
  tx.onerror = () => reject(new FinanceStorageError('No se pudo registrar la recuperaciÃ³n.', tx.error));
  tx.onabort = () => reject(new FinanceStorageError('Se cancelÃ³ la recuperaciÃ³n.', tx.error)) }) } finally { db.close() }
  return completedFinanceWrite()
}

export async function cancelInvestmentRecovery({ recoveryId }) { const db = await openFinanceDb(); try { const tx = db.transaction([STORES.investmentRecoveries, STORES.investments, STORES.coordination], 'readwrite'); await assertWritable(tx.objectStore(STORES.coordination)); const recovery = await requestAsPromise(tx.objectStore(STORES.investmentRecoveries).get(recoveryId), 'No se pudo validar la recuperaciÃ³n.'); if (!recovery || recovery.cancelledAt) throw new FinanceStorageError('La recuperaciÃ³n ya fue anulada.'); const investment = await requestAsPromise(tx.objectStore(STORES.investments).get(recovery.investmentId), 'No se pudo validar la inversiÃ³n.'); if (!investment || investment.archivedAt) throw new FinanceStorageError('No se puede anular esta recuperaciÃ³n.'); tx.objectStore(STORES.investmentRecoveries).put({ ...recovery, cancelledAt: now() }); await incrementDataRevision(tx.objectStore(STORES.coordination)); await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(new FinanceStorageError('No se pudo anular la recuperaciÃ³n.', tx.error)); tx.onabort = () => reject(new FinanceStorageError('Se cancelÃ³ la anulaciÃ³n.', tx.error)) }) } finally { db.close() }; return completedFinanceWrite() }
export async function closeInvestment({ investmentId }) { const db = await openFinanceDb(); try { const tx = db.transaction([STORES.investments, STORES.coordination], 'readwrite'); await assertWritable(tx.objectStore(STORES.coordination)); const investment = await requestAsPromise(tx.objectStore(STORES.investments).get(investmentId), 'No se pudo validar la inversiÃ³n.'); if (!investment || investment.closedAt || investment.archivedAt) throw new FinanceStorageError('La inversiÃ³n no se puede cerrar.'); tx.objectStore(STORES.investments).put({ ...investment, closedAt: now() }); await incrementDataRevision(tx.objectStore(STORES.coordination)); await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = reject; tx.onabort = reject }) } finally { db.close() }; return completedFinanceWrite() }
export async function moveInvestment({ investmentId, spaceId }) { const db = await openFinanceDb(); try { const tx = db.transaction([STORES.investments, STORES.spaces, STORES.coordination], 'readwrite'); await assertWritable(tx.objectStore(STORES.coordination)); const [investment, space] = await Promise.all([requestAsPromise(tx.objectStore(STORES.investments).get(investmentId), 'No se pudo validar la inversiÃ³n.'), requestAsPromise(tx.objectStore(STORES.spaces).get(spaceId), 'No se pudo validar el espacio.')]); if (!investment || !space || isArchived(space) || investment.spaceId === spaceId) throw new FinanceStorageError('No se puede mover la inversiÃ³n.'); tx.objectStore(STORES.investments).put({ ...investment, spaceId }); await incrementDataRevision(tx.objectStore(STORES.coordination)); await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = reject; tx.onabort = reject }) } finally { db.close() }; return completedFinanceWrite() }

export async function updateInvestment({ investmentId, name, date, note, profitSharePercentages = null }) {
  const db = await openFinanceDb(); try { const tx = db.transaction([STORES.investments, STORES.investmentRecoveries, STORES.spaces, STORES.coordination], 'readwrite'); await assertWritable(tx.objectStore(STORES.coordination)); const [investment, recoveries, space] = await Promise.all([requestAsPromise(tx.objectStore(STORES.investments).get(investmentId), 'No se pudo validar la inversiÃ³n.'), requestAsPromise(tx.objectStore(STORES.investmentRecoveries).index('investmentId').getAll(investmentId), 'No se pudieron validar las recuperaciones.'), requestAsPromise(tx.objectStore(STORES.spaces).getAll(), 'No se pudieron validar los espacios.')]); if (!investment || investment.archivedAt || !space.some((entry) => entry.id === investment.spaceId && !isArchived(entry))) throw new FinanceStorageError('La inversiÃ³n no se puede editar.'); const next = { ...investment, name: name?.trim() || investment.name, date: date ?? investment.date, note: note?.trim() ?? investment.note }; if (!validOccurredAt(next.date)) throw new FinanceStorageError('Ingresa una fecha vÃ¡lida.'); if (profitSharePercentages) { if (recoveries.length) throw new FinanceStorageError('No puedes cambiar el reparto de ganancias porque ya existen recuperaciones.'); if (!Array.isArray(profitSharePercentages) || profitSharePercentages.length !== investment.participants.length || profitSharePercentages.some((value) => !Number.isSafeInteger(value) || value < 0) || profitSharePercentages.reduce((sum, value) => sum + value, 0) !== 10000) throw new FinanceStorageError('El reparto de ganancias debe sumar exactamente 100%.'); next.participants = investment.participants.map((participant, index) => ({ ...participant, profitSharePercentage: profitSharePercentages[index] })) }
    tx.objectStore(STORES.investments).put(next); await incrementDataRevision(tx.objectStore(STORES.coordination)); await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(new FinanceStorageError('No se pudo editar la inversiÃ³n.', tx.error)); tx.onabort = () => reject(new FinanceStorageError('Se cancelÃ³ la ediciÃ³n.', tx.error)) }) } finally { db.close() }; return completedFinanceWrite()
}

export async function deleteInvestment({ investmentId }) {
  const db = await openFinanceDb(); try { const tx = db.transaction([STORES.investments, STORES.investmentRecoveries, STORES.coordination], 'readwrite'); await assertWritable(tx.objectStore(STORES.coordination)); const [investment, recoveries] = await Promise.all([requestAsPromise(tx.objectStore(STORES.investments).get(investmentId), 'No se pudo validar la inversiÃ³n.'), requestAsPromise(tx.objectStore(STORES.investmentRecoveries).index('investmentId').getAll(investmentId), 'No se pudieron validar las recuperaciones.')]); if (!investment) throw new FinanceStorageError('La inversiÃ³n ya no existe.'); if (investment.type === 'new' || recoveries.length || investment.closedAt || investment.archivedAt) throw new FinanceStorageError('Esta inversiÃ³n tiene historial financiero y debe conservarse por trazabilidad.'); tx.objectStore(STORES.investments).delete(investmentId); await incrementDataRevision(tx.objectStore(STORES.coordination)); await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(new FinanceStorageError('No se pudo eliminar la inversiÃ³n.', tx.error)); tx.onabort = () => reject(new FinanceStorageError('Se cancelÃ³ la eliminaciÃ³n.', tx.error)) }) } finally { db.close() }; return completedFinanceWrite()
}

export async function saveMonthlyBudget({ contextId, month, entries }) {
  if (!contextId || contextId === 'all') throw new FinanceStorageError('Selecciona un contexto para administrar el presupuesto.')
  if (!/^\d{4}-\d{2}$/.test(month)) throw new FinanceStorageError('Selecciona un mes válido.')
  if (!Array.isArray(entries) || !entries.every((entry) => entry && typeof entry.category === 'string' && entry.category && Number.isSafeInteger(entry.amountCents) && entry.amountCents >= 0) || new Set(entries.map((entry) => entry.category)).size !== entries.length) throw new FinanceStorageError('Las partidas del presupuesto no son válidas.')
  const context = (await openFinanceDb())
  try {
    const entityContexts = await requestAsPromise(context.transaction(STORES.contexts, 'readonly').objectStore(STORES.contexts).getAll(), 'No se pudieron validar los contextos.')
    if (!entityContexts.some((entry) => entry.id === contextId && !entry.archivedAt)) throw new FinanceStorageError('El contexto seleccionado ya no está disponible.')
  } finally { context.close() }
  const existing = (await MonthlyBudgetRepository.list()).find((entry) => entry.contextId === contextId && entry.month === month)
  const value = { id: existing?.id || createId(), contextId, month, entries, createdAt: existing?.createdAt || now(), updatedAt: now() }
  if (existing) await MonthlyBudgetRepository.update(value); else await MonthlyBudgetRepository.create(value)
  return completedFinanceWrite()
}

export async function createExpenseCategory({ name }) {
  const normalized = name?.trim() || ''
  if (!normalized) throw new FinanceStorageError('Ingresa un nombre para la categoría.')
  const [categories, movements] = await Promise.all([ExpenseCategoryRepository.list(), MovementRepository.list()])
  if (categories.some((category) => categoryKey(category.name) === categoryKey(normalized)) || movements.some((movement) => movement.type === 'expense' && movement.category && categoryKey(movement.category) === categoryKey(normalized))) throw new FinanceStorageError('Ya existe una categoría con ese nombre.')
  await ExpenseCategoryRepository.create({ id: createId(), name: normalized, createdAt: now() })
  return completedFinanceWrite()
}

export async function createEntityContext({ name, type }) {
  const normalized = name?.trim() || ''
  if (!normalized || !['person', 'business'].includes(type)) throw new FinanceStorageError('Completa el nombre y tipo del contexto.')
  const db = await openFinanceDb(); try { const tx = db.transaction([STORES.contexts, STORES.coordination], 'readwrite'); await assertWritable(tx.objectStore(STORES.coordination)); const contexts = await requestAsPromise(tx.objectStore(STORES.contexts).getAll(), 'No se pudieron validar los contextos.'); if (contexts.some((context) => !context.archivedAt && context.name.toLocaleLowerCase() === normalized.toLocaleLowerCase())) throw new FinanceStorageError('Ya existe un contexto activo con ese nombre.'); const createdAt = now(); tx.objectStore(STORES.contexts).add({ id: createId(), name: normalized, type, archivedAt: null, createdAt, updatedAt: createdAt }); await incrementDataRevision(tx.objectStore(STORES.coordination)); await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(new FinanceStorageError('No se pudo crear el contexto.', tx.error)); tx.onabort = () => reject(new FinanceStorageError('Se canceló la creación.', tx.error)) }) } finally { db.close() }
  return completedFinanceWrite()
}

export async function updateEntityContext({ contextId, name, type }) {
  const normalized = name?.trim() || ''
  if (!normalized || !['person', 'business'].includes(type)) throw new FinanceStorageError('Completa el nombre y tipo del contexto.')
  const db = await openFinanceDb(); try { const tx = db.transaction([STORES.contexts, STORES.coordination], 'readwrite'); await assertWritable(tx.objectStore(STORES.coordination)); const context = await requestAsPromise(tx.objectStore(STORES.contexts).get(contextId), 'No se pudo validar el contexto.'); if (!context) throw new FinanceStorageError('El contexto ya no existe.'); tx.objectStore(STORES.contexts).put({ ...context, name: normalized, type, updatedAt: now() }); await incrementDataRevision(tx.objectStore(STORES.coordination)); await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = reject; tx.onabort = reject }) } finally { db.close() }
  return completedFinanceWrite()
}

export async function archiveEntityContext({ contextId }) {
  const db = await openFinanceDb(); try { const tx = db.transaction([STORES.contexts, STORES.coordination], 'readwrite'); await assertWritable(tx.objectStore(STORES.coordination)); const context = await requestAsPromise(tx.objectStore(STORES.contexts).get(contextId), 'No se pudo validar el contexto.'); if (!context || context.archivedAt) throw new FinanceStorageError('El contexto ya está archivado.'); tx.objectStore(STORES.contexts).put({ ...context, archivedAt: now(), updatedAt: now() }); await incrementDataRevision(tx.objectStore(STORES.coordination)); await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = reject; tx.onabort = reject }) } finally { db.close() }
  return completedFinanceWrite()
}

export async function attributeThirdPartyMoney({ accountId, personId, amountCents, date, note = '' }) {
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0 || !validOccurredAt(date)) throw new FinanceStorageError('La atribuciÃ³n no es vÃ¡lida.')
  const db = await openFinanceDb(); try { const tx = db.transaction([STORES.accounts, STORES.persons, STORES.movements, STORES.initialBalanceCorrections, STORES.transfers, STORES.loans, STORES.loanRepayments, STORES.ownershipEntries, STORES.coordination], 'readwrite'); await assertWritable(tx.objectStore(STORES.coordination)); const [account, person, movements, corrections, transfers, loans, repayments, entries] = await Promise.all([requestAsPromise(tx.objectStore(STORES.accounts).get(accountId), 'No se pudo validar la cuenta.'), requestAsPromise(tx.objectStore(STORES.persons).get(personId), 'No se pudo validar la persona.'), requestAsPromise(tx.objectStore(STORES.movements).getAll(), 'No se pudieron validar los movimientos.'), requestAsPromise(tx.objectStore(STORES.initialBalanceCorrections).getAll(), 'No se pudieron validar los saldos.'), requestAsPromise(tx.objectStore(STORES.transfers).getAll(), 'No se pudieron validar las transferencias.'), requestAsPromise(tx.objectStore(STORES.loans).getAll(), 'No se pudieron validar los prÃ©stamos.'), requestAsPromise(tx.objectStore(STORES.loanRepayments).getAll(), 'No se pudieron validar las devoluciones.'), requestAsPromise(tx.objectStore(STORES.ownershipEntries).index('accountId').getAll(accountId), 'No se pudieron validar las atribuciones.')]); if (!account || !person || account.ownerPersonId === personId) throw new FinanceStorageError('Selecciona una persona distinta al propietario de la cuenta.'); const physical = accountBalanceCents(account, movements, corrections, transfers, loans, repayments); const assigned = entries.filter((entry) => !entry.cancelledAt).reduce((sum, entry) => sum + entry.amount, 0); if (amountCents > Math.max(0, physical - assigned)) throw new FinanceStorageError('La atribuciÃ³n supera el saldo fÃ­sico disponible de la cuenta.'); tx.objectStore(STORES.ownershipEntries).add({ id: createId(), accountId, personId, amount: amountCents, sourceType: 'manual-custody', date, note: note.trim(), createdAt: now() }); await incrementDataRevision(tx.objectStore(STORES.coordination)); await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(new FinanceStorageError('No se pudo guardar la atribuciÃ³n.', tx.error)); tx.onabort = () => reject(new FinanceStorageError('Se cancelÃ³ la atribuciÃ³n.', tx.error)) }) } finally { db.close() }; return completedFinanceWrite()
}

export async function transferThirdPartyMoney({ sourceAccountId, destinationAccountId, personId, amountCents, occurredAt, note = '' }) {
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0 || !validOccurredAt(occurredAt)) throw new FinanceStorageError('El traslado no es vÃ¡lido.')
  const db = await openFinanceDb(); try { const tx = db.transaction([STORES.accounts, STORES.ownershipEntries, STORES.transfers, STORES.coordination], 'readwrite'); await assertWritable(tx.objectStore(STORES.coordination)); const [source, destination, entries] = await Promise.all([requestAsPromise(tx.objectStore(STORES.accounts).get(sourceAccountId), 'No se pudo validar la cuenta origen.'), requestAsPromise(tx.objectStore(STORES.accounts).get(destinationAccountId), 'No se pudo validar la cuenta destino.'), requestAsPromise(tx.objectStore(STORES.ownershipEntries).index('accountId').getAll(sourceAccountId), 'No se pudieron validar las atribuciones.')]); if (!source || !destination || destination.ownerPersonId !== personId || sourceAccountId === destinationAccountId) throw new FinanceStorageError('La cuenta destino debe pertenecer a la persona propietaria.'); const available = entries.filter((entry) => !entry.cancelledAt && entry.personId === personId).reduce((sum, entry) => sum + entry.amount, 0); if (amountCents > available) throw new FinanceStorageError('No puedes trasladar mÃ¡s dinero del atribuido a esta persona.'); const transferId = createId(), createdAt = now(); tx.objectStore(STORES.transfers).add({ id: transferId, sourceAccountId, destinationAccountId, amount: amountCents, occurredAt, concept: note.trim() || 'Traslado de dinero de terceros', createdAt }); const ownership = tx.objectStore(STORES.ownershipEntries); ownership.add({ id: createId(), accountId: sourceAccountId, personId, amount: -amountCents, sourceType: 'custody-transfer', sourceId: transferId, date: occurredAt, note: note.trim(), createdAt }); ownership.add({ id: createId(), accountId: destinationAccountId, personId, amount: amountCents, sourceType: 'custody-transfer', sourceId: transferId, date: occurredAt, note: note.trim(), createdAt }); await incrementDataRevision(tx.objectStore(STORES.coordination)); await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(new FinanceStorageError('No se pudo trasladar el dinero.', tx.error)); tx.onabort = () => reject(new FinanceStorageError('Se cancelÃ³ el traslado.', tx.error)) }) } finally { db.close() }; return completedFinanceWrite()
}

export async function renameFinancialSpace({ spaceId, name }) {
  const normalizedName = name.trim()
  if (!normalizedName) throw new FinanceStorageError('Ingresa un nombre para el espacio financiero.')
  const spaces = await FinancialSpaceRepository.list()
  const space = spaces.find((item) => item.id === spaceId)
  if (!space) throw new FinanceStorageError('El espacio financiero ya no existe.')
  if (spaces.some((item) => item.id !== spaceId && normalizedSpaceName(item.name) === normalizedSpaceName(normalizedName))) throw new FinanceStorageError('Ya existe un espacio financiero con ese nombre.')
  await FinancialSpaceRepository.update({ ...space, name: normalizedName, updatedAt: now() })
  return completedFinanceWrite()
}

async function assignActiveContext(transaction, contextId) {
  const context = await requestAsPromise(transaction.objectStore(STORES.contexts).get(contextId), 'No se pudo validar el contexto.')
  if (!context || context.archivedAt) throw new FinanceStorageError('El contexto seleccionado ya no está disponible.')
}

export async function assignFinancialSpaceContext({ spaceId, ownerEntityId }) {
  const db = await openFinanceDb()
  try {
    const transaction = db.transaction([STORES.spaces, STORES.contexts, STORES.coordination], 'readwrite')
    await assertWritable(transaction.objectStore(STORES.coordination))
    const space = await requestAsPromise(transaction.objectStore(STORES.spaces).get(spaceId), 'No se pudo validar el espacio financiero.')
    if (!space) throw new FinanceStorageError('El espacio financiero ya no existe.')
    await assignActiveContext(transaction, ownerEntityId)
    transaction.objectStore(STORES.spaces).put({ ...space, ownerEntityId, updatedAt: now() })
    await incrementDataRevision(transaction.objectStore(STORES.coordination))
    await new Promise((resolve, reject) => { transaction.oncomplete = resolve; transaction.onerror = () => reject(new FinanceStorageError('No se pudo asignar el contexto.', transaction.error)); transaction.onabort = () => reject(new FinanceStorageError('Se canceló la asignación.', transaction.error)) })
  } finally { db.close() }
  return completedFinanceWrite()
}

export async function assignLoanDebtorContext({ loanId, debtorEntityId }) {
  const db = await openFinanceDb()
  try {
    const transaction = db.transaction([STORES.loans, STORES.contexts, STORES.coordination], 'readwrite')
    await assertWritable(transaction.objectStore(STORES.coordination))
    const loan = await requestAsPromise(transaction.objectStore(STORES.loans).get(loanId), 'No se pudo validar el préstamo.')
    if (!loan) throw new FinanceStorageError('El préstamo ya no existe.')
    await assignActiveContext(transaction, debtorEntityId)
    transaction.objectStore(STORES.loans).put({ ...loan, debtorEntityId })
    await incrementDataRevision(transaction.objectStore(STORES.coordination))
    await new Promise((resolve, reject) => { transaction.oncomplete = resolve; transaction.onerror = () => reject(new FinanceStorageError('No se pudo asignar el contexto.', transaction.error)); transaction.onabort = () => reject(new FinanceStorageError('Se canceló la asignación.', transaction.error)) })
  } finally { db.close() }
  return completedFinanceWrite()
}

export async function assignInvestmentOwnerContext({ investmentId, ownerEntityId }) {
  const db = await openFinanceDb()
  try {
    const transaction = db.transaction([STORES.investments, STORES.contexts, STORES.coordination], 'readwrite')
    await assertWritable(transaction.objectStore(STORES.coordination))
    const investment = await requestAsPromise(transaction.objectStore(STORES.investments).get(investmentId), 'No se pudo validar la inversión.')
    if (!investment) throw new FinanceStorageError('La inversión ya no existe.')
    await assignActiveContext(transaction, ownerEntityId)
    transaction.objectStore(STORES.investments).put({ ...investment, ownerEntityId })
    await incrementDataRevision(transaction.objectStore(STORES.coordination))
    await new Promise((resolve, reject) => { transaction.oncomplete = resolve; transaction.onerror = () => reject(new FinanceStorageError('No se pudo asignar el contexto.', transaction.error)); transaction.onabort = () => reject(new FinanceStorageError('Se canceló la asignación.', transaction.error)) })
  } finally { db.close() }
  return completedFinanceWrite()
}

export async function deleteFinancialSpace({ spaceId }) {
  const [space, accounts] = await Promise.all([FinancialSpaceRepository.list(), AccountRepository.list()])
  const current = space.find((item) => item.id === spaceId)
  if (!current) throw new FinanceStorageError('El espacio financiero ya no existe.')
  if (accounts.some((account) => account.spaceId === spaceId)) throw new FinanceStorageError('Este espacio conserva informaciÃ³n financiera y debe archivarse.')
  await FinancialSpaceRepository.remove(spaceId)
  return completedFinanceWrite()
}

export async function archiveFinancialSpace({ spaceId }) {
  const spaces = await FinancialSpaceRepository.list()
  const space = spaces.find((item) => item.id === spaceId)
  if (!space) throw new FinanceStorageError('El espacio financiero ya no existe.')
  if (isArchived(space)) throw new FinanceStorageError('El espacio ya estÃ¡ archivado.')
  await FinancialSpaceRepository.update({ ...space, archivedAt: now() })
  return completedFinanceWrite()
}

export async function restoreFinancialSpace({ spaceId }) {
  const spaces = await FinancialSpaceRepository.list()
  const space = spaces.find((item) => item.id === spaceId)
  if (!space) throw new FinanceStorageError('El espacio financiero ya no existe.')
  if (!isArchived(space)) throw new FinanceStorageError('El espacio ya estÃ¡ activo.')
  const { archivedAt, ...activeSpace } = space
  await FinancialSpaceRepository.update(activeSpace)
  return completedFinanceWrite()
}

export async function renameAccount({ accountId, name }) {
  const normalizedName = name.trim()
  if (!normalizedName) throw new FinanceStorageError('Ingresa un nombre para la cuenta.')
  const accounts = await AccountRepository.list()
  const account = accounts.find((item) => item.id === accountId)
  if (!account) throw new FinanceStorageError('La cuenta ya no existe.')
  await AccountRepository.update({ ...account, name: normalizedName, updatedAt: now() })
  return completedFinanceWrite()
}

export async function changeAccountOwner({ accountId, ownerPersonId = null }) {
  const accounts = await AccountRepository.list(), account = accounts.find((item) => item.id === accountId)
  if (!account) throw new FinanceStorageError('La cuenta ya no existe.')
  if (ownerPersonId) { const persons = await PersonRepository.list(); if (!persons.some((person) => person.id === ownerPersonId)) throw new FinanceStorageError('La persona propietaria ya no existe.') }
  const next = { ...account, updatedAt: now() }; if (ownerPersonId) next.ownerPersonId = ownerPersonId; else delete next.ownerPersonId
  await AccountRepository.update(next); return completedFinanceWrite()
}

export async function registerPersonSettlement({ fromPersonId, toPersonId, amountCents, destinationAccountId, sourceAccountId = null, date, note = '', creditCardClosing = null }) {
  if (!fromPersonId || !toPersonId || fromPersonId === toPersonId || !Number.isSafeInteger(amountCents) || amountCents <= 0) throw new FinanceStorageError('La liquidaciÃ³n no es vÃ¡lida.')
  const data = await getHomeFinanceData(), destination = data.accounts.find((account) => account.id === destinationAccountId), source = sourceAccountId ? data.accounts.find((account) => account.id === sourceAccountId) : null
  if (!destination || destination.ownerPersonId !== toPersonId) throw new FinanceStorageError('La cuenta receptora debe pertenecer a la persona destinataria.')
  if (sourceAccountId && (!source || source.ownerPersonId !== fromPersonId)) throw new FinanceStorageError('La cuenta de origen debe pertenecer a la persona que paga.')
  const balances = projectPersonBalances(data), relationship = balances.relationships.find((entry) => entry.personAId === fromPersonId && entry.personBId === toPersonId || entry.personAId === toPersonId && entry.personBId === fromPersonId)
  const pending = relationship ? (relationship.personAId === fromPersonId ? relationship.aToB : relationship.bToA) : 0
  if (amountCents > pending) throw new FinanceStorageError('El monto supera el pendiente bruto de esta relaciÃ³n.')
  if (creditCardClosing) {
    if (!creditCardClosing.cardId || !creditCardClosing.cycleId) throw new FinanceStorageError('La referencia del cierre no es vÃ¡lida.')
    const card = data.accounts.find((account) => account.id === creditCardClosing.cardId && account.kind === 'credit-card')
    if (!card || card.ownerPersonId !== toPersonId) throw new FinanceStorageError('La tarjeta debe tener como propietaria a la persona receptora.')
    const closing = creditCardClosingResponsibility({ account: card, movements: data.movements, corrections: data.corrections, persons: data.persons, settlements: data.settlements })
    const row = closing?.rows.find((entry) => entry.person.id === fromPersonId)
    if (!closing || closing.id !== creditCardClosing.cycleId || !row || amountCents > row.pendingCents) throw new FinanceStorageError('El aporte no puede superar el pendiente de esta persona en el cierre.')
  }
  await PersonSettlementRepository.create({ id: createId(), fromPersonId, toPersonId, amount: amountCents, date: date || now(), destinationAccountId, ...(sourceAccountId ? { sourceAccountId } : {}), ...(creditCardClosing ? { creditCardClosing: { cardId: creditCardClosing.cardId, cycleId: creditCardClosing.cycleId } } : {}), note: note.trim(), createdAt: now() })
  return completedFinanceWrite()
}

export async function cancelPersonSettlement({ settlementId }) {
  const settlements = await PersonSettlementRepository.list(), settlement = settlements.find((entry) => entry.id === settlementId)
  if (!settlement) throw new FinanceStorageError('La liquidaciÃ³n ya no existe.')
  if (settlement.cancelledAt) throw new FinanceStorageError('La liquidaciÃ³n ya fue anulada.')
  await PersonSettlementRepository.update({ ...settlement, cancelledAt: now() })
  return completedFinanceWrite()
}

export async function createInternalCompensation({ relatedMovementId = null, sourceUsedAccountId, intendedAccountId = null, amountCents, date, note = '' }) {
  if (!sourceUsedAccountId || !Number.isSafeInteger(amountCents) || amountCents <= 0 || !validOccurredAt(date)) throw new FinanceStorageError('La compensaciÃ³n no es vÃ¡lida.')
  if (intendedAccountId && intendedAccountId === sourceUsedAccountId) throw new FinanceStorageError('El origen previsto debe ser distinto del medio utilizado.')
  const data = await getHomeFinanceData(), source = data.accounts.find((account) => account.id === sourceUsedAccountId), intended = intendedAccountId ? data.accounts.find((account) => account.id === intendedAccountId) : null, movement = relatedMovementId ? data.movements.find((entry) => entry.id === relatedMovementId) : null
  if (!source || (intendedAccountId && !intended)) throw new FinanceStorageError('Una cuenta seleccionada ya no existe.')
  if (relatedMovementId && (!movement || movement.type !== 'expense' || movement.accountId !== sourceUsedAccountId)) throw new FinanceStorageError('El gasto relacionado debe haberse pagado con el medio utilizado.')
  if (movement && amountCents > movement.amount) throw new FinanceStorageError('El monto a reponer no puede superar el gasto relacionado.')
  await InternalCompensationRepository.create({ id: createId(), ...(relatedMovementId ? { relatedMovementId } : {}), sourceUsedAccountId, ...(intendedAccountId ? { intendedAccountId } : {}), amount: amountCents, date, note: note.trim(), createdAt: now() })
  return completedFinanceWrite()
}

export async function replenishInternalCompensation({ compensationId, sourceAccountId = null }) {
  const entries = await InternalCompensationRepository.list(), entry = entries.find((item) => item.id === compensationId)
  if (!entry || entry.cancelledAt) throw new FinanceStorageError('La compensaciÃ³n ya no estÃ¡ disponible.')
  if (entry.replenishedAt) throw new FinanceStorageError('La compensaciÃ³n ya fue repuesta.')
  const accounts = await AccountRepository.list(), destination = accounts.find((account) => account.id === entry.sourceUsedAccountId), source = sourceAccountId ? accounts.find((account) => account.id === sourceAccountId) : null
  if (!destination || (sourceAccountId && (!source || source.id === destination.id))) throw new FinanceStorageError('El origen de la reposiciÃ³n no es vÃ¡lido.')
  await InternalCompensationRepository.update({ ...entry, ...(sourceAccountId ? { replenishmentSourceAccountId: sourceAccountId } : {}), replenishedAt: now() })
  return completedFinanceWrite()
}

export async function cancelInternalCompensation({ compensationId }) {
  const entries = await InternalCompensationRepository.list(), entry = entries.find((item) => item.id === compensationId)
  if (!entry) throw new FinanceStorageError('La compensaciÃ³n ya no existe.')
  if (entry.cancelledAt) throw new FinanceStorageError('La compensaciÃ³n ya fue anulada.')
  if (entry.replenishedAt) throw new FinanceStorageError('No puedes anular una compensaciÃ³n ya repuesta; conserva la reposiciÃ³n para no alterar los saldos.')
  await InternalCompensationRepository.update({ ...entry, cancelledAt: now() })
  return completedFinanceWrite()
}

export async function moveAccount({ accountId, spaceId }) {
  const [accounts] = await Promise.all([AccountRepository.list(), FinancialSpaceRepository.list()])
  const account = accounts.find((item) => item.id === accountId)
  if (!account) throw new FinanceStorageError('La cuenta ya no existe.')
  await assertSpaceIsActive(spaceId)
  if (account.spaceId === spaceId) throw new FinanceStorageError('La cuenta ya pertenece a ese espacio financiero.')
  await AccountRepository.update({ ...account, spaceId })
  return completedFinanceWrite()
}

export function accountSummaries(spaces, accounts, movements, initialBalanceCorrections = [], transfers = [], loans = [], loanRepayments = []) {
  return spaces.map((space) => ({
    ...space,
    balanceCents: accounts.filter((account) => account.spaceId === space.id).reduce((total, account) => total + accountBalanceCents(account, movements, initialBalanceCorrections, transfers, loans, loanRepayments), 0),
    accounts: accounts.filter((account) => account.spaceId === space.id).map((account) => {
      const projection = projectInitialBalance(account, initialBalanceCorrections)
      return {
        ...account,
        balanceCents: accountBalanceCents(account, movements, initialBalanceCorrections, transfers, loans, loanRepayments),
        effectiveInitialBalanceCents: projection.effectiveInitialBalanceCents,
        lastInitialBalanceCorrectionId: projection.lastCorrectionId,
        lastInitialBalanceCorrectedAt: projection.lastCorrectedAt,
        movementCount: movements.filter((movement) => movement.accountId === account.id).length,
      }
    }),
  }))
}

function normalizePersonIds(ids) {
  if (!Array.isArray(ids)) return []
  if (!ids.every((personId) => typeof personId === 'string' && personId)) throw new FinanceStorageError('Las personas seleccionadas no son vÃ¡lidas.')
  return [...new Set(ids)]
}

async function validateExpensePeople({ beneficiaryPersonIds, responsibilityAllocations, amountCents }) {
  const beneficiaries = normalizePersonIds(beneficiaryPersonIds)
  const allocations = responsibilityAllocations == null ? [] : responsibilityAllocations
  if (!Array.isArray(allocations) || !allocations.every((entry) => entry && typeof entry.personId === 'string' && entry.personId && Number.isSafeInteger(entry.amountCents) && entry.amountCents > 0)) throw new FinanceStorageError('La distribuciÃ³n de responsabilidades no es vÃ¡lida.')
  const responsibleIds = allocations.map((entry) => entry.personId)
  if (new Set(responsibleIds).size !== responsibleIds.length) throw new FinanceStorageError('No repitas una persona en la distribuciÃ³n.')
  if (allocations.length && allocations.reduce((sum, entry) => sum + entry.amountCents, 0) !== amountCents) throw new FinanceStorageError('La suma de responsabilidades debe coincidir exactamente con el monto del gasto.')
  const ids = [...new Set([...beneficiaries, ...responsibleIds])]
  if (!ids.length) return { beneficiaries, allocations }
  const persons = await PersonRepository.list()
  if (!ids.every((personId) => persons.some((person) => person.id === personId && !person.archivedAt))) throw new FinanceStorageError('Una persona seleccionada ya no estÃ¡ activa.')
  return { beneficiaries, allocations }
}

export async function createPerson({ name }) {
  const normalizedName = name?.trim() || ''
  if (!normalizedName) throw new FinanceStorageError('Ingresa un nombre para la persona.')
  const persons = await PersonRepository.list()
  if (persons.some((person) => person.name.trim().toLocaleLowerCase() === normalizedName.toLocaleLowerCase())) throw new FinanceStorageError('Ya existe una persona con ese nombre.')
  const createdAt = now(); await PersonRepository.create({ id: createId(), name: normalizedName, createdAt, updatedAt: createdAt })
  return completedFinanceWrite()
}
export async function renamePerson({ personId, name }) {
  const normalizedName = name?.trim() || '', persons = await PersonRepository.list(), person = persons.find((item) => item.id === personId)
  if (!person) throw new FinanceStorageError('La persona ya no existe.')
  if (!normalizedName) throw new FinanceStorageError('Ingresa un nombre para la persona.')
  if (persons.some((item) => item.id !== personId && item.name.trim().toLocaleLowerCase() === normalizedName.toLocaleLowerCase())) throw new FinanceStorageError('Ya existe una persona con ese nombre.')
  await PersonRepository.update({ ...person, name: normalizedName, updatedAt: now() }); return completedFinanceWrite()
}
export async function archivePerson({ personId }) {
  const persons = await PersonRepository.list(), person = persons.find((item) => item.id === personId)
  if (!person) throw new FinanceStorageError('La persona ya no existe.')
  await PersonRepository.update({ ...person, archivedAt: now(), updatedAt: now() }); return completedFinanceWrite()
}

export async function registerMovement({ accountId, type, amountCents, concept = '', category, installmentCount = 1, beneficiaryPersonIds, responsibilityAllocations, classificationStatus = null, occurredAt = null }) {
  if (!['income', 'expense'].includes(type)) throw new FinanceStorageError('El tipo de movimiento no es vÃ¡lido.')
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) throw new FinanceStorageError('El monto debe ser mayor que cero.')
  const account = (await assertAccountsAreActive([accountId])).find((item) => item.id === accountId)
  if (!Number.isInteger(installmentCount) || installmentCount < 1 || installmentCount > 60) throw new FinanceStorageError('Las cuotas deben estar entre 1 y 60.')
  if (installmentCount > 1 && (type !== 'expense' || account.kind !== 'credit-card')) throw new FinanceStorageError('Las cuotas solo aplican a gastos con tarjeta de crÃ©dito.')
  const people = type === 'expense' ? await validateExpensePeople({ beneficiaryPersonIds, responsibilityAllocations, amountCents }) : { beneficiaries: [], allocations: [] }
  if (classificationStatus && classificationStatus !== 'pending') throw new FinanceStorageError('El estado de clasificaciÃ³n no es vÃ¡lido.')
  const movement = { id: createId(), accountId, type, amount: amountCents, concept: concept.trim(), category: type === 'expense' ? (category || null) : null, ...(people.beneficiaries.length ? { beneficiaryPersonIds: people.beneficiaries } : {}), ...(people.allocations.length ? { responsibilityAllocations: people.allocations } : {}), ...(installmentCount > 1 ? { installmentCount } : {}), ...(classificationStatus ? { classificationStatus } : {}), createdAt: occurredAt && validOccurredAt(occurredAt) ? occurredAt : now() }
  await MovementRepository.create(movement)
  return completedFinanceWrite()
}

export async function registerQuickMovement(entry) { return registerMovement({ ...entry, classificationStatus: 'pending', category: null, beneficiaryPersonIds: [], responsibilityAllocations: [] }) }
export async function classifyMovement({ movementId, category = null, beneficiaryPersonIds = [], responsibilityAllocations = [] }) {
  const movements = await MovementRepository.list(), movement = movements.find((entry) => entry.id === movementId)
  if (!movement || movement.classificationStatus !== 'pending') throw new FinanceStorageError('El movimiento ya no estÃ¡ pendiente de clasificar.')
  const people = movement.type === 'expense' ? await validateExpensePeople({ beneficiaryPersonIds, responsibilityAllocations, amountCents: movement.amount }) : { beneficiaries: [], allocations: [] }
  if (movement.type === 'expense' && !category) throw new FinanceStorageError('Selecciona una categorÃ­a para completar el gasto.')
  const next = { ...movement, category: movement.type === 'expense' ? category : null, ...(people.beneficiaries.length ? { beneficiaryPersonIds: people.beneficiaries } : {}), ...(people.allocations.length ? { responsibilityAllocations: people.allocations } : {}) }
  delete next.classificationStatus; await MovementRepository.update(next); return completedFinanceWrite()
}

const validOccurredAt = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value))
const normalizeTransferProposal = (proposal, current) => {
  const next = { sourceAccountId: proposal.sourceAccountId ?? current.sourceAccountId, destinationAccountId: proposal.destinationAccountId ?? current.destinationAccountId, amount: proposal.amountCents ?? current.amount, occurredAt: proposal.occurredAt ?? current.occurredAt, concept: (proposal.concept ?? current.concept ?? '').trim() }
  if (next.sourceAccountId === next.destinationAccountId) throw new FinanceStorageError('El origen y destino deben ser cuentas distintas.')
  if (!Number.isSafeInteger(next.amount) || next.amount <= 0) throw new FinanceStorageError('El importe debe ser mayor que cero.')
  if (!validOccurredAt(next.occurredAt)) throw new FinanceStorageError('Ingresa una fecha y hora vÃ¡lida.')
  if (Date.parse(next.occurredAt) > Date.now()) throw new FinanceStorageError('La fecha y hora no puede estar en el futuro.')
  return next
}

export async function registerTransfer({ sourceAccountId, destinationAccountId, amountCents, occurredAt, concept = '', preserveOwnership = false, ownershipPersonId = null }) {
  const proposal = normalizeTransferProposal({ sourceAccountId, destinationAccountId, amountCents, occurredAt, concept }, {})
  await assertAccountsAreActive([proposal.sourceAccountId, proposal.destinationAccountId])
  const db = await openFinanceDb()
  try {
    const transaction = db.transaction([STORES.accounts, STORES.transfers, STORES.ownershipEntries, STORES.coordination], 'readwrite')
    try {
      await assertWritable(transaction.objectStore(STORES.coordination))
      const accounts = transaction.objectStore(STORES.accounts)
      const [source, destination] = await Promise.all([requestAsPromise(accounts.get(proposal.sourceAccountId), 'No se pudo validar la cuenta origen.'), requestAsPromise(accounts.get(proposal.destinationAccountId), 'No se pudo validar la cuenta destino.')])
      if (!source || !destination) throw new FinanceStorageError('Una cuenta seleccionada ya no existe.')
      if (preserveOwnership && source.ownerPersonId !== destination.ownerPersonId) throw new FinanceStorageError('Para mover entre tus medios, ambos deben tener la misma persona propietaria.')
      const transferId = createId(), createdAt = now()
      if (preserveOwnership && ownershipPersonId && ownershipPersonId !== source.ownerPersonId) {
        const entries = await requestAsPromise(transaction.objectStore(STORES.ownershipEntries).index('accountId').getAll(source.id), 'No se pudo validar la propiedad del dinero.')
        const available = entries.filter((entry) => !entry.cancelledAt && entry.personId === ownershipPersonId).reduce((sum, entry) => sum + entry.amount, 0)
        if (proposal.amount > available) throw new FinanceStorageError('No puedes mover mÃ¡s dinero del atribuido a esta persona.')
        const ownership = transaction.objectStore(STORES.ownershipEntries)
        ownership.add({ id: createId(), accountId: source.id, personId: ownershipPersonId, amount: -proposal.amount, sourceType: 'internal-transfer', sourceId: transferId, date: proposal.occurredAt, note: proposal.concept, createdAt })
        ownership.add({ id: createId(), accountId: destination.id, personId: ownershipPersonId, amount: proposal.amount, sourceType: 'internal-transfer', sourceId: transferId, date: proposal.occurredAt, note: proposal.concept, createdAt })
      }
      transaction.objectStore(STORES.transfers).add({ id: transferId, ...proposal, createdAt })
      await incrementDataRevision(transaction.objectStore(STORES.coordination))
      await new Promise((resolve, reject) => { transaction.oncomplete = resolve; transaction.onerror = () => reject(new FinanceStorageError('No se pudo guardar la transferencia.', transaction.error)); transaction.onabort = () => reject(new FinanceStorageError('Se cancelÃ³ la transferencia.', transaction.error)) })
    } catch (error) { try { transaction.abort() } catch {} throw error }
  } finally { db.close() }
  return completedFinanceWrite()
}

async function runTransferCorrection(work) {
  const db = await openFinanceDb()
  try {
    const tx = db.transaction([STORES.accounts, STORES.transfers, STORES.transferCorrections, STORES.coordination], 'readwrite')
    try { const coordination = tx.objectStore(STORES.coordination); await assertWritable(coordination); await work({ accounts: tx.objectStore(STORES.accounts), transfers: tx.objectStore(STORES.transfers), corrections: tx.objectStore(STORES.transferCorrections) }); await incrementDataRevision(coordination); await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(new FinanceStorageError('No se pudo guardar la correcciÃ³n de la transferencia.', tx.error)); tx.onabort = () => reject(new FinanceStorageError('Se cancelÃ³ la correcciÃ³n de la transferencia.', tx.error)) }) } catch (error) { try { tx.abort() } catch {} throw error }
  } finally { db.close() }
}
async function transferContext(stores, rootTransferId, expectedLastCorrectionId) {
  const [accounts, transfers, corrections] = await Promise.all([requestAsPromise(stores.accounts.getAll(), 'No se pudieron validar las cuentas.'), requestAsPromise(stores.transfers.getAll(), 'No se pudieron validar las transferencias.'), requestAsPromise(stores.corrections.getAll(), 'No se pudieron validar las correcciones.')])
  const projected = projectTransfers({ transfers, corrections }).find((t) => t.rootTransferId === rootTransferId)
  if (!projected) throw new FinanceStorageError('La transferencia ya no estÃ¡ disponible.')
  if (projected.isVoided) throw new FinanceStorageError('La transferencia ya fue anulada.')
  if ((expectedLastCorrectionId ?? null) !== (projected.lastCorrectionId ?? null)) throw new FinanceStorageError('La transferencia cambiÃ³ mientras la corregÃ­as. RevÃ­sala nuevamente.')
  return { accounts, projected }
}
export async function correctTransfer({ rootTransferId, expectedLastCorrectionId = null, proposal, reason = '' }) {
  await runTransferCorrection(async (stores) => {
    const { accounts, projected } = await transferContext(stores, rootTransferId, expectedLastCorrectionId)
    await assertAccountsAreActive([projected.sourceAccountId, projected.destinationAccountId])
    const current = cloneTransferValues(projected), next = normalizeTransferProposal(proposal, current), changes = compareTransferValues(current, next)
    if (!changes.length) throw new FinanceStorageError('No hay cambios para guardar.')
    const financial = changes.some(({ field }) => field !== 'concept'), createdAt = now()
    if (!financial) { stores.corrections.add({ id: createId(), kind: 'descriptive', targetTransferId: projected.currentTransferId, rootTransferId, descriptiveChanges: { concept: { from: current.concept, to: next.concept } }, reason: reason.trim() || null, createdAt }); return }
    if (!accounts.some((a) => a.id === next.sourceAccountId) || !accounts.some((a) => a.id === next.destinationAccountId)) throw new FinanceStorageError('Una cuenta seleccionada ya no existe.')
    const normalizedReason = requireReason(reason, 'Indica el motivo de la correcciÃ³n financiera.')
    const reversal = { id: createId(), sourceAccountId: current.destinationAccountId, destinationAccountId: current.sourceAccountId, amount: current.amount, occurredAt: createdAt, concept: '', createdAt }
    const replacement = { id: createId(), ...next, createdAt }
    stores.transfers.add(reversal); stores.transfers.add(replacement); stores.corrections.add({ id: createId(), kind: 'financial', targetTransferId: projected.currentTransferId, rootTransferId, reversalTransferId: reversal.id, replacementTransferId: replacement.id, reason: normalizedReason, createdAt })
  })
  return completedFinanceWrite()
}
export async function voidTransfer({ rootTransferId, expectedLastCorrectionId = null, reason }) {
  await runTransferCorrection(async (stores) => { const { projected } = await transferContext(stores, rootTransferId, expectedLastCorrectionId); await assertAccountsAreActive([projected.sourceAccountId, projected.destinationAccountId]); const createdAt = now(), current = cloneTransferValues(projected), reversal = { id: createId(), sourceAccountId: current.destinationAccountId, destinationAccountId: current.sourceAccountId, amount: current.amount, occurredAt: createdAt, concept: '', createdAt }; stores.transfers.add(reversal); stores.corrections.add({ id: createId(), kind: 'void', targetTransferId: projected.currentTransferId, rootTransferId, reversalTransferId: reversal.id, reason: requireReason(reason, 'Indica el motivo de la anulaciÃ³n.'), createdAt }) })
  return completedFinanceWrite()
}

const normalizeProposal = (proposal, current) => {
  const type = proposal.type ?? current.type
  const amount = proposal.amountCents ?? current.amount
  const accountId = proposal.accountId ?? current.accountId
  if (!['income', 'expense'].includes(type)) throw new FinanceStorageError('El tipo de movimiento no es vÃ¡lido.')
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new FinanceStorageError('El monto debe ser mayor que cero.')
  const concept = (proposal.concept ?? current.concept ?? '').trim()
  const category = type === 'expense' ? ((proposal.category ?? current.category) || null) : null
  const beneficiaryPersonIds = type === 'expense' ? normalizePersonIds(proposal.beneficiaryPersonIds ?? current.beneficiaryPersonIds) : []
  const responsibilityAllocations = type === 'expense' ? (proposal.responsibilityAllocations ?? current.responsibilityAllocations ?? []) : []
  return normalizeValues({ type, amount, accountId, concept, category, beneficiaryPersonIds, responsibilityAllocations })
}

const requireReason = (reason, message) => {
  const normalized = reason?.trim() || ''
  if (!normalized) throw new FinanceStorageError(message)
  return normalized
}

export async function correctInitialBalance({ accountId, expectedLastCorrectionId = null, expectedCurrentBalanceCents, newInitialBalanceCents, reason }) {
  if (!Number.isSafeInteger(newInitialBalanceCents)) throw new FinanceStorageError('Ingresa un saldo inicial vÃ¡lido, con hasta dos decimales.')
  if (!Number.isSafeInteger(expectedCurrentBalanceCents)) throw new FinanceStorageError('No se pudo validar el saldo actual de la cuenta.')
  const normalizedReason = requireReason(reason, 'Indica el motivo de la correcciÃ³n del saldo inicial.')
  const db = await openFinanceDb()
  try {
    const transaction = db.transaction([STORES.accounts, STORES.movements, STORES.initialBalanceCorrections, STORES.coordination], 'readwrite')
    try {
      const accountsStore = transaction.objectStore(STORES.accounts)
      const movementsStore = transaction.objectStore(STORES.movements)
      const correctionsStore = transaction.objectStore(STORES.initialBalanceCorrections)
      await assertWritable(transaction.objectStore(STORES.coordination))
      const [account, accountMovements, accountCorrections] = await Promise.all([
        requestAsPromise(accountsStore.get(accountId), 'No se pudo validar la cuenta.'),
        requestAsPromise(movementsStore.index('accountId').getAll(accountId), 'No se pudieron validar los movimientos de la cuenta.'),
        requestAsPromise(correctionsStore.index('accountId').getAll(accountId), 'No se pudieron validar las correcciones del saldo inicial.'),
      ])
      if (!account) throw new FinanceStorageError('La cuenta ya no existe.')
      const projection = projectInitialBalance(account, accountCorrections)
      const currentBalanceCents = accountBalanceCents(account, accountMovements, accountCorrections)
      if ((expectedLastCorrectionId ?? null) !== (projection.lastCorrectionId ?? null) || expectedCurrentBalanceCents !== currentBalanceCents) {
        throw new FinanceStorageError('La cuenta cambiÃ³ mientras corregÃ­as el saldo inicial. Revisa nuevamente los valores.')
      }
      if (newInitialBalanceCents === projection.effectiveInitialBalanceCents) throw new FinanceStorageError('No hay cambios para guardar.')
      const correction = {
        id: createId(),
        accountId,
        ...(projection.lastCorrectionId ? { previousCorrectionId: projection.lastCorrectionId } : {}),
        fromAmount: projection.effectiveInitialBalanceCents,
        toAmount: newInitialBalanceCents,
        reason: normalizedReason,
        createdAt: now(),
      }
      correctionsStore.add(correction)
      await incrementDataRevision(transaction.objectStore(STORES.coordination))
      await new Promise((resolve, reject) => {
        transaction.oncomplete = resolve
        transaction.onerror = () => reject(new FinanceStorageError('No se pudo guardar la correcciÃ³n del saldo inicial.', transaction.error))
        transaction.onabort = () => reject(new FinanceStorageError('Se cancelÃ³ la correcciÃ³n del saldo inicial.', transaction.error))
      })
    } catch (error) {
      try { transaction.abort() } catch { /* La transacciÃ³n ya finalizÃ³. */ }
      throw error
    }
  } finally { db.close() }
  return completedFinanceWrite()
}

async function runCorrectionTransaction(work) {
  const db = await openFinanceDb()
  try {
    const transaction = db.transaction([STORES.spaces, STORES.accounts, STORES.movements, STORES.corrections, STORES.coordination], 'readwrite')
    try {
      await assertWritable(transaction.objectStore(STORES.coordination))
      const result = await work({
        spaces: transaction.objectStore(STORES.spaces),
        accounts: transaction.objectStore(STORES.accounts),
        movements: transaction.objectStore(STORES.movements),
        corrections: transaction.objectStore(STORES.corrections),
      })
      await incrementDataRevision(transaction.objectStore(STORES.coordination))
      await new Promise((resolve, reject) => {
        transaction.oncomplete = resolve
        transaction.onerror = () => reject(new FinanceStorageError('No se pudo guardar la correcciÃ³n.', transaction.error))
        transaction.onabort = () => reject(new FinanceStorageError('Se cancelÃ³ la correcciÃ³n.', transaction.error))
      })
      return result
    } catch (error) {
      if (transaction.readyState === 'active') transaction.abort()
      throw error
    }
  } finally { db.close() }
}

async function getCorrectionContext(stores, rootMovementId, expectedLastCorrectedAt) {
  const [spaces, accounts, movements, corrections] = await Promise.all([
    requestAsPromise(stores.spaces.getAll(), 'No se pudieron validar los espacios financieros.'),
    requestAsPromise(stores.accounts.getAll(), 'No se pudieron validar las cuentas.'),
    requestAsPromise(stores.movements.getAll(), 'No se pudieron validar los movimientos.'),
    requestAsPromise(stores.corrections.getAll(), 'No se pudieron validar las correcciones.'),
  ])
  const projected = projectEconomicMovements({ movements, corrections }).find((movement) => movement.rootMovementId === rootMovementId)
  if (!projected) throw new FinanceStorageError('El movimiento ya no estÃ¡ disponible.')
  if (projected.isVoided) throw new FinanceStorageError('El movimiento ya fue anulado.')
  if ((expectedLastCorrectedAt ?? null) !== (projected.lastCorrectedAt ?? null)) throw new FinanceStorageError('El movimiento cambiÃ³ mientras lo corregÃ­as. RevÃ­salo nuevamente.')
  const currentMovement = movements.find((movement) => movement.id === projected.currentMovementId)
  if (!currentMovement) throw new FinanceStorageError('No se pudo resolver la versiÃ³n vigente del movimiento.')
  return { spaces, accounts, movements, corrections, projected, currentMovement }
}

export async function correctMovement({ rootMovementId, expectedLastCorrectedAt = null, proposal, reason = '' }) {
  await runCorrectionTransaction(async (stores) => {
    const { accounts, projected, currentMovement } = await getCorrectionContext(stores, rootMovementId, expectedLastCorrectedAt)
    await assertAccountsAreActive([currentMovement.accountId])
    const currentValues = cloneEconomicValues(projected)
    const nextValues = normalizeProposal(proposal, currentValues)
    if (!accounts.some((account) => account.id === nextValues.accountId)) throw new FinanceStorageError('La cuenta seleccionada ya no existe.')
    const changes = compareEconomicValues(currentValues, nextValues)
    if (!changes.length) throw new FinanceStorageError('No hay cambios para guardar.')
    const financial = changes.some(({ field }) => ['type', 'amount', 'accountId', 'beneficiaryPersonIds', 'responsibilityAllocations'].includes(field))
    const createdAt = now()
    if (!financial) {
      const descriptiveChanges = {}
      for (const change of changes) if (change.field === 'concept' || change.field === 'category') descriptiveChanges[change.field] = { from: change.from, to: change.to }
      stores.corrections.add({ id: createId(), kind: 'descriptive', targetMovementId: currentMovement.id, rootMovementId, descriptiveChanges, reason: reason.trim() || null, createdAt })
      return
    }
    const normalizedReason = requireReason(reason, 'Indica el motivo de la correcciÃ³n financiera.')
    const reversal = {
      id: createId(), accountId: currentMovement.accountId,
      type: currentMovement.type === 'income' ? 'expense' : 'income', amount: currentMovement.amount,
      concept: '', category: null, createdAt,
    }
    const replacement = { id: createId(), ...nextValues, createdAt }
    const correction = { id: createId(), kind: 'financial', targetMovementId: currentMovement.id, rootMovementId, reversalMovementId: reversal.id, replacementMovementId: replacement.id, reason: normalizedReason, createdAt }
    stores.movements.add(reversal)
    stores.movements.add(replacement)
    stores.corrections.add(correction)
  })
  return completedFinanceWrite()
}

export async function voidMovement({ rootMovementId, expectedLastCorrectedAt = null, reason }) {
  await runCorrectionTransaction(async (stores) => {
    const { spaces, accounts, currentMovement } = await getCorrectionContext(stores, rootMovementId, expectedLastCorrectedAt)
    const account = accounts.find((item) => item.id === currentMovement.accountId)
    if (!account) throw new FinanceStorageError('Una cuenta seleccionada ya no existe.')
    if (isArchived(spaces.find((space) => space.id === account.spaceId))) throw new FinanceStorageError('No puedes registrar operaciones en un espacio archivado.')
    const createdAt = now()
    const reversal = {
      id: createId(), accountId: currentMovement.accountId,
      type: currentMovement.type === 'income' ? 'expense' : 'income', amount: currentMovement.amount,
      concept: '', category: null, createdAt,
    }
    stores.movements.add(reversal)
    stores.corrections.add({ id: createId(), kind: 'void', targetMovementId: currentMovement.id, rootMovementId, reversalMovementId: reversal.id, reason: requireReason(reason, 'Indica el motivo de la anulaciÃ³n.'), createdAt })
  })
  return completedFinanceWrite()
}

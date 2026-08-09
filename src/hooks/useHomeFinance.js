import { useCallback, useEffect, useState } from 'react'
import { archiveFinancialSpace, archivePerson, assignFinancialSpaceContext, assignInvestmentOwnerContext, assignLoanDebtorContext, attributeThirdPartyMoney, cancelInternalCompensation, cancelInvestmentRecovery, cancelPersonSettlement, changeAccountOwner, classifyMovement, closeInvestment, confirmDailyClosing, correctInitialBalance, correctMovement, correctTransfer, createAccount, createExpenseCategory, createFinancialSpace, createInternalCompensation, createPerson, deleteFinancialSpace, deleteInvestment, deleteLoan, getHomeFinanceData, moveAccount, moveInvestment, moveLoan, replenishInternalCompensation, registerInvestment, registerInvestmentRecovery, registerLoan, registerLoanRepayment, registerMovement, registerPersonSettlement, registerQuickMovement, registerTransfer, renameAccount, renameFinancialSpace, renamePerson, restoreFinancialSpace, saveMonthlyBudget, transferThirdPartyMoney, updateInvestment, updateLoan, voidLoan, voidLoanRepayment, voidMovement, voidTransfer } from '../services/financeService.js'

const initialState = { spaces: [], accounts: [], persons: [], contexts: [], settlements: [], compensations: [], dailyClosings: [], movements: [], corrections: [], initialBalanceCorrections: [], transfers: [], transferCorrections: [], loans: [], loanRepayments: [], investments: [], investmentRecoveries: [], ownershipEntries: [], monthlyBudgets: [], expenseCategories: [], spaceSummaries: [], balanceCents: 0 }

export function useHomeFinance() {
  const [data, setData] = useState(initialState)
  const [storageError, setStorageError] = useState('')
  const [loading, setLoading] = useState(true)
  const load = useCallback(async () => {
    try { setLoading(true); setData(await getHomeFinanceData()); setStorageError('') }
    catch (error) { console.error(error); setStorageError('No se pudo actualizar la información guardada.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])
  const addMovement = useCallback(async (movement) => {
    try { const nextData = await registerMovement(movement); setData(nextData); setStorageError(''); return { ok: true } }
    catch (error) { console.error(error); return { ok: false, message: 'No se pudo guardar el movimiento. Inténtalo nuevamente.' } }
  }, [])
  const addQuickMovement = useCallback(async (movement) => { try { setData(await registerQuickMovement(movement)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const classifyPendingMovement = useCallback(async (movement) => { try { setData(await classifyMovement(movement)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const addLoan = useCallback(async (loan) => { try { setData(await registerLoan(loan)); setStorageError(''); return { ok: true } } catch (error) { console.error(error); return { ok: false, message: error.message || 'No se pudo registrar el préstamo.' } } }, [])
  const addLoanRepayment = useCallback(async (repayment) => { try { setData(await registerLoanRepayment(repayment)); setStorageError(''); return { ok: true } } catch (error) { console.error(error); return { ok: false, message: error.message || 'No se pudo registrar la devolución.' } } }, [])
  const cancelLoanRepayment = useCallback(async (repayment) => { try { setData(await voidLoanRepayment(repayment)); setStorageError(''); return { ok: true } } catch (error) { console.error(error); return { ok: false, message: error.message || 'No se pudo anular la devolución.' } } }, [])
  const saveLoan = useCallback(async (loan) => { try { setData(await updateLoan(loan)); setStorageError(''); return { ok: true } } catch (error) { console.error(error); return { ok: false, message: error.message || 'No se pudo editar el préstamo.' } } }, [])
  const changeLoanSpace = useCallback(async (loan) => { try { setData(await moveLoan(loan)); setStorageError(''); return { ok: true } } catch (error) { console.error(error); return { ok: false, message: error.message || 'No se pudo mover el préstamo.' } } }, [])
  const removeLoan = useCallback(async (loan) => { try { setData(await deleteLoan(loan)); setStorageError(''); return { ok: true } } catch (error) { console.error(error); return { ok: false, message: error.message || 'No se pudo eliminar el préstamo.' } } }, [])
  const cancelLoan = useCallback(async (loan) => { try { setData(await voidLoan(loan)); setStorageError(''); return { ok: true } } catch (error) { console.error(error); return { ok: false, message: error.message || 'No se pudo anular el préstamo.' } } }, [])
  const addInvestment = useCallback(async (entry) => { try { setData(await registerInvestment(entry)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const addInvestmentRecovery = useCallback(async (entry) => { try { setData(await registerInvestmentRecovery(entry)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const cancelRecovery = useCallback(async (entry) => { try { setData(await cancelInvestmentRecovery(entry)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const finishInvestment = useCallback(async (entry) => { try { setData(await closeInvestment(entry)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const changeInvestmentSpace = useCallback(async (entry) => { try { setData(await moveInvestment(entry)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const saveInvestment = useCallback(async (entry) => { try { setData(await updateInvestment(entry)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const removeInvestment = useCallback(async (entry) => { try { setData(await deleteInvestment(entry)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const addThirdPartyMoney = useCallback(async (entry) => { try { setData(await attributeThirdPartyMoney(entry)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const moveThirdPartyMoney = useCallback(async (entry) => { try { setData(await transferThirdPartyMoney(entry)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const saveMovementCorrection = useCallback(async (correction) => {
    try { setData(await correctMovement(correction)); setStorageError(''); return { ok: true } }
    catch (error) { console.error(error); return { ok: false, message: error.message || 'No se pudo corregir el movimiento.' } }
  }, [])
  const cancelMovement = useCallback(async (correction) => {
    try { setData(await voidMovement(correction)); setStorageError(''); return { ok: true } }
    catch (error) { console.error(error); return { ok: false, message: error.message || 'No se pudo anular el movimiento.' } }
  }, [])
  const saveBudget = useCallback(async (budget) => { try { setData(await saveMonthlyBudget(budget)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const addExpenseCategory = useCallback(async (category) => { try { setData(await createExpenseCategory(category)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const addTransfer = useCallback(async (transfer) => { try { setData(await registerTransfer(transfer)); setStorageError(''); return { ok: true } } catch (error) { console.error(error); return { ok: false, message: error.message || 'No se pudo guardar la transferencia.' } } }, [])
  const saveTransferCorrection = useCallback(async (correction) => { try { setData(await correctTransfer(correction)); setStorageError(''); return { ok: true } } catch (error) { console.error(error); return { ok: false, message: error.message || 'No se pudo corregir la transferencia.' } } }, [])
  const cancelTransfer = useCallback(async (correction) => { try { setData(await voidTransfer(correction)); setStorageError(''); return { ok: true } } catch (error) { console.error(error); return { ok: false, message: error.message || 'No se pudo anular la transferencia.' } } }, [])
  const saveAccount = useCallback(async (account) => {
    try { setData(await createAccount(account)); setStorageError(''); return { ok: true } }
    catch (error) { console.error(error); return { ok: false, message: error.message || 'No se pudo crear la cuenta.' } }
  }, [])
  const changeAccountName = useCallback(async (account) => {
    try { setData(await renameAccount(account)); setStorageError(''); return { ok: true } }
    catch (error) { console.error(error); return { ok: false, message: error.message || 'No se pudo renombrar la cuenta.' } }
  }, [])
  const changeAccountSpace = useCallback(async (account) => {
    try { setData(await moveAccount(account)); setStorageError(''); return { ok: true } }
    catch (error) { console.error(error); return { ok: false, message: error.message || 'No se pudo mover la cuenta.' } }
  }, [])
  const saveInitialBalanceCorrection = useCallback(async (correction) => {
    try { setData(await correctInitialBalance(correction)); setStorageError(''); return { ok: true } }
    catch (error) { console.error(error); return { ok: false, message: error.message || 'No se pudo corregir el saldo inicial.' } }
  }, [])
  const saveFinancialSpace = useCallback(async (space) => {
    try { setData(await createFinancialSpace(space)); setStorageError(''); return { ok: true } }
    catch (error) { console.error(error); return { ok: false, message: error.message || 'No se pudo crear el espacio financiero.' } }
  }, [])
  const changeFinancialSpaceName = useCallback(async (space) => {
    try { setData(await renameFinancialSpace(space)); setStorageError(''); return { ok: true } }
    catch (error) { console.error(error); return { ok: false, message: error.message || 'No se pudo renombrar el espacio financiero.' } }
  }, [])
  const archiveSpace = useCallback(async (space) => { try { setData(await archiveFinancialSpace(space)); setStorageError(''); return { ok: true } } catch (error) { console.error(error); return { ok: false, message: error.message || 'No se pudo archivar el espacio.' } } }, [])
  const restoreSpace = useCallback(async (space) => { try { setData(await restoreFinancialSpace(space)); setStorageError(''); return { ok: true } } catch (error) { console.error(error); return { ok: false, message: error.message || 'No se pudo restaurar el espacio.' } } }, [])
  const deleteSpace = useCallback(async (space) => { try { setData(await deleteFinancialSpace(space)); setStorageError(''); return { ok: true } } catch (error) { console.error(error); return { ok: false, message: error.message || 'No se pudo eliminar el espacio.' } } }, [])
  const setAccountOwner = useCallback(async (account) => { try { setData(await changeAccountOwner(account)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const addSettlement = useCallback(async (entry) => { try { setData(await registerPersonSettlement(entry)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const cancelSettlement = useCallback(async (entry) => { try { setData(await cancelPersonSettlement(entry)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const addCompensation = useCallback(async (entry) => { try { setData(await createInternalCompensation(entry)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const replenishCompensation = useCallback(async (entry) => { try { setData(await replenishInternalCompensation(entry)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const cancelCompensation = useCallback(async (entry) => { try { setData(await cancelInternalCompensation(entry)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const confirmClosing = useCallback(async (closing) => { try { setData(await confirmDailyClosing(closing)); setStorageError(''); return { ok: true } } catch (error) { console.error(error); return { ok: false, message: error.message || 'No se pudo confirmar el cierre del día.' } } }, [])
  const savePerson = useCallback(async (person) => { try { setData(await createPerson(person)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const changePersonName = useCallback(async (person) => { try { setData(await renamePerson(person)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const archiveSelectedPerson = useCallback(async (person) => { try { setData(await archivePerson(person)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const assignSpaceContext = useCallback(async (entry) => { try { setData(await assignFinancialSpaceContext(entry)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const assignLoanDebtor = useCallback(async (entry) => { try { setData(await assignLoanDebtorContext(entry)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  const assignInvestmentOwner = useCallback(async (entry) => { try { setData(await assignInvestmentOwnerContext(entry)); return { ok: true } } catch (error) { return { ok: false, message: error.message } } }, [])
  return { ...data, loading, storageError, addMovement, addQuickMovement, classifyPendingMovement, addSettlement, cancelSettlement, addCompensation, replenishCompensation, cancelCompensation, confirmClosing, addLoan, addLoanRepayment, cancelLoanRepayment, saveLoan, changeLoanSpace, removeLoan, cancelLoan, addInvestment, addInvestmentRecovery, cancelRecovery, finishInvestment, changeInvestmentSpace, saveInvestment, removeInvestment, addThirdPartyMoney, moveThirdPartyMoney, saveMovementCorrection, cancelMovement, saveBudget, addExpenseCategory, addTransfer, saveTransferCorrection, cancelTransfer, saveAccount, changeAccountName, changeAccountSpace, setAccountOwner, saveInitialBalanceCorrection, saveFinancialSpace, changeFinancialSpaceName, archiveSpace, restoreSpace, deleteSpace, savePerson, changePersonName, archivePerson: archiveSelectedPerson, assignSpaceContext, assignLoanDebtor, assignInvestmentOwner, reload: load }
}

import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { createEntityContext, createExpenseCategory, getHomeFinanceData, saveMonthlyBudget } from '../src/services/financeService.js'
import { projectMonthlyBudget } from '../src/domain/budgetProjection.js'

function clearDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase('finanzapp')
    request.onsuccess = resolve
    request.onerror = () => reject(request.error)
  })
}

afterEach(clearDatabase)

const contextId = 'personal', otherContextId = 'negocio', month = '2026-08'
const spaces = [{ id: 'space-personal', ownerEntityId: contextId }, { id: 'space-negocio', ownerEntityId: otherContextId }]
const accounts = [{ id: 'cash', spaceId: 'space-personal', name: 'Efectivo' }, { id: 'business-cash', spaceId: 'space-negocio', name: 'Caja negocio' }]
const movement = (id, accountId, amount, category, createdAt = '2026-08-10T12:00:00.000Z') => ({ id, accountId, type: 'expense', amount, category, concept: id, createdAt })

test('calcula por categoría desde movimientos reales del mes', () => {
  const result = projectMonthlyBudget({ contextId, month, budgets: [{ contextId, month, entries: [{ category: 'Alimentación', amountCents: 50000 }] }], spaces, accounts, movements: [movement('market', 'cash', 18000, 'Alimentación')] })
  const food = result.rows.find((row) => row.category === 'Alimentación')
  assert.deepEqual(food, { category: 'Alimentación', budgetedCents: 50000, spentCents: 18000, availableCents: 32000, isUncategorized: false })
})

test('excluye movimientos anulados', () => {
  const result = projectMonthlyBudget({ contextId, month, spaces, accounts, movements: [movement('valid', 'cash', 9000, 'Transporte'), movement('voided', 'cash', 5000, 'Transporte')], corrections: [{ id: 'void', kind: 'void', rootMovementId: 'voided', targetMovementId: 'voided', createdAt: '2026-08-11T12:00:00.000Z' }] })
  assert.equal(result.rows.find((row) => row.category === 'Transporte').spentCents, 9000)
})

test('aísla los gastos de otros contextos', () => {
  const result = projectMonthlyBudget({ contextId, month, spaces, accounts, movements: [movement('personal', 'cash', 1200, 'Hogar'), movement('business', 'business-cash', 9900, 'Hogar')] })
  assert.equal(result.rows.find((row) => row.category === 'Hogar').spentCents, 1200)
})

test('muestra Sin categoría solo como fila calculada', () => {
  const result = projectMonthlyBudget({ contextId, month, spaces, accounts, movements: [movement('uncategorized', 'cash', 3400, null)] })
  assert.deepEqual(result.rows.at(-1), { category: 'Sin categoría', budgetedCents: null, spentCents: 3400, availableCents: null, isUncategorized: true })
})

test('persiste un único presupuesto mensual por contexto y mes', async () => {
  await createEntityContext({ name: 'Presupuesto personal', type: 'person' })
  const data = await getHomeFinanceData()
  const context = data.contexts.find((entry) => entry.name === 'Presupuesto personal')
  await saveMonthlyBudget({ contextId: context.id, month, entries: [{ category: 'Alimentación', amountCents: 50000 }] })
  await saveMonthlyBudget({ contextId: context.id, month, entries: [{ category: 'Alimentación', amountCents: 60000 }] })
  const saved = (await getHomeFinanceData()).monthlyBudgets
  assert.equal(saved.length, 1)
  assert.equal(saved[0].entries[0].amountCents, 60000)
})

test('crea categorías reutilizables sin alterar el cálculo existente', async () => {
  await createExpenseCategory({ name: 'Mascotas' })
  await assert.rejects(() => createExpenseCategory({ name: ' mascotas ' }), /Ya existe/)
  const data = await getHomeFinanceData()
  assert.equal(data.expenseCategories.some((category) => category.name === 'Mascotas'), true)
  const result = projectMonthlyBudget({ contextId, month, categories: data.expenseCategories, spaces, accounts, movements: [movement('pet-food', 'cash', 4500, 'Mascotas')] })
  assert.equal(result.rows.find((row) => row.category === 'Mascotas').spentCents, 4500)
})

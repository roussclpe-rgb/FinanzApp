import test from 'node:test'
import assert from 'node:assert/strict'
import { projectAccountOwnership } from '../src/domain/accountOwnershipProjection.js'

test('separa saldo físico, disponible propio y dinero de terceros', () => {
  const account = { id: 'interbank', ownerPersonId: 'chriss' }
  const result = projectAccountOwnership({ account, physicalBalanceCents: 150000, persons: [{ id: 'chriss', name: 'Chriss' }, { id: 'ayrton', name: 'Ayrton' }], entries: [{ id: 'custody', accountId: 'interbank', personId: 'ayrton', amount: 8000, sourceType: 'custody', date: '2026-08-08', createdAt: '2026-08-08T00:00:00.000Z' }] })
  assert.equal(result.physicalBalance, 150000)
  assert.equal(result.ownerAvailableAmount, 142000)
  assert.equal(result.thirdPartyAmount, 8000)
})

test('atribuciones de recuperaciones compartidas respetan a cada participante', () => {
  const result = projectAccountOwnership({ account: { id: 'chriss-account', ownerPersonId: 'chriss' }, physicalBalanceCents: 20000, entries: [{ id: 'chriss', accountId: 'chriss-account', personId: 'chriss', amount: 12000, sourceType: 'investment-recovery', date: '2026-08-08', createdAt: '2026-08-08T00:00:00.000Z' }, { id: 'ayrton', accountId: 'chriss-account', personId: 'ayrton', amount: 8000, sourceType: 'investment-recovery', date: '2026-08-08', createdAt: '2026-08-08T00:00:00.000Z' }] })
  assert.equal(result.ownerAvailableAmount, 12000)
  assert.equal(result.thirdPartyAmount, 8000)
})

test('una atribución manual no cambia el saldo físico', () => {
  const result = projectAccountOwnership({ account: { id: 'account', ownerPersonId: 'chriss' }, physicalBalanceCents: 150000, entries: [{ id: 'manual', accountId: 'account', personId: 'ayrton', amount: 10000, sourceType: 'manual-custody', date: '2026-08-08', createdAt: '2026-08-08T00:00:00.000Z' }] })
  assert.equal(result.physicalBalance, 150000)
  assert.equal(result.ownerAvailableAmount, 140000)
  assert.equal(result.thirdPartyAmount, 10000)
})

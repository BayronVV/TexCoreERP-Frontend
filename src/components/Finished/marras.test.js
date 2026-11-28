import { test } from 'node:test'
import assert from 'node:assert/strict'
import { closeBody, closeProblems, closeSummary, linesOf, liquidationProblems, reworkProblems, reworkStateLabel, typedTotal } from './marras.js'

test('la liquidación exige repartir exactamente las marras', () => {
  const pending = { marras: 5 }
  assert.deepEqual(liquidationProblems(pending, { 1: '3', 2: '2' }), [])
  assert.match(liquidationProblems(pending, { 1: '3' })[0], /Faltan 2/)
  assert.match(liquidationProblems(pending, { 1: '6' })[0], /Sobran 1/)
  assert.match(liquidationProblems(pending, { 1: 'x' })[0], /enteros/)
  assert.deepEqual(linesOf({ 1: '3', 2: '0', 3: '' }), [{ variante: 1, cantidad: 3 }])
  assert.equal(typedTotal({ 1: '3', 2: 'a' }), 3)
})

test('el reproceso no pasa de las corregibles ni del stock de liquidación', () => {
  const stock = [{ variante: 1, talla: '30', color: 'Azul', cantidad: 2 }]
  assert.deepEqual(reworkProblems({ disponibles: 3, stock, quantities: { 1: '2' }, responsable: 'Taller' }), [])
  assert.ok(reworkProblems({ disponibles: 1, stock, quantities: { 1: '2' }, responsable: 'Taller' }).some((p) => /Solo hay 1/.test(p)))
  assert.ok(reworkProblems({ disponibles: 9, stock, quantities: { 1: '3' }, responsable: 'Taller' }).some((p) => /solo hay 2 en liquidación/.test(p)))
  assert.ok(reworkProblems({ disponibles: 3, stock, quantities: {}, responsable: 'T' }).length >= 2)
})

test('el cierre pide las reparadas de cada talla y resume el resultado', () => {
  const order = { enviadas: 3, lineas: [{ variante: 1, talla: '30', color: 'Azul', cantidad: 3 }] }
  assert.match(closeProblems(order, {})[0], /Indica las reparadas/)
  assert.match(closeProblems(order, { 1: '4' })[0], /no pueden repararse más/)
  assert.deepEqual(closeProblems(order, { 1: '0' }), [])
  assert.deepEqual(closeSummary(order, { 1: '2' }), { fixed: 2, failed: 1 })
  assert.deepEqual(closeBody(order, { 1: '2' }, ''), { lineas: [{ variante: 1, reparadas: 2 }], costo_reproceso: null })
  assert.equal(closeBody(order, { 1: '2' }, '9000').costo_reproceso, 9000)
  assert.match(reworkStateLabel({ estado: 'CERRADA', reparadas: 2, no_reparadas: 1 }), /2 reparadas/)
  assert.equal(reworkStateLabel({ estado: 'ABIERTA' }), 'En reproceso')
})

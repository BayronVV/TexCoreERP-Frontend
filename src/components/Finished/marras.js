// Liquidación de marras y reproceso (HU 6.4, TE-169): lógica pura de los formularios, sin React ni DOM, para probarla con
// `node --test`. El servidor valida todo (suma exacta, corregibles disponibles, un solo intento, saldos); aquí solo se avisa antes.

const isCount = (text, minimum = 0) => /^\d+$/.test(String(text ?? '').trim()) && Number(String(text).trim()) >= minimum
const count = (text) => (isCount(text, 0) ? Number(String(text).trim()) : 0)

/** Suma de lo escrito en una matriz `{ idVariante: texto }` (lo mal escrito cuenta como cero). */
export const typedTotal = (quantities) => Object.values(quantities ?? {}).reduce((sum, value) => sum + count(value), 0)

/** Líneas `[{ variante, cantidad }]` con cantidad mayor que cero. */
export const linesOf = (quantities) =>
  Object.entries(quantities ?? {}).filter(([, value]) => isCount(value, 1)).map(([id, value]) => ({ variante: Number(id), cantidad: count(value) }))

/** ¿Hay alguna celda escrita que no sea un entero? */
export const hasBadCell = (quantities) => Object.values(quantities ?? {}).some((value) => String(value ?? '').trim() !== '' && !isCount(value, 0))

/** Problemas del ingreso a liquidación: la suma por talla debe ser exactamente las marras de la inspección. */
export function liquidationProblems(pending, quantities) {
  if (!pending) return ['Elige la inspección.']
  if (hasBadCell(quantities)) return ['Revisa las cantidades: deben ser números enteros.']
  const sum = typedTotal(quantities)
  if (sum < pending.marras) return [`Faltan ${pending.marras - sum} marras por ubicar en una talla.`]
  if (sum > pending.marras) return [`Sobran ${sum - pending.marras} marras: revisa las cantidades.`]
  return []
}

/**
 * Problemas del envío a reproceso: al menos una prenda, ninguna talla por encima de lo que hay en liquidación y el total sin pasar
 * las corregibles disponibles de la inspección (un solo intento por prenda).
 */
export function reworkProblems({ disponibles, stock, quantities, responsable }) {
  if (hasBadCell(quantities)) return ['Revisa las cantidades: deben ser números enteros.']
  const problems = []
  const sum = typedTotal(quantities)
  if (sum < 1) problems.push('Indica cuántas marras corregibles se mandan a reparar.')
  if (sum > disponibles) problems.push(`Solo hay ${disponibles} marras corregibles por reprocesar en esta inspección.`)
  for (const row of stock ?? []) {
    if (count(quantities?.[row.variante]) > row.cantidad) problems.push(`En ${row.talla} ${row.color} solo hay ${row.cantidad} en liquidación.`)
  }
  if (String(responsable ?? '').trim().length < 3) problems.push('Escribe quién hace el reproceso.')
  return problems
}

/** Problemas del cierre: cada talla con reparadas entre 0 y lo enviado. */
export function closeProblems(order, repaired) {
  if (hasBadCell(repaired)) return ['Revisa las reparadas: deben ser números enteros.']
  for (const line of order?.lineas ?? []) {
    const value = repaired?.[line.variante]
    if (String(value ?? '').trim() === '') return [`Indica las reparadas de ${line.talla} ${line.color} (0 si ninguna).`]
    if (count(value) > line.cantidad) return [`En ${line.talla} ${line.color} se enviaron ${line.cantidad}: no pueden repararse más.`]
  }
  return []
}

/** Resumen del cierre: cuántas vuelven a primera y cuántas quedan como marra definitiva. */
export function closeSummary(order, repaired) {
  const fixed = (order?.lineas ?? []).reduce((sum, line) => sum + Math.min(count(repaired?.[line.variante]), line.cantidad), 0)
  return { fixed, failed: (order?.enviadas ?? 0) - fixed }
}

/** Cuerpo del POST de cierre. */
export const closeBody = (order, repaired, cost) => ({
  lineas: (order?.lineas ?? []).map((line) => ({ variante: line.variante, reparadas: count(repaired?.[line.variante]) })),
  costo_reproceso: String(cost ?? '').trim() === '' ? null : count(cost),
})

/** Etiqueta del estado de un reproceso. */
export const reworkStateLabel = (order) =>
  order.estado === 'CERRADA' ? `Cerrada · ${order.reparadas} reparadas, ${order.no_reparadas} marra definitiva` : 'En reproceso'

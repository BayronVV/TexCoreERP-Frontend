// Ventas y facturación (HU 7.1): lógica pura de la pantalla de venta, sin React ni DOM, para probarla con `node --test`. El servidor
// es quien decide (stock, precios, tope de descuento, piso del costo de fábrica, montos y numeración); aquí se calcula lo mismo para
// mostrar los totales en vivo y avisar antes de enviar, y debe dar exactamente lo que devuelve el servidor.

/** Aviso que acompaña a toda factura: es un comprobante interno, no una factura electrónica. */
export const INVOICE_NOTICE = 'Factura POS interna. No es factura electrónica.'

const isWhole = (text, minimum = 0) => /^\d+$/.test(String(text ?? '').trim()) && Number(String(text).trim()) >= minimum

/** Cociente entero redondeado con la mitad hacia arriba (números positivos): la misma regla del servidor. */
export const roundHalfUp = (numerator, denominator) => Math.floor((2 * numerator + denominator) / (2 * denominator))

/** Pesos con punto de miles: 1234567 → «$1.234.567». */
export const money = (value) => `$${String(Math.round(Number(value) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`

/** Montos de una línea en pesos enteros: subtotal, descuento, base, IVA y total. */
export function lineAmounts(unitPrice, quantity, discountPct, ivaRate = 19) {
  const subtotal = unitPrice * quantity
  const discount = roundHalfUp(subtotal * discountPct, 100)
  const base = subtotal - discount
  const iva = roundHalfUp(base * ivaRate, 100)
  return { subtotal, descuento: discount, base, iva, total: base + iva }
}

/** Precio de lista que corresponde al tipo de cliente (`meta` es `/api/ventas/metadatos/`); `null` si no hay precio. */
export function unitPriceFor(price, clientType, meta) {
  if (!price || price.precio_detal == null) return null
  const list = (meta?.tipos_cliente ?? []).find((item) => item.codigo === clientType)?.lista_precios ?? 'detal'
  return list === 'detal' ? price.precio_detal : price.precio_mayorista
}

/** Descuento máximo (%) que se le puede dar a ese tipo de cliente. */
export const maxDiscountFor = (clientType, meta) => (meta?.tipos_cliente ?? []).find((item) => item.codigo === clientType)?.descuento_maximo ?? 0

/** Las variantes de las existencias indexadas por id: `{ id: { id, referencia, codigo, nombre, talla, color, disponible } }`. */
export function variantIndex(references) {
  const index = {}
  for (const reference of references ?? []) {
    for (const row of reference.colores ?? []) {
      for (const [talla, cell] of Object.entries(row.tallas)) {
        index[cell.variante] = { id: cell.variante, referencia: reference.referencia, codigo: reference.codigo, nombre: reference.nombre, talla, color: row.color, disponible: cell.cantidad }
      }
    }
  }
  return index
}

/** Marras en liquidación (HU 6.4) por variante, desde `GET /api/terminado/liquidacion/existencias/`. */
export function marraIndex(stock) {
  return Object.fromEntries((stock ?? []).map((row) => [row.variante, {
    id: row.variante, referencia: row.referencia, codigo: row.referencia_codigo, nombre: row.referencia_nombre, talla: row.talla, color: row.color,
    disponible: row.cantidad, precioRemate: row.precio_remate,
  }]))
}

/** Clave del carrito de una marra de remate: `m:<idVariante>` (la misma talla puede ir como primera y como marra). */
export const marraKey = (variantId) => `m:${variantId}`

const rowName = (info) => `${info.codigo} ${info.talla} ${info.color}`

/**
 * Las líneas del carrito (`cart` es `{ idVariante: { cantidad, descuento } }` con textos) ya calculadas. Cada una trae sus
 * `problemas`: cantidad mal escrita, más de lo que hay, sin precio, descuento fuera del tope o precio bajo el costo de fábrica.
 */
export function cartRows({ cart, index, prices, client, meta, marras }) {
  const rows = []
  for (const [id, entry] of Object.entries(cart ?? {})) {
    if (id.startsWith('m:')) {
      const row = remateRow(id, entry, marras?.[id.slice(2)], client, meta)
      if (row) rows.push(row)
      continue
    }
    const info = index?.[id]
    const text = String(entry?.cantidad ?? '').trim()
    if (!info || text === '' || text === '0') continue
    const price = prices?.[info.referencia]
    const unit = client ? unitPriceFor(price, client.tipo, meta) : null
    const quantity = isWhole(text, 1) ? Number(text) : null
    const discountText = String(entry?.descuento ?? '').trim()
    const discount = discountText === '' ? 0 : isWhole(discountText, 0) && Number(discountText) <= 100 ? Number(discountText) : null
    const problems = []
    if (quantity === null) problems.push(`${rowName(info)}: la cantidad debe ser un entero mayor que cero.`)
    else if (quantity > info.disponible) problems.push(`${rowName(info)}: hay ${info.disponible} y pides ${quantity}.`)
    if (discount === null) problems.push(`${rowName(info)}: el descuento debe ser un entero entre 0 y 100.`)
    if (price?.precio_detal == null) problems.push(`${rowName(info)}: la referencia no tiene precio de venta; pídele al Gerente que lo registre.`)
    else if (client && discount !== null) {
      const cap = maxDiscountFor(client.tipo, meta)
      if (discount > cap) problems.push(`${rowName(info)}: el descuento máximo para este cliente es ${cap} %.`)
      else if (unit * (100 - discount) < price.costo_fabrica * 100) problems.push(`${rowName(info)}: con ${discount} % el precio queda por debajo del costo de fábrica (${money(price.costo_fabrica)}).`)
    }
    const valid = quantity !== null && discount !== null && unit !== null
    rows.push({
      ...info, variante: info.id, cantidad: quantity, textoCantidad: text, descuento: discount, textoDescuento: discountText, precio: unit,
      costo: price?.costo_fabrica ?? null, montos: valid ? lineAmounts(unit, quantity, discount, meta?.iva_tarifa ?? 19) : null, problemas: problems,
    })
  }
  return rows.sort((a, b) => a.referencia - b.referencia || a.id - b.id || Number(Boolean(a.esMarra)) - Number(Boolean(b.esMarra)))
}

/** Una línea de remate (HU 6.4): precio = precio de remate de la marra, sin piso de costo (vale 0 en libros); el tope de descuento sí aplica. */
function remateRow(key, entry, info, client, meta) {
  const text = String(entry?.cantidad ?? '').trim()
  if (!info || text === '' || text === '0') return null
  const quantity = isWhole(text, 1) ? Number(text) : null
  const discountText = String(entry?.descuento ?? '').trim()
  const discount = discountText === '' ? 0 : isWhole(discountText, 0) && Number(discountText) <= 100 ? Number(discountText) : null
  const name = `${rowName(info)} (marra)`
  const problems = []
  if (quantity === null) problems.push(`${name}: la cantidad debe ser un entero mayor que cero.`)
  else if (quantity > info.disponible) problems.push(`${name}: hay ${info.disponible} y pides ${quantity}.`)
  if (discount === null) problems.push(`${name}: el descuento debe ser un entero entre 0 y 100.`)
  if (info.precioRemate == null) problems.push(`${name}: no tiene precio de remate (su valoración quedó incompleta).`)
  if (client && discount !== null && discount > maxDiscountFor(client.tipo, meta)) {
    problems.push(`${name}: el descuento máximo para este cliente es ${maxDiscountFor(client.tipo, meta)} %.`)
  }
  const unit = info.precioRemate
  const valid = quantity !== null && discount !== null && unit != null
  return {
    ...info, variante: info.id, clave: key, esMarra: true, cantidad: quantity, textoCantidad: text, descuento: discount, textoDescuento: discountText,
    precio: unit, costo: 0, montos: valid ? lineAmounts(unit, quantity, discount, meta?.iva_tarifa ?? 19) : null, problemas: problems,
  }
}

/** Totales de la factura: la suma de sus líneas (las que no se pueden calcular no cuentan). */
export function cartTotals(rows) {
  const totals = { subtotal: 0, descuento: 0, base: 0, iva: 0, total: 0, unidades: 0 }
  for (const row of rows) {
    if (!row.montos) continue
    for (const key of ['subtotal', 'descuento', 'base', 'iva', 'total']) totals[key] += row.montos[key]
    totals.unidades += row.cantidad
  }
  return totals
}

/** Motivos por los que todavía no se puede facturar (vacío si está listo). */
export function saleProblems({ client, rows }) {
  const problems = []
  if (!client) problems.push('Elige el cliente.')
  if (!rows.length) problems.push('Agrega al menos una prenda a la venta.')
  for (const row of rows) problems.push(...row.problemas)
  return problems
}

/** Cuerpo del POST: el cliente, las líneas con su descuento y el token único del formulario. */
export function saleBody({ client, rows, transportadora, numeroGuia, observaciones, token }) {
  return {
    cliente: client.id,
    token,
    lineas: rows.map((row) => ({ variante: row.variante, cantidad: row.cantidad, descuento_pct: row.descuento, ...(row.esMarra ? { es_marra: true } : {}) })),
    transportadora: transportadora ?? '',
    numero_guia: (numeroGuia ?? '').trim(),
    observaciones: (observaciones ?? '').trim(),
  }
}

/** Texto de la confirmación previa: no se puede editar y descuenta el inventario. */
export function saleConfirmation(rows, totals, client) {
  const detail = rows.map((row) => `${row.codigo} ${row.talla} · ${row.color}${row.esMarra ? ' (marra)' : ''}: ${row.cantidad} × ${money(row.precio)}${row.descuento ? ` (−${row.descuento} %)` : ''}`).join('\n')
  return `Vas a facturar a ${client.nombre}:\n\n${detail}\n\nTotal a pagar contraentrega: ${money(totals.total)} (IVA incluido). ` +
    'Se descuenta el inventario y la factura no se puede editar: si hay un error se anula. ¿Facturar?'
}

/** Resumen del panel de ventas con las facturas de hoy: emitidas, anuladas, vendido y por cobrar. */
export function dayResume(invoices, today) {
  const issued = (invoices ?? []).filter((invoice) => invoice.estado === 'EMITIDA')
  const ofToday = issued.filter((invoice) => invoice.fecha === today)
  const sum = (list) => list.reduce((total, invoice) => total + invoice.total, 0)
  return {
    emitidasHoy: ofToday.length,
    vendidoHoy: sum(ofToday),
    anuladasHoy: (invoices ?? []).filter((invoice) => invoice.estado === 'ANULADA' && invoice.fecha === today).length,
    porCobrar: sum(issued.filter((invoice) => invoice.estado_cobro === 'POR_COBRAR')),
    facturasPorCobrar: issued.filter((invoice) => invoice.estado_cobro === 'POR_COBRAR').length,
  }
}

/** Margen sobre el precio de venta (%) con un decimal; «—» si no hay precio. */
export const marginLabel = (price, cost) => (price && cost ? `${(((price - cost) / price) * 100).toFixed(1).replace('.', ',')} %` : '—')

/** Resumen consolidado del tablero de cartera y saldo financiero (HU 7.3). */
export function carteraResume(invoices, saldoFinanciero = 0) {
  const list = invoices ?? []
  const issued = list.filter((inv) => inv.estado === 'EMITIDA')
  const porCobrarList = issued.filter((inv) => inv.estado_cobro === 'POR_COBRAR')
  const pagadasList = issued.filter((inv) => inv.estado_cobro === 'PAGADO')
  const devolucionesList = issued.filter((inv) => inv.estado_cobro === 'DEVOLUCION')

  const sum = (items) => items.reduce((acc, inv) => acc + (inv.valor_a_recaudar || inv.total || 0), 0)

  return {
    saldoFinanciero: Number(saldoFinanciero) || 0,
    totalPorCobrar: sum(porCobrarList),
    facturasPorCobrar: porCobrarList.length,
    totalRecaudado: sum(pagadasList),
    facturasPagadas: pagadasList.length,
    totalDevoluciones: sum(devolucionesList),
    facturasDevueltas: devolucionesList.length,
  }
}

/** Filtra el listado de cartera por estado/pestaña, texto de búsqueda y transportadora. */
export function filterCartera(invoices, { tab = 'POR_COBRAR', search = '', carrier = '' } = {}) {
  let list = invoices ?? []
  if (tab && tab !== 'TODAS') {
    list = list.filter((inv) => inv.estado_cobro === tab)
  }
  if (carrier) {
    list = list.filter((inv) => inv.transportadora === carrier)
  }
  const q = String(search ?? '').trim().toLowerCase()
  if (q) {
    list = list.filter((inv) =>
      (inv.numero && inv.numero.toLowerCase().includes(q)) ||
      (inv.cliente_nombre && inv.cliente_nombre.toLowerCase().includes(q)) ||
      (inv.cliente_documento && inv.cliente_documento.toLowerCase().includes(q)) ||
      (inv.numero_guia && inv.numero_guia.toLowerCase().includes(q))
    )
  }
  return list
}

/** Determina si una factura está en condición de ser conciliada (por cobrar y emitida). */
export function canReconcile(invoice) {
  const action = carteraAction(invoice)
  return action === CARTERA_PAY || action === CARTERA_PAY_NO_GUIDE
}

/** Acciones de cartera según la guía (HU 7.5), iguales a `accion_cartera` del servidor. */
export const CARTERA_PAY = 'CONFIRMAR_PAGO'
export const CARTERA_PAY_NO_GUIDE = 'CONFIRMAR_SIN_GUIA'
export const CARTERA_RETURN = 'REGISTRAR_DEVOLUCION'
export const CARTERA_WAIT = 'ESPERAR_GUIA'
export const CARTERA_NONE = 'NINGUNA'
export const MIN_NO_GUIDE_NOTE = 10

/**
 * Qué admite una factura en cartera: confirmar el pago (guía entregada, o sin guía con nota), registrar la devolución (guía devuelta,
 * desde Envíos), esperar (guía aún en camino) o nada. Usa `accion_cartera` del servidor y, si falta, lo deduce igual que él.
 */
export function carteraAction(invoice) {
  if (!invoice) return CARTERA_NONE
  if (invoice.accion_cartera) return invoice.accion_cartera
  if (invoice.estado !== 'EMITIDA' || invoice.estado_cobro !== 'POR_COBRAR') return CARTERA_NONE
  if (!invoice.guia) return CARTERA_PAY_NO_GUIDE
  if (invoice.guia.estado === 'ENTREGADA') return CARTERA_PAY
  if (invoice.guia.estado === 'DEVUELTA') return CARTERA_RETURN
  return CARTERA_WAIT
}

/** KPI de cartera: los totales del servidor (no dependen de cuántas facturas cargó la pantalla); el saldo solo si llega. */
export function carteraKpis(summary, invoices) {
  const local = carteraResume(invoices, 0)
  if (!summary) return { ...local, saldoFinanciero: null }
  return {
    saldoFinanciero: summary.saldo_financiero ?? null,
    totalPorCobrar: summary.total_por_cobrar,
    facturasPorCobrar: summary.conteo_por_cobrar,
    totalRecaudado: summary.total_recaudado,
    facturasPagadas: summary.conteo_pagadas,
    totalDevoluciones: summary.total_devoluciones,
    facturasDevueltas: summary.conteo_devoluciones,
  }
}

/** Diferencia con signo entre el costo calculado desde producción y el costo de fábrica vigente. */
export function costDifferenceLabel(calculated, current) {
  if (calculated == null || current == null) return '—'
  const diff = Math.round(Number(calculated) - Number(current))
  if (diff === 0) return '$0'
  return diff > 0 ? `+${money(diff)}` : `-${money(Math.abs(diff))}`
}

/** Estado del costo de fábrica respecto al cálculo real de producción para una fila de `Precios`. */
export function priceCostStatus(item) {
  if (!item) {
    return { kind: 'sin_ordenes', label: 'Sin órdenes', canQuickApply: false, needsPriceIncrease: false }
  }
  if (item.precio_bajo_costo) {
    return { kind: 'bajo_costo', label: 'Precio bajo costo', canQuickApply: false, needsPriceIncrease: true }
  }
  if (item.costo_desactualizado) {
    const hasPrices = item.precio_mayorista != null
    return { kind: 'desactualizado', label: 'Costo desactualizado', canQuickApply: hasPrices, needsPriceIncrease: !hasPrices }
  }
  if (item.calculo_produccion?.estado === 'INCOMPLETO') {
    return { kind: 'incompleto', label: 'Costo incompleto', canQuickApply: false, needsPriceIncrease: false }
  }
  if (item.costo_calculado != null) {
    return { kind: 'al_dia', label: 'Costo al día', canQuickApply: false, needsPriceIncrease: false }
  }
  return { kind: 'sin_ordenes', label: 'Sin órdenes (90 d)', canQuickApply: false, needsPriceIncrease: false }
}

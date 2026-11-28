import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiGet, apiRequest } from '../../api/client'
import { useAuth } from '../../auth/session'
import Modal from '../ui/Modal'
import { useToast } from '../ui/toastContext'
import { fieldErrors, formatDate } from '../Inventory/labels'
import { money } from '../Sales/sales'
import { formatDateTime } from '../Security/logs'
import styles from '../Inventory/Inventory.module.css'
import finishedStyles from './Finished.module.css'
import { variantMatrix } from './finished'
import { linesOf, liquidationProblems, typedTotal } from './marras'
import TraceLink from '../Traceability/TraceLink'

/**
 * Reparte por talla y color las marras de una inspección y las ingresa a liquidación (una sola vez). Usa `POST /api/terminado/liquidacion/ingresos/`.
 * @param {{pending: object, onSaved: function(object), onClose: function()}} props
 */
function LiquidationForm({ pending, onSaved, onClose }) {
  const notify = useToast()
  const [quantities, setQuantities] = useState({})
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const matrix = useMemo(() => variantMatrix(pending.variantes), [pending])
  const problems = liquidationProblems(pending, quantities)

  const submit = async (event) => {
    event.preventDefault()
    if (problems.length) return setErrors({ detail: problems[0] })
    if (!window.confirm(`Vas a ingresar ${pending.marras} marras del lote ${pending.lote_codigo} a liquidación. No se puede deshacer.`)) return
    setSaving(true)
    try {
      const saved = await apiRequest('/api/terminado/liquidacion/ingresos/', {
        method: 'POST', body: { inspeccion: pending.id, lineas: linesOf(quantities) },
      })
      notify(`Marras ${saved.codigo} en liquidación.`)
      onSaved(saved)
    } catch (error) {
      setErrors(fieldErrors(error))
      setSaving(false)
    }
  }

  return (
    <Modal title={`Marras del lote ${pending.lote_codigo} a liquidación`} onClose={onClose} wide>
      <form className={styles.form} onSubmit={submit} noValidate>
        <dl className={finishedStyles.lotInfo}>
          <div><dt>Inspección</dt><dd>{pending.codigo}</dd></div>
          <div><dt>Referencia</dt><dd>{pending.referencia_codigo}</dd></div>
          <div><dt>Marras por ubicar</dt><dd><strong>{pending.marras}</strong></dd></div>
          <div><dt>Precio de remate</dt><dd>{pending.precio_remate_unitario == null ? 'Sin valorar (costo incompleto)' : money(pending.precio_remate_unitario)}</dd></div>
        </dl>
        <p className={finishedStyles.note}>Las marras valen $0 en libros: su costo ya lo absorbieron las aptas. Lo que se cobre por ellas es recuperación.</p>
        <div className={finishedStyles.matrixWrap}>
          <table className={finishedStyles.matrix}>
            <thead><tr><th>Color</th>{matrix.sizes.map((size) => <th key={size}>Talla {size}</th>)}</tr></thead>
            <tbody>
              {matrix.rows.map((row) => (
                <tr key={row.color}>
                  <th scope="row">{row.color}</th>
                  {matrix.sizes.map((size) => {
                    const variant = row.cells[size]
                    if (!variant) return <td key={size} className={finishedStyles.cellMissing}>—</td>
                    return (
                      <td key={size}>
                        <input
                          className={finishedStyles.cellInput} value={quantities[variant.id] ?? ''} inputMode="numeric" placeholder="0"
                          onChange={(event) => setQuantities((current) => ({ ...current, [variant.id]: event.target.value }))}
                          aria-label={`Marras talla ${size} ${row.color}`}
                        />
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className={`${finishedStyles.balance} ${problems.length ? finishedStyles.balanceWarn : finishedStyles.balanceOk}`} role="status">
          <span>{typedTotal(quantities)} de {pending.marras} marras repartidas</span>
          <span>{problems[0] ?? 'El reparto cuadra con las marras.'}</span>
        </div>
        {(errors.detail || errors.lineas || errors.inspeccion) && <p className={styles.formError}>{errors.detail || errors.lineas || errors.inspeccion}</p>}
        <div className={styles.actions}>
          <button type="button" className={styles.secondaryBtn} onClick={onClose}>Cancelar</button>
          <button type="submit" className={styles.primaryBtn} disabled={saving || problems.length > 0}>{saving ? 'Guardando…' : 'Ingresar a liquidación'}</button>
        </div>
      </form>
    </Modal>
  )
}

/**
 * Producto terminado · Liquidación de marras (HU 6.4), ruta `/producto-terminado/liquidacion` (`producto_terminado.ver`): marras por ingresar,
 * existencias de liquidación por talla con su precio de remate y el libro de movimientos. Ingresar exige `producto_terminado.gestionar`.
 */
export default function LiquidationPage() {
  const { can } = useAuth()
  const canManage = can('producto_terminado.gestionar')
  const [pending, setPending] = useState(null)
  const [stock, setStock] = useState(null)
  const [movements, setMovements] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [entering, setEntering] = useState(null)

  const load = useCallback(() => {
    Promise.all([
      apiGet('/api/terminado/liquidacion/pendientes/'),
      apiGet('/api/terminado/liquidacion/existencias/'),
      apiGet('/api/terminado/liquidacion/movimientos/?limit=50'),
    ])
      .then(([nextPending, nextStock, nextMovements]) => {
        setPending(nextPending)
        setStock(nextStock)
        setMovements(nextMovements)
        setLoadError('')
      })
      .catch((error) => setLoadError(error.message))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const units = (stock ?? []).reduce((sum, row) => sum + row.cantidad, 0)
  const value = (stock ?? []).reduce((sum, row) => sum + row.cantidad * (row.precio_remate ?? 0), 0)

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <p className={styles.eyebrow}>Producto terminado</p>
        <h1>Liquidación de marras</h1>
        <p className={styles.subtitle}>
          Las marras de calidad se separan del inventario vendible, por talla y color. Se venden a precio de remate desde «Nueva venta»
          y las corregibles pueden mandarse una vez a reproceso desde Producción.
          {stock && <> En liquidación: <strong>{units}</strong> prendas, {money(value)} a precio de remate.</>}
        </p>
      </header>
      {loadError && <p className={styles.formError}>{loadError}</p>}

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Marras por ingresar</h2>
        {pending && pending.length === 0 && <p className={styles.empty}>No hay marras pendientes. Aparecen cuando una inspección registra marras.</p>}
        {pending && pending.length > 0 && (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr><th>Inspección</th><th>Lote</th><th>Referencia</th><th>Fecha</th><th className={styles.num}>Marras</th><th className={styles.num}>Remate c/u</th><th /></tr></thead>
              <tbody>
                {pending.map((row) => (
                  <tr key={row.id}>
                    <td><strong>{row.codigo}</strong></td>
                    <td>{row.lote_codigo}<div><TraceLink tipo="lote" codigo={row.lote_codigo}>Trazabilidad</TraceLink></div></td>
                    <td>{row.referencia_codigo}</td>
                    <td>{formatDate(row.fecha)}</td>
                    <td className={styles.num}>{row.marras}</td>
                    <td className={styles.num}>{row.precio_remate_unitario == null ? <span className={styles.muted}>Sin valorar</span> : money(row.precio_remate_unitario)}</td>
                    <td>{canManage ? <button type="button" className={styles.linkBtn} onClick={() => setEntering(row)}>Ingresar</button> : <span className={styles.muted}>Solo consulta</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Existencias en liquidación</h2>
        {stock && stock.length === 0 && <p className={styles.empty}>No hay marras en liquidación.</p>}
        {stock && stock.length > 0 && (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr><th>Referencia</th><th>Talla</th><th>Color</th><th className={styles.num}>Marras</th><th className={styles.num}>Remate c/u</th></tr></thead>
              <tbody>
                {stock.map((row) => (
                  <tr key={row.variante}>
                    <td>{row.referencia_codigo} · {row.referencia_nombre}</td>
                    <td>{row.talla}</td>
                    <td>{row.color}</td>
                    <td className={styles.num}>{row.cantidad}</td>
                    <td className={styles.num}>{row.precio_remate == null ? '—' : money(row.precio_remate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Movimientos recientes</h2>
        {movements && movements.length === 0 && <p className={styles.empty}>Todavía no hay movimientos de liquidación.</p>}
        {movements && movements.length > 0 && (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr><th>Fecha</th><th>Tipo</th><th>Talla y color</th><th className={styles.num}>Cantidad</th><th className={styles.num}>Saldo</th><th>Documento</th><th>Usuario</th></tr></thead>
              <tbody>
                {movements.map((row) => (
                  <tr key={row.id}>
                    <td>{formatDateTime(row.created_at)}</td>
                    <td>{row.tipo_nombre}</td>
                    <td>{row.referencia_codigo} {row.talla} {row.color}</td>
                    <td className={styles.num}>{row.cantidad > 0 ? `+${row.cantidad}` : row.cantidad}</td>
                    <td className={styles.num}>{row.saldo_despues}</td>
                    <td>{row.documento || '—'}</td>
                    <td>{row.usuario_nombre || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {entering && <LiquidationForm pending={entering} onClose={() => setEntering(null)} onSaved={() => { setEntering(null); load() }} />}
    </div>
  )
}

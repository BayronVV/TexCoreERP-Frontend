import { useCallback, useEffect, useState } from 'react'
import { apiGet, apiRequest } from '../../api/client'
import { useAuth } from '../../auth/session'
import Modal from '../ui/Modal'
import { useToast } from '../ui/toastContext'
import { fieldErrors, formatDate } from '../Inventory/labels'
import { money } from '../Sales/sales'
import styles from '../Inventory/Inventory.module.css'
import { closeBody, closeProblems, closeSummary, linesOf, reworkProblems, reworkStateLabel, typedTotal } from '../Finished/marras'
import TraceLink from '../Traceability/TraceLink'

const firstError = (error) => Object.values(fieldErrors(error))[0] ?? error.message

/**
 * Manda a reparar marras corregibles de una inspección, por talla, desde el stock de liquidación (un solo intento por prenda).
 * Usa `GET /api/terminado/liquidacion/existencias/?referencia=` y `POST /api/terminado/reprocesos/`.
 * @param {{source: object, onSaved: function(), onClose: function()}} props
 */
function ReworkForm({ source, onSaved, onClose }) {
  const notify = useToast()
  const [stock, setStock] = useState(null)
  const [quantities, setQuantities] = useState({})
  const [responsable, setResponsable] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    apiGet(`/api/terminado/liquidacion/existencias/?referencia=${source.referencia}`).then(setStock).catch((problem) => setError(problem.message))
  }, [source])

  const problems = reworkProblems({ disponibles: source.disponibles, stock, quantities, responsable })
  const submit = async (event) => {
    event.preventDefault()
    if (problems.length) return setError(problems[0])
    setSaving(true)
    try {
      const saved = await apiRequest('/api/terminado/reprocesos/', {
        method: 'POST', body: { inspeccion: source.inspeccion, responsable: responsable.trim(), lineas: linesOf(quantities) },
      })
      notify(`Reproceso ${saved.codigo}: ${saved.enviadas} prendas enviadas a reparar.`)
      onSaved()
    } catch (problem) {
      setError(firstError(problem))
      setSaving(false)
    }
  }

  return (
    <Modal title={`Reprocesar marras de ${source.codigo}`} onClose={onClose} wide>
      <form className={styles.form} onSubmit={submit} noValidate>
        <p className={styles.subtitle}>
          Lote {source.lote_codigo} · {source.referencia_codigo}. Corregibles por reprocesar: <strong>{source.disponibles}</strong>.
          Cada prenda tiene un solo intento: si no queda bien, se queda como marra definitiva.
        </p>
        {stock && stock.length === 0 && <p className={styles.empty}>No hay marras de esta referencia en liquidación.</p>}
        {stock && stock.length > 0 && (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr><th>Talla y color</th><th className={styles.num}>En liquidación</th><th className={styles.num}>A reparar</th></tr></thead>
              <tbody>
                {stock.map((row) => (
                  <tr key={row.variante}>
                    <td>{row.talla} {row.color}</td>
                    <td className={styles.num}>{row.cantidad}</td>
                    <td className={styles.num}>
                      <input
                        value={quantities[row.variante] ?? ''} inputMode="numeric" placeholder="0" size={4}
                        onChange={(event) => setQuantities((current) => ({ ...current, [row.variante]: event.target.value }))}
                        aria-label={`Reparar talla ${row.talla} ${row.color}`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <label className={styles.field}>
          Quién hace el reproceso
          <input value={responsable} onChange={(event) => setResponsable(event.target.value)} maxLength={120} placeholder="Ej. Taller de arreglos" />
        </label>
        <p className={styles.muted}>Seleccionadas: {typedTotal(quantities)} de {source.disponibles}</p>
        {error && <p className={styles.formError}>{error}</p>}
        <div className={styles.actions}>
          <button type="button" className={styles.secondaryBtn} onClick={onClose}>Cancelar</button>
          <button type="submit" className={styles.primaryBtn} disabled={saving || problems.length > 0} title={problems[0] ?? ''}>
            {saving ? 'Enviando…' : 'Mandar a reproceso'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

/**
 * Cierra un reproceso: las reparadas vuelven a primera calidad (a precio normal) y las demás a liquidación como marra definitiva.
 * Usa `POST /api/terminado/reprocesos/<id>/cerrar/`.
 * @param {{order: object, onSaved: function(), onClose: function()}} props
 */
function CloseForm({ order, onSaved, onClose }) {
  const notify = useToast()
  const [repaired, setRepaired] = useState({})
  const [cost, setCost] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const problems = closeProblems(order, repaired)
  const summary = closeSummary(order, repaired)

  const submit = async (event) => {
    event.preventDefault()
    if (problems.length) return setError(problems[0])
    if (!window.confirm(`${summary.fixed} vuelven a primera calidad y ${summary.failed} quedan como marra definitiva. ¿Cerrar ${order.codigo}?`)) return
    setSaving(true)
    try {
      await apiRequest(`/api/terminado/reprocesos/${order.id}/cerrar/`, { method: 'POST', body: closeBody(order, repaired, cost) })
      notify(`Reproceso ${order.codigo} cerrado.`)
      onSaved()
    } catch (problem) {
      setError(firstError(problem))
      setSaving(false)
    }
  }

  return (
    <Modal title={`Cerrar el reproceso ${order.codigo}`} onClose={onClose} wide>
      <form className={styles.form} onSubmit={submit} noValidate>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead><tr><th>Talla y color</th><th className={styles.num}>Enviadas</th><th className={styles.num}>Reparadas</th></tr></thead>
            <tbody>
              {order.lineas.map((line) => (
                <tr key={line.variante}>
                  <td>{line.talla} {line.color}</td>
                  <td className={styles.num}>{line.cantidad}</td>
                  <td className={styles.num}>
                    <input
                      value={repaired[line.variante] ?? ''} inputMode="numeric" placeholder="0" size={4}
                      onChange={(event) => setRepaired((current) => ({ ...current, [line.variante]: event.target.value }))}
                      aria-label={`Reparadas talla ${line.talla} ${line.color}`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <label className={styles.field}>
          Costo del reproceso en pesos (opcional; gasto del lote, no cambia el costo de las aptas)
          <input value={cost} onChange={(event) => setCost(event.target.value)} inputMode="numeric" placeholder="0" />
        </label>
        <p className={styles.muted}>Vuelven a primera: {summary.fixed} · Marra definitiva: {summary.failed}</p>
        {error && <p className={styles.formError}>{error}</p>}
        <div className={styles.actions}>
          <button type="button" className={styles.secondaryBtn} onClick={onClose}>Cancelar</button>
          <button type="submit" className={styles.primaryBtn} disabled={saving || problems.length > 0}>{saving ? 'Guardando…' : 'Cerrar reproceso'}</button>
        </div>
      </form>
    </Modal>
  )
}

/**
 * Producción · Reproceso de marras (HU 6.4), ruta `/produccion/reprocesos` (`produccion.ver`): marras corregibles por reprocesar y órdenes
 * de reproceso. Enviar y cerrar exige `produccion.gestionar`.
 */
export default function ReworkPage() {
  const { can } = useAuth()
  const canManage = can('produccion.gestionar')
  const [sources, setSources] = useState(null)
  const [orders, setOrders] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [sending, setSending] = useState(null)
  const [closing, setClosing] = useState(null)

  const load = useCallback(() => {
    Promise.all([apiGet('/api/terminado/reprocesos/reprocesables/'), apiGet('/api/terminado/reprocesos/?limit=100')])
      .then(([nextSources, nextOrders]) => { setSources(nextSources); setOrders(nextOrders); setLoadError('') })
      .catch((error) => setLoadError(error.message))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const done = () => { setSending(null); setClosing(null); load() }

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <p className={styles.eyebrow}>Producción y Trazabilidad</p>
        <h1>Reproceso de marras</h1>
        <p className={styles.subtitle}>
          Las marras corregibles (costura, botón, mancha removible…) se pueden reparar una vez. Las que quedan bien vuelven al inventario
          vendible a precio normal; las que no, se quedan en liquidación como marra definitiva.
        </p>
      </header>
      {loadError && <p className={styles.formError}>{loadError}</p>}

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Corregibles por reprocesar</h2>
        {sources && sources.length === 0 && <p className={styles.empty}>No hay marras corregibles en liquidación pendientes de reproceso.</p>}
        {sources && sources.length > 0 && (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr><th>Inspección</th><th>Lote</th><th>Referencia</th><th className={styles.num}>Corregibles</th><th /></tr></thead>
              <tbody>
                {sources.map((row) => (
                  <tr key={row.inspeccion}>
                    <td><strong>{row.codigo}</strong></td>
                    <td>{row.lote_codigo}<div><TraceLink tipo="lote" codigo={row.lote_codigo}>Trazabilidad</TraceLink></div></td>
                    <td>{row.referencia_codigo}</td>
                    <td className={styles.num}>{row.disponibles}</td>
                    <td>{canManage ? <button type="button" className={styles.linkBtn} onClick={() => setSending(row)}>Mandar a reproceso</button> : <span className={styles.muted}>Solo consulta</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Órdenes de reproceso</h2>
        {orders && orders.length === 0 && <p className={styles.empty}>Todavía no hay reprocesos.</p>}
        {orders && orders.length > 0 && (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr><th>Reproceso</th><th>Lote</th><th>Fecha</th><th>Responsable</th><th className={styles.num}>Enviadas</th><th>Estado</th><th className={styles.num}>Costo</th><th /></tr></thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td><strong>{order.codigo}</strong><div className={styles.muted}>{order.inspeccion_codigo}</div></td>
                    <td>{order.lote_codigo} · {order.referencia_codigo}</td>
                    <td>{formatDate(order.fecha)}</td>
                    <td>{order.responsable}</td>
                    <td className={styles.num}>{order.enviadas}</td>
                    <td>{reworkStateLabel(order)}</td>
                    <td className={styles.num}>{order.costo_reproceso == null ? '—' : money(order.costo_reproceso)}</td>
                    <td>{order.estado === 'ABIERTA' && canManage && <button type="button" className={styles.linkBtn} onClick={() => setClosing(order)}>Cerrar</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {sending && <ReworkForm source={sending} onClose={() => setSending(null)} onSaved={done} />}
      {closing && <CloseForm order={closing} onClose={() => setClosing(null)} onSaved={done} />}
    </div>
  )
}

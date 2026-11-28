import { useCallback, useEffect, useState } from 'react'
import { apiGet, apiRequest } from '../../api/client'
import { useAuth } from '../../auth/session'
import ListPager from '../ui/ListPager'
import Modal from '../ui/Modal'
import { usePersistedFilters } from '../ui/usePersistedFilters'
import { fieldErrors, formatDate } from '../Inventory/labels'
import { money } from '../Sales/sales'
import { useToast } from '../ui/toastContext'
import styles from '../Inventory/Inventory.module.css'
import qualityStyles from './Quality.module.css'
import InspectionForm from './InspectionForm'
import { flawedPercent } from './quality'
import TraceLink from '../Traceability/TraceLink'

/**
 * Valoración de la inspección (HU 6.4): costo de fábrica por prenda, costo por apta y precio de remate de las marras.
 * Con costo incompleto muestra el aviso y no inventa valores.
 * @param {{inspection: object}} props
 */
function Valuation({ inspection }) {
  if (!inspection.costo_completo && inspection.costo_fabrica_unitario == null) {
    return <p className={qualityStyles.note}>Costo incompleto: {inspection.advertencias || 'falta la liquidación de la orden.'} No se valoraron las prendas.</p>
  }
  return (
    <dl className={qualityStyles.lotInfo}>
      <div><dt>Costo de fábrica por prenda</dt><dd>{money(inspection.costo_fabrica_unitario)}</dd></div>
      <div><dt>Costo por apta</dt><dd>{inspection.costo_apta == null ? '—' : money(inspection.costo_apta)}</dd></div>
      <div><dt>Precio de remate por marra</dt><dd>{money(inspection.costo_fabrica_unitario)} · valor en libros $0</dd></div>
      <div><dt>Remate de las marras</dt><dd>{money(inspection.valor_remate_total)}</dd></div>
      {inspection.advertencias && <div><dt>Aviso</dt><dd>{inspection.advertencias}</dd></div>}
    </dl>
  )
}

/**
 * Anula una inspección mal digitada para volver a registrarla (HU 6.4): pide el motivo y solo se ofrece si no tiene consumo
 * posterior (ingreso, liquidación ni reproceso). Usa `POST /api/calidad/inspecciones/<id>/anular/`.
 * @param {{inspection: object, onAnnulled: function()}} props
 */
function AnnulForm({ inspection, onAnnulled }) {
  const notify = useToast()
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const reason = motivo.trim()
  const submit = async (event) => {
    event.preventDefault()
    if (reason.length < 10) return setError('Escribe el motivo (mínimo 10 caracteres).')
    if (!window.confirm(`Vas a anular la inspección ${inspection.codigo}. El lote ${inspection.lote_codigo} vuelve a quedar por inspeccionar.`)) return
    setSaving(true)
    try {
      await apiRequest(`/api/calidad/inspecciones/${inspection.id}/anular/`, { method: 'POST', body: { motivo: reason } })
      notify(`Inspección ${inspection.codigo} anulada: vuelve a registrarla.`)
      onAnnulled()
    } catch (problem) {
      setError(Object.values(fieldErrors(problem))[0] ?? problem.message)
      setSaving(false)
    }
  }
  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <p className={styles.subhead}>¿Se digitó mal? Anúlala y regístrala de nuevo</p>
      <label className={styles.field}>
        Motivo de la anulación
        <input value={motivo} onChange={(event) => setMotivo(event.target.value)} maxLength={255} placeholder="Ej. Se digitaron mal las aptas" />
      </label>
      {error && <p className={styles.formError}>{error}</p>}
      <div className={styles.actions}>
        <button type="submit" className={styles.dangerBtn} disabled={saving || reason.length < 10}>
          {saving ? 'Anulando…' : 'Anular inspección'}
        </button>
      </div>
    </form>
  )
}

/**
 * Detalle de una inspección registrada: resumen, valoración y marras por defecto. No se edita: si se digitó mal, se anula con motivo.
 * @param {{inspection: object, onClose: function(), canManage: boolean, onAnnulled: function()}} props
 */
function InspectionDetail({ inspection, onClose, canManage, onAnnulled }) {
  return (
    <Modal title={`Inspección ${inspection.codigo}`} onClose={onClose} wide>
      <dl className={qualityStyles.lotInfo}>
        <div><dt>Lote</dt><dd>{inspection.lote_codigo} · <TraceLink tipo="lote" codigo={inspection.lote_codigo} /></dd></div>
        <div><dt>Orden</dt><dd>{inspection.orden_codigo} · {inspection.referencia_nombre}</dd></div>
        <div><dt>Lavandería</dt><dd>{inspection.lavanderia_nombre}</dd></div>
        <div><dt>Fecha</dt><dd>{formatDate(inspection.fecha)}</dd></div>
        <div><dt>Inspector</dt><dd>{inspection.inspector_nombre || '—'}</dd></div>
        <div><dt>Recibidas</dt><dd>{inspection.cantidad_recibida}</dd></div>
        <div><dt>Aptas</dt><dd>{inspection.aptas}</dd></div>
        <div><dt>Marras</dt><dd>{inspection.marras} ({flawedPercent(inspection.marras, inspection.cantidad_recibida)})</dd></div>
      </dl>
      <p className={styles.subhead}>Valoración</p>
      <Valuation inspection={inspection} />
      {inspection.detalle.length === 0 ? (
        <p className={styles.empty}>Sin marras: todas las prendas fueron aptas.</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead><tr><th>Defecto</th><th>Tipo</th><th className={styles.num}>Cantidad</th><th>Nota</th></tr></thead>
            <tbody>
              {inspection.detalle.map((row) => (
                <tr key={row.id}>
                  <td>{row.defecto_nombre}</td>
                  <td><span className={`${styles.badge} ${row.corregible ? styles.badgeWarn : styles.badgeDanger}`}>{row.corregible ? 'Corregible' : 'Incorregible'}</span></td>
                  <td className={styles.num}>{row.cantidad}</td>
                  <td className={qualityStyles.noteCell}>{row.nota || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {inspection.observaciones && <p className={qualityStyles.note}>Observaciones: {inspection.observaciones}</p>}
      {canManage && inspection.anulable && <AnnulForm inspection={inspection} onAnnulled={onAnnulled} />}
    </Modal>
  )
}

const INSPECTION_FILTERS = {
  q: '',
  referencia: '',
  lote: '',
  orden: '',
  responsable: '',
  estado: '',
  desde: '',
  hasta: '',
}

/**
 * Control de calidad · Inspecciones (TE-59 / TE-177), ruta `/calidad/inspecciones` (`calidad.ver`): lotes por inspeccionar e historial paginado con filtros combinables.
 */
export default function InspectionsPage() {
  const { can } = useAuth()
  const canManage = can('calidad.gestionar')
  const [pending, setPending] = useState(null)
  const [references, setReferences] = useState([])
  const [historyPage, setHistoryPage] = useState(null)
  const {
    filters,
    page,
    pageSize,
    activeCount,
    setFilter,
    setPage,
    setPageSize,
    clearFilters,
  } = usePersistedFilters('texcore_filters_inspections', INSPECTION_FILTERS)
  const [loadError, setLoadError] = useState('')
  const [inspecting, setInspecting] = useState(null)
  const [viewing, setViewing] = useState(null)

  const loadPending = useCallback(() => {
    apiGet('/api/calidad/pendientes/?limit=200').then((data) => (setPending(data), setLoadError(''))).catch((error) => { setPending(null); setLoadError(error.message) })
  }, [])

  const loadHistory = useCallback(() => {
    const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) })
    if (filters.q.trim()) params.set('q', filters.q.trim())
    if (filters.referencia) params.set('referencia', filters.referencia)
    if (filters.lote.trim()) params.set('lote_codigo', filters.lote.trim())
    if (filters.orden.trim()) params.set('orden_codigo', filters.orden.trim())
    if (filters.responsable.trim()) params.set('responsable', filters.responsable.trim())
    if (filters.estado) params.set('estado', filters.estado)
    if (filters.desde) params.set('desde', filters.desde)
    if (filters.hasta) params.set('hasta', filters.hasta)
    apiGet(`/api/calidad/inspecciones/?${params}`)
      .then((data) => (setHistoryPage(data), setLoadError('')))
      .catch((error) => { setHistoryPage(null); setLoadError(error.message) })
  }, [filters, page, pageSize])

  useEffect(() => {
    const timer = setTimeout(loadHistory, 250)
    return () => clearTimeout(timer)
  }, [loadHistory])

  useEffect(() => {
    loadPending()
    apiGet('/api/referencias/?limit=200').then(setReferences).catch(() => {})
  }, [loadPending])

  const history = historyPage?.results ?? null

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <p className={styles.eyebrow}>Control de calidad</p>
        <h1>Inspecciones</h1>
        <p className={styles.subtitle}>
          Revisa cada lote que volvió de lavandería: cuántas prendas son aptas y cuántas marras, y por qué defecto. Las aptas
          más las marras deben sumar exactamente lo recibido, y una inspección no se puede editar después.
        </p>
      </header>

      {loadError && <p className={styles.formError}>{loadError}</p>}

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Lotes por inspeccionar</h2>
        {pending && pending.length === 0 && <p className={styles.empty}>No hay lotes pendientes. Aparecen aquí cuando se recibe una remisión de lavandería.</p>}
        {pending && pending.length > 0 && (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr><th>Lote</th><th>Orden</th><th>Referencia</th><th>Lavandería</th><th>Recepción</th><th className={styles.num}>Recibidas</th><th /></tr>
              </thead>
              <tbody>
                {pending.map((lot) => (
                  <tr key={lot.id}>
                    <td><strong>{lot.codigo}</strong></td>
                    <td>{lot.orden_codigo}</td>
                    <td>{lot.referencia_nombre}</td>
                    <td>{lot.lavanderia_nombre}</td>
                    <td>{lot.recepcion_codigo} · {formatDate(lot.fecha_recepcion)}</td>
                    <td className={styles.num}>{lot.cantidad_recibida}</td>
                    <td>
                      {canManage
                        ? <button type="button" className={styles.linkBtn} onClick={() => setInspecting(lot)}>Inspeccionar</button>
                        : <span className={styles.muted}>Solo consulta</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Inspecciones registradas</h2>
        <div className={styles.filters}>
          <input type="search" placeholder="Inspección, lote, orden o referencia" value={filters.q} onChange={(event) => setFilter('q', event.target.value)} aria-label="Buscar inspecciones" />
          <select value={filters.referencia} onChange={(event) => setFilter('referencia', event.target.value)} aria-label="Filtrar por referencia">
            <option value="">Todas las referencias</option>
            {references.map((ref) => <option key={ref.id} value={ref.id}>{ref.codigo} · {ref.nombre}</option>)}
          </select>
          <select value={filters.estado} onChange={(event) => setFilter('estado', event.target.value)} aria-label="Filtrar por resultado">
            <option value="">Con y sin marras</option>
            <option value="CON_MARRAS">Con marras</option>
            <option value="SIN_MARRAS">Sin marras (100% aptas)</option>
          </select>
          <input type="text" placeholder="Código de lote" value={filters.lote} onChange={(event) => setFilter('lote', event.target.value)} aria-label="Filtrar por lote" />
          <input type="text" placeholder="Código de orden" value={filters.orden} onChange={(event) => setFilter('orden', event.target.value)} aria-label="Filtrar por orden" />
          <input type="text" placeholder="Inspector / responsable" value={filters.responsable} onChange={(event) => setFilter('responsable', event.target.value)} aria-label="Filtrar por inspector" />
          <label>Desde <input type="date" value={filters.desde} onChange={(event) => setFilter('desde', event.target.value)} /></label>
          <label>Hasta <input type="date" value={filters.hasta} onChange={(event) => setFilter('hasta', event.target.value)} /></label>
        </div>
        <div className={styles.filterSummary}>
          <span>{historyPage ? `${historyPage.count.toLocaleString('es-CO')} inspección(es) encontradas` : 'Consultando inspecciones…'}</span>
          {activeCount > 0 && (
            <button type="button" className={styles.secondaryBtn} onClick={clearFilters}>
              Limpiar filtros ({activeCount})
            </button>
          )}
        </div>
        {history && history.length === 0 && <p className={styles.empty}>{activeCount > 0 ? 'Ninguna inspección coincide con los filtros.' : 'Todavía no hay inspecciones registradas.'}</p>}
        {history && history.length > 0 && (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Inspección</th><th>Lote</th><th>Referencia</th><th>Fecha</th><th className={styles.num}>Recibidas</th>
                  <th className={styles.num}>Aptas</th><th className={styles.num}>Marras</th><th className={styles.num}>% marras</th>
                  <th className={styles.num}>Costo por apta</th><th>Inspector</th><th />
                </tr>
              </thead>
              <tbody>
                {history.map((item) => (
                  <tr key={item.id}>
                    <td><strong>{item.codigo}</strong></td>
                    <td>{item.lote_codigo}<div><TraceLink tipo="lote" codigo={item.lote_codigo}>Trazabilidad</TraceLink></div></td>
                    <td>{item.referencia_nombre}</td>
                    <td>{formatDate(item.fecha)}</td>
                    <td className={styles.num}>{item.cantidad_recibida}</td>
                    <td className={styles.num}>{item.aptas}</td>
                    <td className={styles.num}>{item.marras}</td>
                    <td className={styles.num}>{flawedPercent(item.marras, item.cantidad_recibida)}</td>
                    <td className={styles.num}>{item.costo_apta == null ? <span className={styles.muted} title={item.advertencias}>Incompleto</span> : money(item.costo_apta)}</td>
                    <td>{item.inspector_nombre || '—'}</td>
                    <td><button type="button" className={styles.linkBtn} onClick={() => setViewing(item)}>Ver</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {historyPage && (
          <ListPager
            count={historyPage.count}
            page={historyPage.page}
            pageSize={historyPage.page_size}
            totalPages={historyPage.total_pages}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            noun="inspecciones"
          />
        )}
      </section>

      {inspecting && (
        <InspectionForm
          lot={inspecting} onClose={() => setInspecting(null)}
          onSaved={() => { setInspecting(null); loadPending(); loadHistory() }}
        />
      )}
      {viewing && (
        <InspectionDetail
          inspection={viewing} canManage={canManage} onClose={() => setViewing(null)}
          onAnnulled={() => { setViewing(null); loadPending(); loadHistory() }}
        />
      )}
    </div>
  )
}

import { useState, useEffect, useCallback, useMemo } from 'react'
import { supabase } from '../../supabase'
import toast from 'react-hot-toast'
import { Card, Boton } from '../ui'
import { fmtGLS, fmtFecha, exportarCSV, inputS, labelS } from '../../utils/stock'

const AZUL = '#0033A0'
const GRIS = '#6B7280'

const ACCION_META = {
  REGISTRO:               { icon: '📝', color: '#16A34A', label: 'Registro' },
  ACTUALIZACION:          { icon: '✏️', color: '#0057D8', label: 'Actualización' },
  SOLICITUD:              { icon: '📥', color: '#7C3AED', label: 'Solicitud P2P' },
  CESION_APROBADA:        { icon: '✅', color: '#16A34A', label: 'Cesión aprobada' },
  CESION_RECHAZADA:       { icon: '🚫', color: '#DC2626', label: 'Cesión rechazada' },
  REASIGNACION:           { icon: '⚖️', color: '#0033A0', label: 'Reasignación' },
  COMPENSACION:           { icon: '🔁', color: '#0891B2', label: 'Compensación' },
  CANCELACION:            { icon: '🗑️', color: '#DC2626', label: 'Anulación' },
  ADICIONAL:              { icon: '➕', color: '#D97706', label: 'Adicional proveedor' },
  ADELANTO:               { icon: '⏩', color: '#0891B2', label: 'Adelanto proveedor' },
  ANULACION_MOVIMIENTO:   { icon: '↩️', color: '#92400E', label: 'Asiento anulado' },
}

const CAMPO_LABELS = {
  cantidad: 'Cantidad', fecha_inicio: 'Fecha inicio', fecha_fin: 'Fecha fin', tipo_cuota: 'Tipo de cuota',
  observaciones: 'Observaciones', compensacion: 'Compensación', id_planta_alterna: 'Planta alterna',
  cantidad_compensada: 'Cant. compensada', dias_calendario: 'Días calendario', dias_operativos: 'Días operativos',
  bdc: 'BDC', bdo: 'BDO', cantidad_reasignada: 'Reasignado', cantidad_adicional: 'Adicional', cantidad_adelanto: 'Adelanto',
}

const hace30dias = () => new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString().slice(0, 10)

export default function HistorialCuotas({ onVolver }) {
  const [fuente, setFuente] = useState('todas')
  const [accion, setAccion] = useState('')
  const [fPlanta, setFPlanta] = useState('')
  const [fProducto, setFProducto] = useState('')
  const [fAsesor, setFAsesor] = useState('')
  const [desde, setDesde] = useState(hace30dias())
  const [hasta, setHasta] = useState(new Date().toISOString().slice(0, 10))
  const [texto, setTexto] = useState('')
  const [soloLotes, setSoloLotes] = useState(false)
  const [rows, setRows] = useState([])
  const [cargando, setCargando] = useState(true)
  const [expandido, setExpandido] = useState(null)
  const [visibles, setVisibles] = useState(60)

  const [plantas, setPlantas] = useState([])
  const [productos, setProductos] = useState([])
  const [asesores, setAsesores] = useState([])

  useEffect(() => {
    (async () => {
      const [p, pr, u] = await Promise.all([
        supabase.from('plantas').select('nombre').eq('activo', true).order('nombre'),
        supabase.from('productos').select('nombre').eq('activo', true).order('nombre'),
        supabase.from('usuarios').select('nombre_completo').eq('activo', true).order('nombre_completo'),
      ])
      setPlantas(p.data || []); setProductos(pr.data || []); setAsesores(u.data || [])
    })()
  }, [])

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const desdeISO = desde ? new Date(desde + 'T00:00:00').toISOString() : undefined
      const hastaISO = hasta ? new Date(hasta + 'T23:59:59').toISOString() : undefined
      const proms = []
      if (fuente !== 'bdc') {
        let q = supabase.from('cuotas_historial')
          .select('*, usuarios:usuario_id ( nombre_completo ), cuotas ( id, tipo_registro, id_planta, id_producto, id_asesor, planta:plantas ( nombre ), producto:productos ( nombre ), asesor:usuarios!id_asesor ( nombre_completo ) )')
          .order('created_at', { ascending: false }).limit(800)
        if (desdeISO) q = q.gte('created_at', desdeISO)
        if (hastaISO) q = q.lte('created_at', hastaISO)
        proms.push(q.then(({ data }) => (data || []).map((h) => ({
          id: h.id, fuente: 'CUOTA', accion: h.accion, criterio: h.criterio || null, lote_id: h.lote_id || null,
          detalle: h.detalle, created_at: h.created_at, campos: h.campos_modificados || null,
          usuario: h.usuarios?.nombre_completo || 'Sistema',
          ctx: {
            planta: h.cuotas?.planta?.nombre || '—',
            producto: h.cuotas?.producto?.nombre || '—',
            asesor: h.cuotas?.asesor?.nombre_completo || (h.cuotas?.tipo_registro === 'planta' ? 'Cuota de planta' : '—'),
          },
        }))))
      }
      if (fuente !== 'cuotas') {
        let q = supabase.from('bdc_historial')
          .select('*, usuarios:usuario_id ( nombre_completo ), bdc ( id, id_planta, id_grupo_producto, planta:plantas ( nombre ), grupo:grupos_productos ( nombre ) )')
          .order('created_at', { ascending: false }).limit(800)
        if (desdeISO) q = q.gte('created_at', desdeISO)
        if (hastaISO) q = q.lte('created_at', hastaISO)
        proms.push(q.then(({ data }) => (data || []).map((h) => ({
          id: h.id, fuente: 'BDC', accion: h.accion, criterio: h.criterio || null, lote_id: h.lote_id || null,
          detalle: h.detalle, created_at: h.created_at, campos: h.campos_modificados || null,
          usuario: h.usuarios?.nombre_completo || 'Sistema',
          ctx: { planta: h.bdc?.planta?.nombre || '—', producto: h.bdc?.grupo?.nombre || '—', asesor: 'BDC' },
        }))))
      }
      const resultados = await Promise.all(proms)
      const juntas = resultados.flat().sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      setRows(juntas)
    } catch (e) {
      toast.error('Error al cargar historial: ' + e.message)
    } finally {
      setCargando(false)
    }
  }, [fuente, desde, hasta])

  useEffect(() => { cargar() }, [cargar])

  const preFiltradas = useMemo(() => rows.filter((r) => {
    if (fPlanta && r.ctx.planta !== fPlanta) return false
    if (fProducto && r.ctx.producto !== fProducto) return false
    if (fAsesor && r.ctx.asesor !== fAsesor) return false
    if (soloLotes && !(r.lote_id && r.accion === 'REASIGNACION')) return false
    if (texto) {
      const blob = `${r.detalle} ${r.usuario} ${r.ctx.planta} ${r.ctx.producto} ${r.ctx.asesor} ${r.criterio || ''}`.toLowerCase()
      if (!blob.includes(texto.toLowerCase())) return false
    }
    return true
  }), [rows, fPlanta, fProducto, fAsesor, soloLotes, texto])

  const conteos = useMemo(() => {
    const m = {}
    preFiltradas.forEach((r) => { m[r.accion] = (m[r.accion] || 0) + 1 })
    return m
  }, [preFiltradas])

  const filtradas = useMemo(() => (accion ? preFiltradas.filter((r) => r.accion === accion) : preFiltradas), [preFiltradas, accion])

  const porDia = useMemo(() => {
    const g = {}
    filtradas.slice(0, visibles).forEach((r) => {
      const d = r.created_at.slice(0, 10)
      ;(g[d] = g[d] || []).push(r)
    })
    return Object.entries(g)
  }, [filtradas, visibles])

  const Diff = ({ campos }) => {
    if (!campos || !Object.keys(campos).length) return <p style={{ color: GRIS, fontSize: 12, margin: '6px 0 0' }}>Sin detalle de campos.</p>
    return (
      <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 8, fontSize: 12 }}>
        <tbody>
          {Object.entries(campos).map(([k, v]) => {
            if (k === 'periodo_fin' || k === 'lote_original') return null
            if (k === 'delta') {
              return (
                <tr key={k} style={{ borderBottom: '1px solid #f3f4f6' }}>
                  <td style={{ padding: '6px 8px', fontWeight: 700, color: '#374151' }}>Movimiento</td>
                  <td style={{ padding: '6px 8px', fontWeight: 800, color: Number(v) > 0 ? '#16A34A' : '#DC2626' }}>
                    {Number(v) > 0 ? '+' : ''}{fmtGLS(v)} GLS {campos.base_antes !== undefined ? `(base ${fmtGLS(campos.base_antes)} → ${fmtGLS(campos.base_despues)})` : ''}
                  </td>
                </tr>
              )
            }
            const antes = v && typeof v === 'object' ? v.antes : v
            const despues = v && typeof v === 'object' ? v.despues : v
            return (
              <tr key={k} style={{ borderBottom: '1px solid #f3f4f6' }}>
                <td style={{ padding: '6px 8px', fontWeight: 700, color: '#374151' }}>{CAMPO_LABELS[k] || k}</td>
                <td style={{ padding: '6px 8px' }}>
                  <span style={{ color: '#DC2626', textDecoration: 'line-through' }}>{String(antes ?? '—')}</span>
                  {' → '}
                  <span style={{ color: '#16A34A', fontWeight: 700 }}>{String(despues ?? '—')}</span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    )
  }

  return (
    <Card style={{ padding: '26px', maxWidth: '1200px', margin: '0 auto' }}>
      <h2 style={{ color: AZUL, marginBottom: '6px', textAlign: 'center' }}>Historial de Movimientos</h2>
      <p style={{ color: GRIS, fontSize: '13px', textAlign: 'center', marginBottom: '18px' }}>
        Línea de tiempo unificada de cuotas y BDC: registros, ediciones, cesiones P2P, rebalanceos, compensaciones y otorgamientos del proveedor.
      </p>

      {/* Filtros */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px', marginBottom: '14px' }}>
        <div><label style={labelS}>Fuente</label>
          <select style={inputS} value={fuente} onChange={(e) => setFuente(e.target.value)}>
            <option value="todas">Todas</option><option value="cuotas">Solo Cuotas</option><option value="bdc">Solo BDC</option>
          </select>
        </div>
        <div><label style={labelS}>Planta</label>
          <select style={inputS} value={fPlanta} onChange={(e) => setFPlanta(e.target.value)}>
            <option value="">Todas</option>{plantas.map((p) => <option key={p.nombre} value={p.nombre}>{p.nombre}</option>)}
          </select>
        </div>
        <div><label style={labelS}>Producto / Grupo</label>
          <select style={inputS} value={fProducto} onChange={(e) => setFProducto(e.target.value)}>
            <option value="">Todos</option>{productos.map((p) => <option key={p.nombre} value={p.nombre}>{p.nombre}</option>)}
          </select>
        </div>
        <div><label style={labelS}>Asesor</label>
          <select style={inputS} value={fAsesor} onChange={(e) => setFAsesor(e.target.value)}>
            <option value="">Todos</option>{asesores.map((a) => <option key={a.nombre_completo} value={a.nombre_completo}>{a.nombre_completo}</option>)}
          </select>
        </div>
        <div><label style={labelS}>Desde</label><input type="date" style={inputS} value={desde} onChange={(e) => setDesde(e.target.value)} /></div>
        <div><label style={labelS}>Hasta</label><input type="date" style={inputS} value={hasta} onChange={(e) => setHasta(e.target.value)} /></div>
        <div style={{ gridColumn: 'span 2' }}><label style={labelS}>Buscar en detalle / usuario</label>
          <input style={inputS} placeholder="Escribe para filtrar…" value={texto} onChange={(e) => setTexto(e.target.value)} />
        </div>
      </div>

      {/* Chips de acción + toggles */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '16px' }}>
        {Object.entries(conteos).sort((a, b) => b[1] - a[1]).map(([a, n]) => {
          const m = ACCION_META[a] || { icon: '•', color: GRIS, label: a }
          const activo = accion === a
          return (
            <button key={a} onClick={() => { setAccion(activo ? '' : a); setVisibles(60) }} style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 999,
              fontSize: 12, fontWeight: 700, cursor: 'pointer',
              border: activo ? `2px solid ${m.color}` : '1px solid #d1d5db',
              background: activo ? m.color : 'white', color: activo ? 'white' : '#374151',
            }}>
              <span>{m.icon}</span>{m.label} <span style={{ opacity: 0.85 }}>({n})</span>
            </button>
          )
        })}
        <button onClick={() => { setSoloLotes((v) => !v); setVisibles(60) }} style={{
          marginLeft: 'auto', padding: '5px 12px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer',
          border: soloLotes ? '2px solid #0033A0' : '1px solid #d1d5db', background: soloLotes ? AZUL : 'white', color: soloLotes ? 'white' : '#374151',
        }}>⚖️ Solo rebalanceos</button>
        <Boton variante="outline" onClick={cargar}>🔄</Boton>
        <Boton variante="outline" onClick={() => { exportarCSV('historial_stock', [
          { label: 'Fecha', valor: (r) => r.created_at }, { label: 'Fuente', valor: (r) => r.fuente },
          { label: 'Acción', valor: (r) => r.accion }, { label: 'Criterio', valor: (r) => r.criterio || '' },
          { label: 'Lote', valor: (r) => r.lote_id || '' }, { label: 'Usuario', valor: (r) => r.usuario },
          { label: 'Planta', valor: (r) => r.ctx.planta }, { label: 'Producto', valor: (r) => r.ctx.producto },
          { label: 'Asesor', valor: (r) => r.ctx.asesor }, { label: 'Detalle', valor: (r) => r.detalle },
        ], filtradas); toast.success('CSV exportado') }}>📥 CSV</Boton>
      </div>

      {/* Línea de tiempo */}
      {cargando ? (
        <p style={{ textAlign: 'center', color: GRIS, padding: '40px' }}>Cargando historial…</p>
      ) : filtradas.length === 0 ? (
        <p style={{ textAlign: 'center', color: GRIS, padding: '40px' }}>No hay movimientos para los filtros seleccionados.</p>
      ) : (
        <>
          {porDia.map(([dia, items]) => (
            <div key={dia} style={{ marginBottom: '22px' }}>
              <div style={{ position: 'sticky', top: 0, zIndex: 5, background: '#F9FAFB', border: '1px solid #e5e7eb', borderRadius: 8, padding: '6px 12px', fontSize: 12, fontWeight: 800, color: '#374151', marginBottom: 10 }}>
                📅 {fmtFecha(dia)} · {items.length} movimiento(s)
              </div>
              <div style={{ display: 'grid', gap: 10 }}>
                {items.map((r) => {
                  const m = ACCION_META[r.accion] || { icon: '•', color: GRIS, label: r.accion }
                  const abierto = expandido === r.id
                  return (
                    <div key={r.id} style={{ border: '1px solid #e5e7eb', borderLeft: `5px solid ${m.color}`, borderRadius: 10, background: 'white', padding: '12px 14px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                        <strong style={{ color: m.color, fontSize: 13 }}>
                          {m.icon} {m.label}
                          {r.criterio && <span style={{ marginLeft: 8, background: '#EFF6FF', color: AZUL, borderRadius: 999, padding: '2px 8px', fontSize: 10, fontWeight: 800 }}>{r.criterio}</span>}
                          {r.lote_id && <span style={{ marginLeft: 6, background: '#F3F4F6', color: GRIS, borderRadius: 999, padding: '2px 8px', fontSize: 10, fontWeight: 700 }}>lote {r.lote_id.slice(0, 6)}</span>}
                          <span style={{ marginLeft: 8, background: r.fuente === 'BDC' ? '#F5F3FF' : '#F0FDF4', color: r.fuente === 'BDC' ? '#6D28D9' : '#15803D', borderRadius: 999, padding: '2px 8px', fontSize: 10, fontWeight: 800 }}>{r.fuente}</span>
                        </strong>
                        <span style={{ color: GRIS, fontSize: 11 }}>{new Date(r.created_at).toLocaleString('es-PE', { hour: '2-digit', minute: '2-digit' })} · {r.usuario}</span>
                      </div>
                      <div style={{ fontSize: 12, color: GRIS, margin: '4px 0' }}>{r.ctx.planta} · {r.ctx.producto} · {r.ctx.asesor}</div>
                      <div style={{ fontSize: 13, color: '#374151' }}>{r.detalle}</div>
                      <button onClick={() => setExpandido(abierto ? null : r.id)} style={{ marginTop: 8, border: '1px solid #d1d5db', background: 'white', borderRadius: 6, padding: '3px 10px', fontSize: 11, fontWeight: 700, cursor: 'pointer', color: '#374151' }}>
                        {abierto ? 'Ocultar cambios' : 'Ver cambios'}
                      </button>
                      {abierto && <Diff campos={r.campos} />}
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
          {filtradas.length > visibles && (
            <div style={{ textAlign: 'center', marginTop: 10 }}>
              <Boton variante="outline" onClick={() => setVisibles(v => v + 60)}>Cargar más ({filtradas.length - visibles} restantes)</Boton>
            </div>
          )}
        </>
      )}
    </Card>
  )
}
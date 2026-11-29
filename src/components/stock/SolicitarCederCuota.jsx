import { useState, useEffect, useCallback, useMemo } from 'react'
import { supabase } from '../../supabase'
import toast from 'react-hot-toast'
import { Card, Boton } from '../ui'
import { calcularDisponible, fmtGLS, fmtFecha, solapan } from '../../utils/stock'

const AZUL = '#0033A0'
const VERDE = '#16A34A'
const AMBAR = '#D97706'
const ROJO = '#DC2626'
const GRIS = '#6B7280'

const inputS = { width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', backgroundColor: 'white', color: 'black', boxSizing: 'border-box' }
const labelS = { display: 'block', marginBottom: '6px', fontWeight: 700, fontSize: '13px', color: '#374151' }
const overlayS = { position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000, padding: '20px' }
const thS = { padding: '12px 14px', textAlign: 'left', fontSize: '12px', fontWeight: 800, letterSpacing: '0.4px', whiteSpace: 'nowrap' }
const tdS = { padding: '12px 14px', fontSize: '13px', color: '#374151', whiteSpace: 'nowrap' }

const ESTADO_BADGE = {
  pendiente:  { bg: '#FEF3C7', color: '#92400E', texto: 'Pendiente' },
  aprobada:   { bg: '#DCFCE7', color: '#166534', texto: 'Aprobada' },
  rechazada:  { bg: '#FEE2E2', color: '#991B1B', texto: 'Rechazada' },
  cancelada:  { bg: '#F3F4F6', color: '#374151', texto: 'Cancelada' },
}

const hace = (iso) => {
  if (!iso) return '—'
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (min < 1) return 'ahora'
  if (min < 60) return `hace ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `hace ${h} h`
  return `hace ${Math.floor(h / 24)} d`
}

const hoyISO = () => new Date().toISOString().slice(0, 10)

export default function SolicitarCederCuota({ onVolver, rol, sesion }) {
  const yo = sesion?.user?.id
  const [tab, setTab] = useState('dispo')
  const [cuotasView, setCuotasView] = useState([])
  const [pendAll, setPendAll] = useState([])
  const [solicitudes, setSolicitudes] = useState([])
  const [cargando, setCargando] = useState(true)

  const [fPlanta, setFPlanta] = useState('')
  const [fProducto, setFProducto] = useState('')
  const [fGrupo, setFGrupo] = useState('')
  const [fDesde, setFDesde] = useState('')
  const [fHasta, setFHasta] = useState('')

  const [drawer, setDrawer] = useState(null)      // cuota origen elegida
  const [dDestino, setDDestino] = useState('')
  const [dCantidad, setDCantidad] = useState('')
  const [dMotivo, setDMotivo] = useState('')
  const [modalAprobar, setModalAprobar] = useState(null)
  const [modalRechazar, setModalRechazar] = useState(null)
  const [rMotivo, setRMotivo] = useState('')
  const [guardando, setGuardando] = useState(false)

  const mapaCuotas = useMemo(() => {
    const m = {}
    cuotasView.forEach((c) => { m[c.id] = c })
    return m
  }, [cuotasView])

  const reservedMap = useMemo(() => {
    const m = {}
    pendAll.forEach((s) => { m[s.id_cuota_origen] = (m[s.id_cuota_origen] || 0) + Number(s.cantidad_solicitada || 0) })
    return m
  }, [pendAll])

  const disp = (c) => calcularDisponible(c)
  const reserved = (id) => reservedMap[id] || 0
  const cedible = (c) => Math.max(0, disp(c) - reserved(c.id))

  const cargar = useCallback(async () => {
    if (!yo) return
    setCargando(true)
    const [cv, pa, so] = await Promise.all([
      supabase.from('vw_cuotas_asesor').select('*'),
      supabase.from('cuotas_solicitudes').select('id, id_cuota_origen, cantidad_solicitada').eq('estado', 'pendiente'),
      supabase.from('cuotas_solicitudes')
        .select('*, solicitante:usuarios!id_asesor_solicitante ( nombre_completo ), cedente:usuarios!id_asesor_cedente ( nombre_completo )')
        .or(`id_asesor_solicitante.eq.${yo},id_asesor_cedente.eq.${yo}`)
        .order('created_at', { ascending: false }),
    ])
    setCuotasView(cv.data || [])
    setPendAll(pa.data || [])
    setSolicitudes(so.data || [])
    setCargando(false)
  }, [yo])

  // ── Barrido de auto-vencimiento + carga inicial ──
  useEffect(() => {
    const iniciar = async () => {
      if (!yo) return
      const { data: cv } = await supabase.from('vw_cuotas_asesor').select('id, fecha_fin')
      setCuotasView(cv || [])
      const hoy = hoyISO()
      const { data: pend } = await supabase.from('cuotas_solicitudes').select('id, id_cuota_origen').eq('estado', 'pendiente')
      const vencidas = (pend || []).filter((s) => {
        const c = (cv || []).find((x) => x.id === s.id_cuota_origen)
        return c && c.fecha_fin < hoy
      })
      if (vencidas.length) {
        await supabase.from('cuotas_solicitudes')
          .update({ estado: 'cancelada', fecha_respuesta: new Date().toISOString(), observaciones_respuesta: 'Auto-cancelada por vencimiento del período de la cuota origen' })
          .in('id', vencidas.map((v) => v.id))
        toast(`Se auto-cancelaron ${vencidas.length} solicitud(es) vencida(s)`, { icon: '⏰' })
      }
      await cargar()
      const { data: bandeja } = await supabase.from('cuotas_solicitudes')
        .select('id, id_cuota_origen, cuotas:cuotas!id_cuota_origen ( fecha_fin )')
        .eq('estado', 'pendiente').eq('id_asesor_cedente', yo)
      const n = (bandeja || []).filter((s) => !s.cuotas || s.cuotas.fecha_fin >= hoyISO()).length
      if (n > 0) toast(`Tienes ${n} requerimiento(s) por responder`, { icon: '📥', duration: 5000 })
    }
    iniciar()
  }, [yo, cargar])

  // ── Derivados por pestaña ──
  const misCuotas = cuotasView.filter((c) => c.id_asesor === yo)
  const dispoRows = cuotasView
    .filter((c) => c.id_asesor !== yo && (c.estado || '').toLowerCase() === 'activa')
    .filter((c) => cedible(c) > 0)
    .filter((c) => !fPlanta || c.id_planta === fPlanta)
    .filter((c) => !fProducto || c.id_producto === fProducto)
    .filter((c) => !fGrupo || c.id_grupo_producto === fGrupo)
    .filter((c) => !fDesde || c.fecha_fin >= fDesde)
    .filter((c) => !fHasta || c.fecha_inicio <= fHasta)
    .sort((a, b) => cedible(b) - cedible(a))

  const bandeja = solicitudes.filter((s) => s.id_asesor_cedente === yo && s.estado === 'pendiente' && (mapaCuotas[s.id_cuota_origen]?.fecha_fin || '9999') >= hoyISO())
  const enviadas = solicitudes.filter((s) => s.id_asesor_solicitante === yo)
  const historial = solicitudes.filter((s) => ['aprobada', 'rechazada', 'cancelada'].includes(s.estado))

  const plantas = [...new Map(cuotasView.map((c) => [c.id_planta, c.planta_nombre])).entries()].map(([id, nombre]) => ({ id, nombre }))
  const productos = [...new Map(cuotasView.map((c) => [c.id_producto, c.producto_nombre])).entries()].map(([id, nombre]) => ({ id, nombre }))
  const grupos = [...new Map(cuotasView.map((c) => [c.id_grupo_producto, c.grupo_producto_nombre])).entries()].map(([id, nombre]) => ({ id, nombre }))

  // ── Drawer: destino válido = mi cuota misma planta+producto solapada ──
  const destinosPosibles = drawer
    ? misCuotas.filter((c) => c.id_producto === drawer.id_producto && c.id_planta === drawer.id_planta && solapan(c.fecha_inicio, c.fecha_fin, drawer.fecha_inicio, drawer.fecha_fin))
    : []
  const destinoObj = misCuotas.find((c) => c.id === dDestino)
  const monto = Number(dCantidad || 0)

  const abrirDrawer = (cuota) => { setDrawer(cuota); setDDestino(''); setDCantidad(''); setDMotivo('') }

  const enviarSolicitud = async () => {
    if (!destinoObj) return toast.error('Selecciona tu cuota destino')
    if (monto <= 0) return toast.error('Ingresa una cantidad mayor a 0')
    if (monto > cedible(drawer)) return toast.error(`Excede el cedible de ${drawer.asesor_nombre} (${fmtGLS(cedible(drawer))} GLS)`)
    if (!dMotivo.trim()) return toast.error('El motivo es obligatorio')
    setGuardando(true)
    try {
      const { error } = await supabase.from('cuotas_solicitudes').insert({
        id_cuota_origen: drawer.id,
        id_cuota_destino: destinoObj.id,
        id_asesor_solicitante: yo,
        id_asesor_cedente: drawer.id_asesor,
        cantidad_solicitada: monto,
        motivo: dMotivo.trim(),
        estado: 'pendiente',
      })
      if (error) throw error
      await supabase.from('cuotas_historial').insert({
        id_cuota: drawer.id, accion: 'SOLICITUD',
        detalle: `Requerimiento recibido de ${fmtGLS(monto)} GLS (pendiente de decisión)`, usuario_id: yo,
      })
      toast.success('Requerimiento enviado. Queda pendiente de aprobación del asesor.')
      setDrawer(null)
      await cargar()
    } catch (e) { toast.error('Error: ' + e.message) } finally { setGuardando(false) }
  }

  const cancelarEnviada = async (s) => {
    if (!window.confirm('¿Cancelar esta solicitud pendiente?')) return
    setGuardando(true)
    try {
      const { error } = await supabase.from('cuotas_solicitudes').update({
        estado: 'cancelada', fecha_respuesta: new Date().toISOString(), observaciones_respuesta: 'Cancelada por el solicitante',
      }).eq('id', s.id)
      if (error) throw error
      await supabase.from('cuotas_historial').insert({ id_cuota: s.id_cuota_origen, accion: 'CANCELACION', detalle: 'Solicitud cancelada por el solicitante', usuario_id: yo })
      toast.success('Solicitud cancelada')
      await cargar()
    } catch (e) { toast.error('Error: ' + e.message) } finally { setGuardando(false) }
  }

  const puedeDecidir = (s) => s.id_asesor_cedente === yo || ['jefe_comercial', 'admin_sistema'].includes(rol)

  const aprobar = async () => {
    const s = modalAprobar
    const origen = mapaCuotas[s.id_cuota_origen]
    const destino = mapaCuotas[s.id_cuota_destino]
    if (!origen || !destino) return toast.error('No se encontró alguna de las cuotas involucradas')
    if ((origen.estado || '').toLowerCase() !== 'activa') return toast.error('La cuota origen ya no está activa')
    const reservedOtros = reserved(origen.id) - Number(s.cantidad_solicitada)
    const movible = disp(origen) - reservedOtros
    if (movible < Number(s.cantidad_solicitada)) {
      return toast.error(`Ya no hay galones suficientes: cedible real ${fmtGLS(Math.max(0, movible))} GLS < solicitado ${fmtGLS(s.cantidad_solicitada)} GLS. Rechaza o ajusta.`)
    }
    setGuardando(true)
    try {
      const { error: e1 } = await supabase.from('cuotas').update({ cantidad_reasignada: Number(origen.cantidad_reasignada || 0) - Number(s.cantidad_solicitada) }).eq('id', origen.id)
      if (e1) throw e1
      const { error: e2 } = await supabase.from('cuotas').update({ cantidad_reasignada: Number(destino.cantidad_reasignada || 0) + Number(s.cantidad_solicitada) }).eq('id', destino.id)
      if (e2) throw e2
      const { error: e3 } = await supabase.from('cuotas_solicitudes').update({
        estado: 'aprobada', usuario_aprobador: yo, fecha_respuesta: new Date().toISOString(), observaciones_respuesta: 'Aprobada',
      }).eq('id', s.id)
      if (e3) throw e3
      await supabase.from('cuotas_reasignaciones').insert({
        id_cuota_origen: origen.id, id_cuota_destino: destino.id,
        id_asesor_origen: origen.id_asesor, id_asesor_destino: destino.id_asesor,
        cantidad_reasignada: Number(s.cantidad_solicitada),
        motivo: `Cesión P2P aprobada. Solicitud: ${s.motivo}`, usuario_admin: yo,
      })
      await supabase.from('cuotas_historial').insert([
        { id_cuota: origen.id, accion: 'CESION_APROBADA', detalle: `Cede ${fmtGLS(s.cantidad_solicitada)} GLS a ${destino.asesor_nombre}`, usuario_id: yo },
        { id_cuota: destino.id, accion: 'CESION_APROBADA', detalle: `Recibe ${fmtGLS(s.cantidad_solicitada)} GLS de ${origen.asesor_nombre}`, usuario_id: yo },
      ])
      toast.success('Cesión aprobada y galones movidos')
      setModalAprobar(null)
      await cargar()
    } catch (e) { toast.error('Error: ' + e.message) } finally { setGuardando(false) }
  }

  const rechazar = async () => {
    const s = modalRechazar
    if (!rMotivo.trim()) return toast.error('El motivo del rechazo es obligatorio')
    setGuardando(true)
    try {
      const { error } = await supabase.from('cuotas_solicitudes').update({
        estado: 'rechazada', usuario_aprobador: yo, fecha_respuesta: new Date().toISOString(), observaciones_respuesta: rMotivo.trim(),
      }).eq('id', s.id)
      if (error) throw error
      await supabase.from('cuotas_historial').insert({
        id_cuota: s.id_cuota_origen, accion: 'CESION_RECHAZADA',
        detalle: `Rechazado requerimiento de ${fmtGLS(s.cantidad_solicitada)} GLS. Motivo: ${rMotivo}`, usuario_id: yo,
      })
      toast.success('Requerimiento rechazado')
      setModalRechazar(null); setRMotivo('')
      await cargar()
    } catch (e) { toast.error('Error: ' + e.message) } finally { setGuardando(false) }
  }

  const Badge = ({ e }) => {
    const b = ESTADO_BADGE[e] || ESTADO_BADGE.cancelada
    return <span style={{ background: b.bg, color: b.color, padding: '3px 9px', borderRadius: '999px', fontSize: '11px', fontWeight: 800 }}>{b.texto}</span>
  }

  return (
    <Card style={{ padding: '26px', maxWidth: '1300px', margin: '0 auto' }}>
      <h2 style={{ color: AZUL, marginBottom: '6px', textAlign: 'center' }}>Solicitar / Ceder Cuota</h2>
      <p style={{ color: GRIS, fontSize: '13px', textAlign: 'center', marginBottom: '18px' }}>
        Requiere galones a otro asesor o responde los requerimientos que te envíen.
      </p>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '18px', flexWrap: 'wrap', justifyContent: 'center' }}>
        {[
          { id: 'dispo', label: '🔍 Disponibilidad' },
          { id: 'enviadas', label: `📤 Mis Solicitudes (${enviadas.length})` },
          { id: 'bandeja', label: `📥 Bandeja (${bandeja.length})` },
          { id: 'historial', label: `📜 Historial P2P (${historial.length})` },
        ].map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} style={{
            padding: '9px 16px', borderRadius: '999px', fontWeight: 800, fontSize: '13px', cursor: 'pointer',
            border: tab === t.id ? `2px solid ${AZUL}` : '1px solid #d1d5db',
            background: tab === t.id ? AZUL : 'white', color: tab === t.id ? 'white' : '#374151',
            position: 'relative',
          }}>
            {t.label}
            {t.id === 'bandeja' && bandeja.length > 0 && (
              <span style={{ position: 'absolute', top: '-6px', right: '-6px', background: ROJO, color: 'white', borderRadius: '999px', fontSize: '10px', fontWeight: 900, padding: '2px 6px' }}>{bandeja.length}</span>
            )}
          </button>
        ))}
      </div>

      {/* ══════════ TAB: DISPONIBILIDAD ══════════ */}
      {tab === 'dispo' && (
        <>
          <div style={{ background: '#F0F9FF', border: '1px solid #BAE6FD', borderRadius: '10px', padding: '12px 16px', marginBottom: '16px', fontSize: '13px', color: '#0369A1' }}>
            <strong>Tu situación actual:</strong>{' '}
            {misCuotas.filter((c) => (c.estado || '').toLowerCase() === 'activa').length === 0
              ? 'no tienes cuotas activas.'
              : misCuotas.filter((c) => (c.estado || '').toLowerCase() === 'activa').map((c) => `${c.producto_nombre} ${fmtGLS(cedible(c))} GLS (${c.planta_nombre})`).join(' · ')}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px', marginBottom: '16px' }}>
            <div><label style={labelS}>Planta</label><select style={inputS} value={fPlanta} onChange={(e) => setFPlanta(e.target.value)}><option value="">Todas</option>{plantas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></div>
            <div><label style={labelS}>Producto</label><select style={inputS} value={fProducto} onChange={(e) => setFProducto(e.target.value)}><option value="">Todos</option>{productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></div>
            <div><label style={labelS}>Grupo</label><select style={inputS} value={fGrupo} onChange={(e) => setFGrupo(e.target.value)}><option value="">Todos</option>{grupos.map((g) => <option key={g.id} value={g.id}>{g.nombre}</option>)}</select></div>
            <div><label style={labelS}>Desde</label><input type="date" style={inputS} value={fDesde} onChange={(e) => setFDesde(e.target.value)} /></div>
            <div><label style={labelS}>Hasta</label><input type="date" style={inputS} value={fHasta} onChange={(e) => setFHasta(e.target.value)} /></div>
          </div>

          {cargando ? <p style={{ textAlign: 'center', color: GRIS, padding: '30px' }}>Cargando…</p>
            : dispoRows.length === 0 ? <p style={{ textAlign: 'center', color: GRIS, padding: '30px' }}>No hay cuotas de otros asesores con galones cedibles para esos filtros.</p>
            : (
              <div style={{ overflowX: 'auto', border: '1px solid #e5e7eb', borderRadius: '10px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', backgroundColor: 'white' }}>
                  <thead style={{ backgroundColor: AZUL, color: 'white' }}>
                    <tr><th style={thS}>ASESOR</th><th style={thS}>PLANTA</th><th style={thS}>PRODUCTO</th><th style={thS}>PERÍODO</th><th style={{ ...thS, textAlign: 'right' }}>ASIGNADO</th><th style={{ ...thS, textAlign: 'right' }}>AJUSTES</th><th style={{ ...thS, textAlign: 'right' }}>CEDIBLE</th><th style={{ ...thS, textAlign: 'center' }}>ACCIÓN</th></tr>
                  </thead>
                  <tbody>
                    {dispoRows.map((c) => (
                      <tr key={c.id} style={{ borderBottom: '1px solid #eee' }}>
                        <td style={{ ...tdS, fontWeight: 700 }}>{c.asesor_nombre}</td>
                        <td style={tdS}>{c.planta_nombre}</td>
                        <td style={tdS}>{c.producto_nombre}</td>
                        <td style={tdS}>{fmtFecha(c.fecha_inicio)} → {fmtFecha(c.fecha_fin)}</td>
                        <td style={{ ...tdS, textAlign: 'right' }}>{fmtGLS(c.cantidad)}</td>
                        <td style={{ ...tdS, textAlign: 'right' }}>{fmtGLS(Number(c.cantidad_reasignada || 0) + Number(c.cantidad_adicional || 0) + Number(c.cantidad_adelanto || 0))}</td>
                        <td style={{ ...tdS, textAlign: 'right', fontWeight: 800, color: VERDE }}>{fmtGLS(cedible(c))}</td>
                        <td style={{ ...tdS, textAlign: 'center' }}>
                          <button onClick={() => abrirDrawer(c)} style={{ border: `1px solid ${AZUL}`, background: 'white', color: AZUL, borderRadius: '6px', padding: '5px 12px', fontSize: '12px', fontWeight: 800, cursor: 'pointer' }}>Solicitar</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </>
      )}

      {/* ══════════ TAB: MIS SOLICITUDES ══════════ */}
      {tab === 'enviadas' && (
        enviadas.length === 0 ? <p style={{ textAlign: 'center', color: GRIS, padding: '30px' }}>Aún no has enviado solicitudes.</p> : (
          <div style={{ overflowX: 'auto', border: '1px solid #e5e7eb', borderRadius: '10px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', backgroundColor: 'white' }}>
              <thead style={{ backgroundColor: AZUL, color: 'white' }}>
                <tr><th style={thS}>PEDÍ A</th><th style={thS}>PRODUCTO</th><th style={thS}>PERÍODO</th><th style={{ ...thS, textAlign: 'right' }}>CANTIDAD</th><th style={thS}>MOTIVO</th><th style={thS}>ESTADO</th><th style={thS}>RESPUESTA</th><th style={{ ...thS, textAlign: 'center' }}>ACCIÓN</th></tr>
              </thead>
              <tbody>
                {enviadas.map((s) => {
                  const o = mapaCuotas[s.id_cuota_origen]
                  return (
                    <tr key={s.id} style={{ borderBottom: '1px solid #eee' }}>
                      <td style={{ ...tdS, fontWeight: 700 }}>{s.cedente?.nombre_completo || '—'}</td>
                      <td style={tdS}>{o?.producto_nombre || '—'}</td>
                      <td style={tdS}>{o ? `${fmtFecha(o.fecha_inicio)} → ${fmtFecha(o.fecha_fin)}` : '—'}</td>
                      <td style={{ ...tdS, textAlign: 'right', fontWeight: 800 }}>{fmtGLS(s.cantidad_solicitada)}</td>
                      <td style={{ ...tdS, maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis' }} title={s.motivo}>{s.motivo}</td>
                      <td style={tdS}><Badge e={s.estado} /></td>
                      <td style={{ ...tdS, color: GRIS, fontSize: '12px' }}>{s.fecha_respuesta ? `${fmtFecha(s.fecha_respuesta)}${s.observaciones_respuesta ? ` · ${s.observaciones_respuesta}` : ''}` : '—'}</td>
                      <td style={{ ...tdS, textAlign: 'center' }}>
                        {s.estado === 'pendiente' && s.id_asesor_solicitante === yo && (
                          <button onClick={() => cancelarEnviada(s)} style={{ border: `1px solid ${ROJO}`, background: 'white', color: ROJO, borderRadius: '6px', padding: '4px 10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>Cancelar</button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* ══════════ TAB: BANDEJA ══════════ */}
      {tab === 'bandeja' && (
        bandeja.length === 0 ? <p style={{ textAlign: 'center', color: GRIS, padding: '30px' }}>🎉 No tienes requerimientos pendientes por responder.</p> : (
          <div style={{ display: 'grid', gap: '14px' }}>
            {bandeja.map((s) => {
              const o = mapaCuotas[s.id_cuota_origen]
              const d = mapaCuotas[s.id_cuota_destino]
              const contingencia = s.id_asesor_cedente !== yo
              return (
                <div key={s.id} style={{ border: '1px solid #e5e7eb', borderLeft: `5px solid ${AMBAR}`, borderRadius: '10px', padding: '16px 18px', background: 'white' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                    <strong style={{ color: '#374151', fontSize: '15px' }}>📥 {s.solicitante?.nombre_completo || 'Un asesor'} te solicita {fmtGLS(s.cantidad_solicitada)} GLS</strong>
                    <span style={{ color: GRIS, fontSize: '12px' }}>{hace(s.created_at)}</span>
                  </div>
                  <div style={{ fontSize: '13px', color: GRIS, marginBottom: '6px' }}>
                    {o ? `${o.planta_nombre} · ${o.producto_nombre} · ${fmtFecha(o.fecha_inicio)} → ${fmtFecha(o.fecha_fin)}` : 'Cuota origen no disponible'}
                    {d ? ` · Destino: ${d.asesor_nombre}` : ''}
                  </div>
                  <div style={{ fontSize: '13px', color: '#374151', background: '#F9FAFB', border: '1px solid #F3F4F6', borderRadius: '8px', padding: '8px 12px', marginBottom: '10px' }}>
                    <strong>Motivo:</strong> {s.motivo}
                  </div>
                  {o && (
                    <div style={{ fontSize: '13px', color: '#0369A1', background: '#F0F9FF', border: '1px solid #BAE6FD', borderRadius: '8px', padding: '8px 12px', marginBottom: '12px' }}>
                      Tu cuota: <strong>{fmtGLS(disp(o))}</strong> · Reservado: <strong>{fmtGLS(reserved(o.id))}</strong> · Si apruebas quedarías con: <strong style={{ color: AZUL }}>{fmtGLS(disp(o) - Number(s.cantidad_solicitada))} GLS</strong>
                    </div>
                  )}
                  {contingencia && (
                    <div style={{ fontSize: '12px', color: '#92400E', background: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: '6px', padding: '6px 10px', marginBottom: '10px' }}>
                      ⚠️ Estás decidiendo en contingencia (no eres el cedente original) por tu rol {rol?.toUpperCase()}.
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                    <Boton variante="danger" onClick={() => { setModalRechazar(s); setRMotivo('') }} disabled={guardando}>Rechazar</Boton>
                    <Boton variante="success" onClick={() => setModalAprobar(s)} disabled={guardando}>✅ Aprobar</Boton>
                  </div>
                </div>
              )
            })}
          </div>
        )
      )}

      {/* ══════════ TAB: HISTORIAL P2P ══════════ */}
      {tab === 'historial' && (
        historial.length === 0 ? <p style={{ textAlign: 'center', color: GRIS, padding: '30px' }}>Sin movimientos P2P resueltos todavía.</p> : (
          <div style={{ overflowX: 'auto', border: '1px solid #e5e7eb', borderRadius: '10px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', backgroundColor: 'white' }}>
              <thead style={{ backgroundColor: AZUL, color: 'white' }}>
                <tr><th style={thS}>DIRECCIÓN</th><th style={thS}>CONTRAPARTE</th><th style={thS}>PRODUCTO</th><th style={{ ...thS, textAlign: 'right' }}>CANTIDAD</th><th style={thS}>ESTADO</th><th style={thS}>RESUELTA</th><th style={thS}>OBSERV.</th></tr>
              </thead>
              <tbody>
                {historial.map((s) => {
                  const o = mapaCuotas[s.id_cuota_origen]
                  const pedi = s.id_asesor_solicitante === yo
                  return (
                    <tr key={s.id} style={{ borderBottom: '1px solid #eee' }}>
                      <td style={{ ...tdS, fontWeight: 700, color: pedi ? '#0369A1' : AMBAR }}>{pedi ? '📤 Pedí' : '📥 Me pidieron'}</td>
                      <td style={tdS}>{pedi ? (s.cedente?.nombre_completo || '—') : (s.solicitante?.nombre_completo || '—')}</td>
                      <td style={tdS}>{o?.producto_nombre || '—'}</td>
                      <td style={{ ...tdS, textAlign: 'right', fontWeight: 800 }}>{fmtGLS(s.cantidad_solicitada)}</td>
                      <td style={tdS}><Badge e={s.estado} /></td>
                      <td style={{ ...tdS, color: GRIS, fontSize: '12px' }}>{fmtFecha(s.fecha_respuesta)}</td>
                      <td style={{ ...tdS, maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis' }} title={s.observaciones_respuesta}>{s.observaciones_respuesta || '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* ══════════ DRAWER: NUEVO REQUERIMIENTO ══════════ */}
      {drawer && (
        <div style={overlayS}>
          <div style={{ backgroundColor: 'white', padding: '26px', borderRadius: '12px', width: '100%', maxWidth: '560px', maxHeight: '92vh', overflowY: 'auto' }}>
            <h3 style={{ margin: '0 0 6px', color: AZUL, fontSize: '19px' }}>📤 Nuevo requerimiento</h3>
            <p style={{ margin: '0 0 16px', fontSize: '13px', color: GRIS }}>
              Origen: <strong>{drawer.asesor_nombre}</strong> · {drawer.planta_nombre} · {drawer.producto_nombre} · {fmtFecha(drawer.fecha_inicio)} → {fmtFecha(drawer.fecha_fin)} · Cedible <strong style={{ color: VERDE }}>{fmtGLS(cedible(drawer))} GLS</strong>
            </p>

            {destinosPosibles.length === 0 ? (
              <div style={{ background: '#FEF3C7', border: '1px solid #FDE68A', color: '#92400E', borderRadius: '8px', padding: '12px', fontSize: '13px' }}>
                ⚠️ No tienes una cuota de <strong>{drawer.producto_nombre}</strong> en <strong>{drawer.planta_nombre}</strong> para este período. Sin cuota destino no puedes recibir galones; pide a tu jefe una reasignación directa.
              </div>
            ) : (
              <>
                <div style={{ marginBottom: '14px' }}>
                  <label style={labelS}>Mi cuota destino *</label>
                  <select style={inputS} value={dDestino} onChange={(e) => setDDestino(e.target.value)}>
                    <option value="">Seleccionar…</option>
                    {destinosPosibles.map((c) => <option key={c.id} value={c.id}>{c.planta_nombre} · {c.producto_nombre} · {fmtFecha(c.fecha_inicio)} → {fmtFecha(c.fecha_fin)} · disponible {fmtGLS(cedible(c))}</option>)}
                  </select>
                </div>

                <div style={{ marginBottom: '14px' }}>
                  <label style={labelS}>Cantidad (GLS) * — máx {fmtGLS(cedible(drawer))}</label>
                  <input type="number" step="0.01" style={inputS} value={dCantidad} onChange={(e) => setDCantidad(e.target.value)} placeholder="0.00" />
                  <div style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
                    {[0.25, 0.5, 0.75, 1].map((p) => (
                      <button key={p} onClick={() => setDCantidad(String(Math.floor(cedible(drawer) * p * 100) / 100))}
                        style={{ border: '1px solid #d1d5db', background: 'white', borderRadius: '999px', padding: '3px 10px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', color: '#374151' }}>
                        {p === 1 ? 'Máx' : `${p * 100}%`}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ marginBottom: '14px' }}>
                  <label style={labelS}>Motivo *</label>
                  <textarea rows={2} style={inputS} value={dMotivo} onChange={(e) => setDMotivo(e.target.value)} placeholder="Ej: Comprometí mi cuota con el cliente X…" />
                </div>

                {destinoObj && monto > 0 && (
                  <div style={{ background: '#F0F9FF', border: '1px solid #BAE6FD', borderRadius: '8px', padding: '12px', fontSize: '13px', color: '#0369A1' }}>
                    <strong>Si {drawer.asesor_nombre} aprueba:</strong><br />
                    · {drawer.asesor_nombre}: {fmtGLS(disp(drawer))} → <strong>{fmtGLS(disp(drawer) - monto)}</strong> GLS<br />
                    · Tú: {fmtGLS(disp(destinoObj))} → <strong style={{ color: AZUL }}>{fmtGLS(disp(destinoObj) + monto)}</strong> GLS
                  </div>
                )}
              </>
            )}

            <div style={{ display: 'flex', gap: '10px', marginTop: '18px' }}>
              <Boton variante="outline" onClick={() => setDrawer(null)} style={{ flex: 1 }} disabled={guardando}>Cancelar</Boton>
              <Boton variante="primary" onClick={enviarSolicitud} style={{ flex: 2 }} disabled={guardando || destinosPosibles.length === 0}>
                {guardando ? 'Enviando…' : 'Enviar requerimiento'}
              </Boton>
            </div>
          </div>
        </div>
      )}

      {/* ══════════ MODAL APROBAR ══════════ */}
      {modalAprobar && (
        <div style={overlayS}>
          <div style={{ backgroundColor: 'white', padding: '26px', borderRadius: '12px', width: '100%', maxWidth: '460px' }}>
            <h3 style={{ margin: '0 0 12px', color: VERDE, fontSize: '19px' }}>✅ Aprobar cesión</h3>
            <p style={{ fontSize: '13px', color: '#374151', marginBottom: '8px' }}>
              Cederás <strong>{fmtGLS(modalAprobar.cantidad_solicitada)} GLS</strong> a <strong>{modalAprobar.solicitante?.nombre_completo}</strong>.
            </p>
            <p style={{ fontSize: '12px', color: GRIS, marginBottom: '18px' }}>
              El movimiento se registra como reasignación trazable y escribe historial en ambas cuotas. Esta acción no se puede deshacer desde esta pantalla.
            </p>
            <div style={{ display: 'flex', gap: '10px' }}>
              <Boton variante="outline" onClick={() => setModalAprobar(null)} style={{ flex: 1 }} disabled={guardando}>Volver</Boton>
              <Boton variante="success" onClick={aprobar} style={{ flex: 2 }} disabled={guardando}>{guardando ? 'Aprobando…' : 'Confirmar aprobación'}</Boton>
            </div>
          </div>
        </div>
      )}

      {/* ══════════ MODAL RECHAZAR ══════════ */}
      {modalRechazar && (
        <div style={overlayS}>
          <div style={{ backgroundColor: 'white', padding: '26px', borderRadius: '12px', width: '100%', maxWidth: '460px' }}>
            <h3 style={{ margin: '0 0 12px', color: ROJO, fontSize: '19px' }}>🚫 Rechazar requerimiento</h3>
            <p style={{ fontSize: '13px', color: '#374151', marginBottom: '12px' }}>
              Solicitud de <strong>{modalRechazar.solicitante?.nombre_completo}</strong> por {fmtGLS(modalRechazar.cantidad_solicitada)} GLS.
            </p>
            <label style={labelS}>Motivo del rechazo * (lo verá el solicitante)</label>
            <textarea rows={3} style={inputS} value={rMotivo} onChange={(e) => setRMotivo(e.target.value)} placeholder="Ej: Necesito todo mi galonaje para compromisos de la semana…" />
            <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
              <Boton variante="outline" onClick={() => setModalRechazar(null)} style={{ flex: 1 }} disabled={guardando}>Volver</Boton>
              <Boton variante="danger" onClick={rechazar} style={{ flex: 2 }} disabled={guardando}>{guardando ? 'Rechazando…' : 'Confirmar rechazo'}</Boton>
            </div>
          </div>
        </div>
      )}
    </Card>
  )
}
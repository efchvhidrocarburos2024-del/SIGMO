// src/components/stock/ConsultaRegistros.jsx
import { useState, useEffect, useCallback, useRef } from 'react'
import { supabase } from '../../supabase'
import toast from 'react-hot-toast'
import { Boton } from '../ui'
import TablaRegistros from './consultas/TablaRegistros'
import FiltrosRegistros, { aplicarFiltrosCliente } from './consultas/FiltrosRegistros'
import ModalEditarCuota from './consultas/ModalEditarCuota'
import ModalEditarBDC from './consultas/ModalEditarBDC'
import ModalOtorgar from './consultas/ModalOtorgar'
import ModalAnular from './consultas/ModalAnular'
import DrawerExpediente from './consultas/DrawerExpediente'
import {
  fmtGLS, fmtFecha, badgeEstado, calcularDisponible, exportarCSV,
  puedeStock, ROLES_EDICION_STOCK, ROLES_OTORGA_STOCK, ROLES_ANULA_STOCK,
} from '../../utils/stock'

const TABS = [
  { id: 'planta', label: 'Cuotas por Planta', vista: 'vw_cuotas_planta' },
  { id: 'asesor', label: 'Cuotas por Asesor', vista: 'vw_cuotas_asesor' },
  { id: 'bdc', label: 'BDC', vista: 'vw_bdc' },
]

const FILTROS_INICIALES = { planta: '', proveedor: '', grupo: '', estado: '', desde: '', hasta: '', texto: '', chip: '' }

const RT_STATUS = {
  CONNECTING: 'conectando',
  LIVE: 'en_vivo',
  RECONNECTING: 'reconectando',
  ERROR: 'error',
}

// ══════════════════════════════════════════════════════════════
// HELPERS (✅ NUEVOS)
// ══════════════════════════════════════════════════════════════

// Fecha ISO (YYYY-MM-DD) de hoy en horario local de Perú
const hoyISO = () => new Date().toISOString().slice(0, 10)

// ✅ Cálculo de estado real: la vista devuelve 'activa' aunque la cuota ya venció.
// Se recalcula comparando fecha_fin con hoy. Las anuladas mantienen prioridad.
const estadoReal = (f) => {
  const e = (f?.estado || '').toLowerCase()
  if (e.startsWith('cancel')) return 'cancelada'
  if (e.startsWith('venc')) return 'vencida'
  if (f?.fecha_fin && String(f.fecha_fin).slice(0, 10) < hoyISO()) return 'vencida'
  return e || 'activa'
}

// ✅ PERÍODO compacto en una línea: "01/12 → 03/12/26"
const fmtPer = (iso) => {
  if (!iso) return '—'
  const [y, m, d] = String(iso).slice(0, 10).split('-')
  return `${d}/${m}/${y.slice(2)}`
}

// Render del badge de estado (reutilizado por cuotas y BDC)
const renderEstado = (f) => {
  const b = badgeEstado(estadoReal(f))
  return (
    <span style={{
      background: b.bg, color: b.color, padding: '3px 9px',
      borderRadius: '999px', fontSize: '11px', fontWeight: 800, whiteSpace: 'nowrap',
    }}>
      {b.texto}
    </span>
  )
}

// Render del PERÍODO compacto
const renderPeriodo = (f) => (
  <span style={{ fontSize: '11px', whiteSpace: 'nowrap' }}>
    {fmtPer(f.fecha_inicio)} <span style={{ color: '#6b7280' }}>→</span> {fmtPer(f.fecha_fin)}
  </span>
)

const btnAccion = (color) => ({
  border: `1px solid ${color}`, background: 'white', color, borderRadius: '5px',
  width: '26px', height: '24px', padding: 0,
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  fontSize: '11px', fontWeight: 700, cursor: 'pointer', flex: '0 0 auto',
})

export default function ConsultaRegistros({ onVolver, rol, permisos }) {
  const [tab, setTab] = useState('planta')
  const [filtros, setFiltros] = useState(FILTROS_INICIALES)
  const [filas, setFilas] = useState([])
  const [counts, setCounts] = useState({ planta: 0, asesor: 0, bdc: 0 })
  const [cargando, setCargando] = useState(true)
  const [plantas, setPlantas] = useState([])
  const [proveedores, setProveedores] = useState([])
  const [grupos, setGrupos] = useState([])

  const [modalEditar, setModalEditar] = useState(null)
  const [modalEditarBdc, setModalEditarBdc] = useState(null)
  const [modalOtorgar, setModalOtorgar] = useState(null)
  const [modalAnular, setModalAnular] = useState(null)
  const [expediente, setExpediente] = useState(null)

  const [rtStatus, setRtStatus] = useState(RT_STATUS.CONNECTING)
  const canalesRef = useRef([])

  const [registrosNuevos, setRegistrosNuevos] = useState(new Set())
  const timersRef = useRef(new Map())

  const puedeEditar = puedeStock(permisos, rol, 'editar_stock', ROLES_EDICION_STOCK)
  const puedeOtorgar = puedeStock(permisos, rol, 'otorgar_stock', ROLES_OTORGA_STOCK)
  const puedeAnular = puedeStock(permisos, rol, 'anular_stock', ROLES_ANULA_STOCK)

  useEffect(() => {
    ;(async () => {
      const [p, pr, g] = await Promise.all([
        supabase.from('plantas').select('id_planta, nombre').eq('activo', true).order('nombre'),
        supabase.from('proveedores').select('id, nombre').eq('activo', true).order('nombre'),
        supabase.from('grupos_productos').select('id, nombre').eq('activo', true).order('codigo'),
      ])
      setPlantas(p.data || []); setProveedores(pr.data || []); setGrupos(g.data || [])
      const c = {}
      for (const t of TABS) {
        const { count } = await supabase.from(t.vista).select('id', { count: 'exact', head: true })
        c[t.id] = count || 0
      }
      setCounts(c)
    })()
  }, [])

  const cargar = useCallback(async () => {
    setCargando(true)
    const t = TABS.find((x) => x.id === tab)
    let q = supabase.from(t.vista).select('*').order('fecha_inicio', { ascending: false })
    if (filtros.planta) q = q.eq('id_planta', filtros.planta)
    if (filtros.proveedor) q = q.eq('id_proveedor', filtros.proveedor)
    if (filtros.grupo) q = q.eq('id_grupo_producto', filtros.grupo)
    if (filtros.estado) q = q.eq('estado', filtros.estado)
    if (filtros.desde) q = q.gte('fecha_fin', filtros.desde)
    if (filtros.hasta) q = q.lte('fecha_inicio', filtros.hasta)
    const { data, error } = await q
    if (error) toast.error('Error al cargar: ' + error.message)
    setFilas(data || [])
    setCargando(false)
  }, [tab, filtros])

  useEffect(() => { cargar() }, [cargar])

  const marcarComoNuevo = useCallback((id) => {
    if (!id) return
    setRegistrosNuevos(prev => new Set([...prev, id]))
    if (timersRef.current.has(id)) clearTimeout(timersRef.current.get(id))
    const timer = setTimeout(() => {
      setRegistrosNuevos(prev => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
      timersRef.current.delete(id)
    }, 3000)
    timersRef.current.set(id, timer)
  }, [])

  useEffect(() => {
    return () => { timersRef.current.forEach(timer => clearTimeout(timer)) }
  }, [])

  // Realtime: suscripción a cambios
  useEffect(() => {
    const canales = []

    const canalCuotas = supabase
      .channel('cuotas-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cuotas' }, (payload) => {
        setRtStatus(RT_STATUS.LIVE)
        if (payload.eventType === 'INSERT' && payload.new?.id) marcarComoNuevo(payload.new.id)
        cargar()
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') setRtStatus(RT_STATUS.LIVE)
        else if (status === 'CHANNEL_ERROR') setRtStatus(RT_STATUS.ERROR)
        else if (status === 'TIMED_OUT') setRtStatus(RT_STATUS.RECONNECTING)
      })
    canales.push(canalCuotas)

    const canalBdc = supabase
      .channel('bdc-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bdc' }, (payload) => {
        setRtStatus(RT_STATUS.LIVE)
        if (payload.eventType === 'INSERT' && payload.new?.id) marcarComoNuevo(payload.new.id)
        cargar()
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') setRtStatus(RT_STATUS.LIVE)
        else if (status === 'CHANNEL_ERROR') setRtStatus(RT_STATUS.ERROR)
        else if (status === 'TIMED_OUT') setRtStatus(RT_STATUS.RECONNECTING)
      })
    canales.push(canalBdc)

    return () => { canales.forEach((c) => supabase.removeChannel(c)) }
  }, [cargar, marcarComoNuevo])

  const refrescar = () => {
    cargar()
    setModalEditar(null); setModalEditarBdc(null); setModalOtorgar(null); setModalAnular(null); setExpediente(null)
  }

  const acciones = (f) => {
    const anulada = estadoReal(f) === 'cancelada'
    const esNuevo = registrosNuevos.has(f.id)
    return (
      <>
        {esNuevo && (
          <span style={{
            display: 'inline-block', padding: '1px 5px', borderRadius: '999px',
            backgroundColor: '#0033A0', color: 'white', fontSize: '8px', fontWeight: 800,
            marginRight: '3px', animation: 'fadeBadge 3s ease-out forwards',
          }}>
            🟢
          </span>
        )}
        <button title="Expediente" style={btnAccion('#0033A0')} onClick={() => setExpediente({ fila: f, esBdc: tab === 'bdc' })}>👁</button>
        {puedeEditar && !anulada && (tab === 'bdc'
          ? <button title="Editar" style={btnAccion('#0057D8')} onClick={() => setModalEditarBdc({ fila: f, copia: false })}>✏️</button>
          : <button title="Editar" style={btnAccion('#0057D8')} onClick={() => setModalEditar({ fila: f, copia: false })}>✏️</button>)}
        {tab !== 'bdc' && puedeOtorgar && !anulada && (
          <button title="Otorgar adicional / adelanto" style={btnAccion('#D97706')} onClick={() => setModalOtorgar(f)}>➕</button>
        )}
        {puedeEditar && !anulada && (tab === 'bdc'
          ? <button title="Duplicar" style={btnAccion('#7C3AED')} onClick={() => setModalEditarBdc({ fila: f, copia: true })}>📄</button>
          : <button title="Duplicar" style={btnAccion('#7C3AED')} onClick={() => setModalEditar({ fila: f, copia: true })}>📄</button>)}
        {puedeAnular && !anulada && (
          <button title="Anular" style={btnAccion('#DC2626')} onClick={() => setModalAnular({ fila: f, esBdc: tab === 'bdc' })}>🚫</button>
        )}
      </>
    )
  }

  // ══════════════════════════════════════════════════════════════
  // COLUMNAS (✅ PERÍODO compacto + ESTADO recalculado + AJUSTES agrupado)
  // ══════════════════════════════════════════════════════════════
  const columnas = tab !== 'bdc' ? [
    { key: 'periodo', label: 'PERÍODO', tipo: 'fecha', valor: (f) => f.fecha_inicio, render: renderPeriodo },
    { key: 'planta_nombre', label: 'PLANTA', tipo: 'text' },
    ...(tab === 'asesor' ? [{ key: 'asesor_nombre', label: 'ASESOR', tipo: 'text', bold: true }] : []),
    { key: 'proveedor_nombre', label: 'PROVEEDOR', tipo: 'text' },
    { key: 'producto_nombre', label: 'PRODUCTO', tipo: 'text' },
    { key: 'tipo_cuota', label: 'TIPO', tipo: 'text' },
    { key: 'cantidad', label: 'BASE', tipo: 'num', align: 'right', valor: (f) => fmtGLS(f.cantidad) },
    {
      key: 'ajustes', label: 'AJUSTES', tipo: 'num', align: 'left',
      valor: (f) => Number(f.cantidad_reasignada || 0) + Number(f.cantidad_adicional || 0) + Number(f.cantidad_adelanto || 0),
      render: (f) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', fontSize: '11px', lineHeight: '1.3' }}>
          <span style={{ color: '#6b7280' }}>Reasig: <strong>{fmtGLS(f.cantidad_reasignada)}</strong></span>
          <span style={{
            background: Number(f.cantidad_adicional) > 0 ? '#FEF3C7' : '#F3F4F6',
            color: Number(f.cantidad_adicional) > 0 ? '#92400E' : '#9ca3af',
            padding: '1px 6px', borderRadius: '4px', fontWeight: 800, alignSelf: 'flex-start',
          }}>
            +Adic {fmtGLS(f.cantidad_adicional)}
          </span>
          <span style={{
            background: Number(f.cantidad_adelanto) > 0 ? '#CFFAFE' : '#F3F4F6',
            color: Number(f.cantidad_adelanto) > 0 ? '#155E75' : '#9ca3af',
            padding: '1px 6px', borderRadius: '4px', fontWeight: 800, alignSelf: 'flex-start',
          }}>
            +Adel {fmtGLS(f.cantidad_adelanto)}
          </span>
        </div>
      ),
    },
    {
      key: 'disponible', label: 'DISP.', tipo: 'num', align: 'right',
      render: (f) => <strong style={{ color: '#0033A0' }}>{fmtGLS(calcularDisponible(f))}</strong>,
      valor: (f) => calcularDisponible(f),
    },
    { key: 'estado', label: 'ESTADO', tipo: 'text', render: renderEstado, valor: (f) => estadoReal(f) },
  ] : [
    { key: 'periodo', label: 'PERÍODO', tipo: 'fecha', valor: (f) => f.fecha_inicio, render: renderPeriodo },
    { key: 'planta_nombre', label: 'PLANTA', tipo: 'text' },
    { key: 'proveedor_nombre', label: 'PROVEEDOR', tipo: 'text' },
    { key: 'grupo_producto_nombre', label: 'GRUPO', tipo: 'text' },
    { key: 'dias_calendario', label: 'DÍAS CAL', tipo: 'num', align: 'right' },
    { key: 'dias_operativos', label: 'DÍAS OP', tipo: 'num', align: 'right' },
    { key: 'bdc', label: 'BDC', tipo: 'num', align: 'right', valor: (f) => fmtGLS(f.bdc) },
    { key: 'bdo', label: 'BDO', tipo: 'num', align: 'right', render: (f) => <strong style={{ color: '#7C3AED' }}>{fmtGLS(f.bdo)}</strong>, valor: (f) => f.bdo },
    { key: 'estado', label: 'ESTADO', tipo: 'text', render: renderEstado, valor: (f) => estadoReal(f) },
  ]

  // ✅ Columnas separadas para el CSV: desgrana AJUSTES en 3 columnas reales
  // (la tabla las muestra agrupadas, pero el reporte debe conservar granularidad)
  const columnasCSV = tab !== 'bdc' ? [
    { key: 'periodo', label: 'PERÍODO', valor: (f) => `${fmtFecha(f.fecha_inicio)} → ${fmtFecha(f.fecha_fin)}` },
    { key: 'planta_nombre', label: 'PLANTA' },
    ...(tab === 'asesor' ? [{ key: 'asesor_nombre', label: 'ASESOR' }] : []),
    { key: 'proveedor_nombre', label: 'PROVEEDOR' },
    { key: 'producto_nombre', label: 'PRODUCTO' },
    { key: 'tipo_cuota', label: 'TIPO' },
    { key: 'cantidad', label: 'BASE', valor: (f) => fmtGLS(f.cantidad) },
    { key: 'cantidad_reasignada', label: 'REASIGNADA', valor: (f) => fmtGLS(f.cantidad_reasignada) },
    { key: 'cantidad_adicional', label: 'ADICIONAL', valor: (f) => fmtGLS(f.cantidad_adicional) },
    { key: 'cantidad_adelanto', label: 'ADELANTO', valor: (f) => fmtGLS(f.cantidad_adelanto) },
    { key: 'disponible', label: 'DISPONIBLE', valor: (f) => fmtGLS(calcularDisponible(f)) },
    { key: 'estado', label: 'ESTADO', valor: (f) => badgeEstado(estadoReal(f)).texto },
  ] : columnas

  const visibles = aplicarFiltrosCliente(filas, filtros)

  const renderIndicadorRT = () => {
    const config = {
      [RT_STATUS.CONNECTING]:    { bg: '#FEF3C7', color: '#92400E', text: '🟡 Conectando...' },
      [RT_STATUS.LIVE]:          { bg: '#D1FAE5', color: '#065F46', text: '🟢 En vivo' },
      [RT_STATUS.RECONNECTING]:  { bg: '#FFEDD5', color: '#9A3412', text: '🟠 Reconectando...' },
      [RT_STATUS.ERROR]:         { bg: '#FEE2E2', color: '#991B1B', text: '🔴 Desconectado' },
    }
    const c = config[rtStatus]
    return (
      <span style={{
        padding: '4px 10px', borderRadius: '999px',
        backgroundColor: c.bg, color: c.color,
        fontSize: '11px', fontWeight: 700,
        display: 'inline-flex', alignItems: 'center', gap: '4px',
      }}>
        {c.text}
      </span>
    )
  }

  return (
    <div style={{ maxWidth: '100%', margin: '0 auto' }}>
      <style>{`
        @keyframes highlightFade {
          0% { background-color: #dbeafe; }
          70% { background-color: #dbeafe; }
          100% { background-color: transparent; }
        }
        @keyframes fadeBadge {
          0% { opacity: 1; transform: scale(1); }
          70% { opacity: 1; transform: scale(1); }
          100% { opacity: 0; transform: scale(0.8); }
        }
        .fila-nueva td {
          animation: highlightFade 3s ease-out forwards;
        }
      `}</style>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
        {TABS.map((t) => (
          <button key={t.id} onClick={() => { setTab(t.id); setFiltros(FILTROS_INICIALES) }} style={{
            padding: '9px 18px', borderRadius: '999px', fontWeight: 800, fontSize: '13px', cursor: 'pointer',
            border: tab === t.id ? '2px solid #0033A0' : '1px solid #d1d5db',
            background: tab === t.id ? '#0033A0' : 'white', color: tab === t.id ? 'white' : '#374151',
          }}>
            {t.label} ({counts[t.id]})
          </button>
        ))}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px', alignItems: 'center' }}>
          {renderIndicadorRT()}
          <Boton variante="outline" onClick={cargar} title="Refrescar manualmente">🔄</Boton>
          <Boton variante="outline" onClick={() => { exportarCSV(`stock_${tab}`, columnasCSV, visibles); toast.success('CSV exportado') }}>📥 Exportar CSV</Boton>
        </div>
      </div>

      <FiltrosRegistros
        filtros={filtros} setFiltros={setFiltros}
        plantas={plantas} proveedores={proveedores} grupos={grupos}
        estados={tab === 'bdc' ? ['activo', 'vencido', 'cancelado'] : ['activa', 'vencida', 'cancelada']}
      />

      <TablaRegistros
        columnas={columnas}
        filas={visibles}
        cargando={cargando}
        vacioTexto="No hay registros con los filtros aplicados."
        renderAcciones={acciones}
        classNameFila={(f) => registrosNuevos.has(f.id) ? 'fila-nueva' : ''}
      />

      {modalEditar && (
        <ModalEditarCuota fila={modalEditar.fila} copia={modalEditar.copia} tipo={tab === 'asesor' ? 'asesor' : 'planta'} plantas={plantas} onCerrar={() => setModalEditar(null)} onGuardado={refrescar} />
      )}
      {modalEditarBdc && (
        <ModalEditarBDC fila={modalEditarBdc.fila} copia={modalEditarBdc.copia} onCerrar={() => setModalEditarBdc(null)} onGuardado={refrescar} />
      )}
      {modalOtorgar && <ModalOtorgar fila={modalOtorgar} onCerrar={() => setModalOtorgar(null)} onGuardado={refrescar} />}
      {modalAnular && <ModalAnular fila={modalAnular.fila} esBdc={modalAnular.esBdc} rol={rol} onCerrar={() => setModalAnular(null)} onGuardado={refrescar} />}
      {expediente && (
        <DrawerExpediente fila={expediente.fila} esBdc={expediente.esBdc} puedeOtorgar={puedeOtorgar} onCerrar={() => setExpediente(null)} onCambios={refrescar} />
      )}
    </div>
  )
}
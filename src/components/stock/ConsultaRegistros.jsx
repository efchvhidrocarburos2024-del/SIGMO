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

const btnAccion = (color) => ({
  border: `1px solid ${color}`, background: 'white', color, borderRadius: '6px',
  width: '32px', height: '30px', padding: 0,
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  fontSize: '13px', fontWeight: 700, cursor: 'pointer', flex: '0 0 auto',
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

  // 🆕 NUEVO: Estado para rastregar registros recién llegados
  const [registrosNuevos, setRegistrosNuevos] = useState(new Set())
  const timersRef = useRef(new Map())

  const puedeEditar = puedeStock(permisos, rol, 'editar_stock', ROLES_EDICION_STOCK)
  const puedeOtorgar = puedeStock(permisos, rol, 'otorgar_stock', ROLES_OTORGA_STOCK)
  const puedeAnular = puedeStock(permisos, rol, 'anular_stock', ROLES_ANULA_STOCK)

  useEffect(() => {
    (async () => {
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

  // 🆕 NUEVO: Función para marcar un registro como "nuevo" temporalmente
  const marcarComoNuevo = useCallback((id) => {
    if (!id) return
    setRegistrosNuevos(prev => new Set([...prev, id]))
    // Limpiar el highlight después de 3 segundos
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

  // 🆕 NUEVO: Cleanup de timers al desmontar
  useEffect(() => {
    return () => {
      timersRef.current.forEach(timer => clearTimeout(timer))
    }
  }, [])

  // Realtime: suscripción a cambios
  useEffect(() => {
    const canales = []

    const canalCuotas = supabase
      .channel('cuotas-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'cuotas' },
        (payload) => {
          console.log('🔄 Cambio en cuotas:', payload.eventType, payload.new?.id)
          setRtStatus(RT_STATUS.LIVE)
          // 🆕 NUEVO: Si es INSERT, marcar el registro como nuevo
          if (payload.eventType === 'INSERT' && payload.new?.id) {
            marcarComoNuevo(payload.new.id)
          }
          cargar()
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') setRtStatus(RT_STATUS.LIVE)
        else if (status === 'CHANNEL_ERROR') setRtStatus(RT_STATUS.ERROR)
        else if (status === 'TIMED_OUT') setRtStatus(RT_STATUS.RECONNECTING)
      })
    canales.push(canalCuotas)

    const canalBdc = supabase
      .channel('bdc-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bdc' },
        (payload) => {
          console.log('🔄 Cambio en bdc:', payload.eventType, payload.new?.id)
          setRtStatus(RT_STATUS.LIVE)
          if (payload.eventType === 'INSERT' && payload.new?.id) {
            marcarComoNuevo(payload.new.id)
          }
          cargar()
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') setRtStatus(RT_STATUS.LIVE)
        else if (status === 'CHANNEL_ERROR') setRtStatus(RT_STATUS.ERROR)
        else if (status === 'TIMED_OUT') setRtStatus(RT_STATUS.RECONNECTING)
      })
    canales.push(canalBdc)

    return () => {
      canales.forEach((c) => supabase.removeChannel(c))
    }
  }, [cargar, marcarComoNuevo])

  const refrescar = () => {
    cargar()
    setModalEditar(null); setModalEditarBdc(null); setModalOtorgar(null); setModalAnular(null); setExpediente(null)
  }

  const acciones = (f) => {
    const anulada = (f.estado || '').toLowerCase().startsWith('cancel')
    const esNuevo = registrosNuevos.has(f.id)
    return (
      <>
        {/* 🆕 NUEVO: Badge "NUEVO" si el registro acaba de llegar */}
        {esNuevo && (
          <span style={{
            display: 'inline-block',
            padding: '2px 6px',
            borderRadius: '999px',
            backgroundColor: '#0033A0',
            color: 'white',
            fontSize: '9px',
            fontWeight: 800,
            marginRight: '4px',
            animation: 'fadeBadge 3s ease-out forwards',
          }}>
            🟢 NUEVO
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

  const columnas = tab !== 'bdc' ? [
    { key: 'periodo', label: 'PERÍODO', tipo: 'fecha', valor: (f) => f.fecha_inicio, render: (f) => `${fmtFecha(f.fecha_inicio)} → ${fmtFecha(f.fecha_fin)}` },
    { key: 'planta_nombre', label: 'PLANTA', tipo: 'text' },
    ...(tab === 'asesor' ? [{ key: 'asesor_nombre', label: 'ASESOR', tipo: 'text', bold: true }] : []),
    { key: 'proveedor_nombre', label: 'PROVEEDOR', tipo: 'text' },
    { key: 'producto_nombre', label: 'PRODUCTO', tipo: 'text' },
    { key: 'tipo_cuota', label: 'TIPO', tipo: 'text' },
    { key: 'cantidad', label: 'BASE', tipo: 'num', align: 'right', valor: (f) => fmtGLS(f.cantidad) },
    { key: 'cantidad_reasignada', label: 'REASIG.', tipo: 'num', align: 'right', valor: (f) => fmtGLS(f.cantidad_reasignada) },
    {
      key: 'cantidad_adicional', label: 'ADIC.', tipo: 'num', align: 'right',
      render: (f) => Number(f.cantidad_adicional) > 0
        ? <span style={{ background: '#FEF3C7', color: '#92400E', padding: '2px 8px', borderRadius: '999px', fontWeight: 800, fontSize: '11px' }}>{fmtGLS(f.cantidad_adicional)}</span>
        : '—',
      valor: (f) => f.cantidad_adicional,
    },
    {
      key: 'cantidad_adelanto', label: 'ADEL.', tipo: 'num', align: 'right',
      render: (f) => Number(f.cantidad_adelanto) > 0
        ? <span style={{ background: '#CFFAFE', color: '#155E75', padding: '2px 8px', borderRadius: '999px', fontWeight: 800, fontSize: '11px' }}>{fmtGLS(f.cantidad_adelanto)}</span>
        : '—',
      valor: (f) => f.cantidad_adelanto,
    },
    { key: 'disponible', label: 'DISPONIBLE', tipo: 'num', align: 'right', render: (f) => <strong style={{ color: '#0033A0' }}>{fmtGLS(calcularDisponible(f))}</strong>, valor: (f) => calcularDisponible(f) },
    {
      key: 'estado', label: 'ESTADO', tipo: 'text',
      render: (f) => { const b = badgeEstado(f.estado); return <span style={{ background: b.bg, color: b.color, padding: '3px 9px', borderRadius: '999px', fontSize: '11px', fontWeight: 800 }}>{b.texto}</span> },
    },
  ] : [
    { key: 'periodo', label: 'PERÍODO', tipo: 'fecha', valor: (f) => f.fecha_inicio, render: (f) => `${fmtFecha(f.fecha_inicio)} → ${fmtFecha(f.fecha_fin)}` },
    { key: 'planta_nombre', label: 'PLANTA', tipo: 'text' },
    { key: 'proveedor_nombre', label: 'PROVEEDOR', tipo: 'text' },
    { key: 'grupo_producto_nombre', label: 'GRUPO', tipo: 'text' },
    { key: 'dias_calendario', label: 'DÍAS CAL', tipo: 'num', align: 'right' },
    { key: 'dias_operativos', label: 'DÍAS OP', tipo: 'num', align: 'right' },
    { key: 'bdc', label: 'BDC', tipo: 'num', align: 'right', valor: (f) => fmtGLS(f.bdc) },
    { key: 'bdo', label: 'BDO', tipo: 'num', align: 'right', render: (f) => <strong style={{ color: '#7C3AED' }}>{fmtGLS(f.bdo)}</strong>, valor: (f) => f.bdo },
    {
      key: 'estado', label: 'ESTADO', tipo: 'text',
      render: (f) => { const b = badgeEstado(f.estado); return <span style={{ background: b.bg, color: b.color, padding: '3px 9px', borderRadius: '999px', fontSize: '11px', fontWeight: 800 }}>{b.texto}</span> },
    },
  ]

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
    <div style={{ maxWidth: '1400px', margin: '0 auto' }}>
      {/* 🆕 NUEVO: CSS para animación de highlight y fade del badge */}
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
        .fila-nueva {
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
          <Boton variante="outline" onClick={() => { exportarCSV(`stock_${tab}`, columnas, visibles); toast.success('CSV exportado') }}>📥 Exportar CSV</Boton>
        </div>
      </div>

      <FiltrosRegistros
        filtros={filtros} setFiltros={setFiltros}
        plantas={plantas} proveedores={proveedores} grupos={grupos}
        estados={tab === 'bdc' ? ['activo', 'vencido', 'cancelado'] : ['activa', 'vencida', 'cancelada']}
      />

      {/* 🆕 NUEVO: TablaRegistros con prop para aplicar clase de highlight */}
      <TablaRegistros
        columnas={columnas}
        filas={visibles}
        cargando={cargando}
        vacioTexto="No hay registros con los filtros aplicados."
        renderAcciones={acciones}
        // 🆕 NUEVO: Función que devuelve la clase CSS para cada fila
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
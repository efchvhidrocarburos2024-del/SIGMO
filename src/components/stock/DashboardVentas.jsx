// src/components/stock/DashboardVentas.jsx
import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { supabase } from '../../supabase'
import toast from 'react-hot-toast'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell
} from 'recharts'
import { Card, Boton } from '../ui'
import { fmtGLS } from '../../utils/stock'

// ── Paleta de colores ─────────────────────────────────────────────
const AZUL = '#0033A0'
const AZUL_MEDIO = '#0057D8'
const CYAN = '#00AEEF'
const VERDE = '#166534'
const ROJO = '#DC2626'
const AMARILLO = '#D97706'
const GRIS = '#6b7280'
const GRIS_CLARO = '#F1F5F9'

// ── Mapeo de color por ESTADO_SCOP (regla de negocio) ─────────────
const ESTADO_COLOR = {
  'SOLICITADA': '#EAB308',
  'VENDIDA': '#EAB308',
  'POR DESPACHAR': '#166534',
  'DESPACHADA': '#166534',
  'CERRADA': '#166534',
  'RECHAZADA': '#DC2626',
  'ANULADA': '#DC2626',
}

const ESTADO_BG = {
  'SOLICITADA': '#FEF3C7',
  'VENDIDA': '#FEF3C7',
  'POR DESPACHAR': '#DCFCE7',
  'DESPACHADA': '#DCFCE7',
  'CERRADA': '#DCFCE7',
  'RECHAZADA': '#FEE2E2',
  'ANULADA': '#FEE2E2',
}

const COLORES_PASTEL = ['#0033A0', '#0057D8', '#00AEEF', '#166534', '#D97706', '#DC2626', '#6b7280', '#8B5CF6']

// ── Presets de fecha (Slicer) ─────────────────────────────────────
const PRESETS = [
  { id: 'hoy', label: 'Hoy' },
  { id: 'ayer', label: 'Ayer' },
  { id: '7dias', label: '7 días' },
  { id: '30dias', label: '30 días' },
  { id: 'mes', label: 'Mes actual' },
  { id: 'custom', label: 'Personalizado' },
]

// ── Utilidades de formato ─────────────────────────────────────────
const fmtFecha = (d) => {
  if (!d) return '—'
  const fecha = new Date(d)
  const dd = String(fecha.getDate()).padStart(2, '0')
  const mm = String(fecha.getMonth() + 1).padStart(2, '0')
  const yy = String(fecha.getFullYear()).slice(2)
  const hh = String(fecha.getHours()).padStart(2, '0')
  const min = String(fecha.getMinutes()).padStart(2, '0')
  return `${dd}/${mm}/${yy} ${hh}:${min}`
}

const fmtFechaCorta = (d) => {
  if (!d) return '—'
  const fecha = new Date(d)
  const dd = String(fecha.getDate()).padStart(2, '0')
  const mm = String(fecha.getMonth() + 1).padStart(2, '0')
  const yy = String(fecha.getFullYear()).slice(2)
  return `${dd}/${mm}/${yy}`
}

const fmtMoneda = (n) =>
  new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN', maximumFractionDigits: 0 }).format(Number(n || 0))

const toISO = (d) => d.toISOString().slice(0, 10)

const getRangoPorPreset = (presetId) => {
  const hoy = new Date()
  let desde = hoy, hasta = hoy
  switch (presetId) {
    case 'ayer':
      desde = new Date(hoy.getTime() - 24 * 3600 * 1000)
      hasta = desde
      break
    case '7dias':
      desde = new Date(hoy.getTime() - 6 * 24 * 3600 * 1000)
      break
    case '30dias':
      desde = new Date(hoy.getTime() - 29 * 24 * 3600 * 1000)
      break
    case 'mes':
      desde = new Date(hoy.getFullYear(), hoy.getMonth(), 1)
      hasta = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0)
      break
    default:
      break
  }
  return { desde: toISO(desde), hasta: toISO(hasta) }
}

export default function DashboardVentas({ rol, permisos, onVolver, modo = 'ventas' }) {
  const esPedidos = modo === 'pedidos'
  const vistaSQL = esPedidos ? 'vw_control_registro_pedidos' : 'vw_dashboard_ventas_detalle'
  const funcionKPIs = esPedidos ? 'fn_kpis_registro_pedidos' : 'fn_kpis_ventas_detalle'
  const titulo = esPedidos ? 'CONTROL DE REGISTRO DE PEDIDOS' : 'DASHBOARD DE VENTAS'
  const icono = esPedidos ? '📋' : '📊'
  const tituloTabla = esPedidos ? '📋 Detalle - Registro de Pedidos' : '📋 Detalle - Operaciones de Venta'

  // ── Estado de datos ─────────────────────────────────────────────
  const [filas, setFilas] = useState([])
  const [kpis, setKpis] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [ultimaActualizacion, setUltimaActualizacion] = useState(null)

  // ── Slicer de fecha ─────────────────────────────────────────────
  const hoy = new Date().toISOString().slice(0, 10)
  const [preset, setPreset] = useState('hoy')
  const [desde, setDesde] = useState(hoy)
  const [hasta, setHasta] = useState(hoy)
  const [modoKPI, setModoKPI] = useState('total') // 'total' | 'promedio'

  // ── Filtros comunes ─────────────────────────────────────────────
  const [filtroPlanta, setFiltroPlanta] = useState('')
  const [filtroAsesor, setFiltroAsesor] = useState('')
  const [filtroProducto, setFiltroProducto] = useState('')
  const [filtroCliente, setFiltroCliente] = useState('')
  const [filtroEstado, setFiltroEstado] = useState('')
  const [busqueda, setBusqueda] = useState('')

  // ── Filtros específicos modo "pedidos" ──────────────────────────
  const [filtroProveedor, setFiltroProveedor] = useState('')
  const [estadosActivos, setEstadosActivos] = useState([])

  // ── KPIs interactivos ───────────────────────────────────────────
  const [kpiActivo, setKpiActivo] = useState('') // 'match' | 'diferente' | ''

  // ── Paginación y ordenamiento ───────────────────────────────────
  const [pagina, setPagina] = useState(1)
  const [filasPorPagina, setFilasPorPagina] = useState(25)
  const [ordenCampo, setOrdenCampo] = useState('galonaje')
  const [ordenDir, setOrdenDir] = useState('desc')

  // ── Aplicar preset de fecha ─────────────────────────────────────
  const aplicarPreset = (id) => {
    setPreset(id)
    if (id !== 'custom') {
      const r = getRangoPorPreset(id)
      setDesde(r.desde)
      setHasta(r.hasta)
    }
  }

  // ── Días del rango (para toggle Total/Promedio) ─────────────────
  const diasRango = useMemo(() => {
    const d1 = new Date(desde)
    const d2 = new Date(hasta)
    return Math.max(1, Math.round((d2 - d1) / (24 * 3600 * 1000)) + 1)
  }, [desde, hasta])

  // ── Carga de datos ──────────────────────────────────────────────
  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const { data: k } = await supabase.rpc(funcionKPIs, {
        p_desde: desde,
        p_hasta: hasta
      })
      setKpis(k)

      let q = supabase
        .from(vistaSQL)
        .select('*')
        .gte('fecha_registro', `${desde}T00:00:00`)
        .lte('fecha_registro', `${hasta}T23:59:59`)

      if (filtroPlanta) q = q.eq('planta', filtroPlanta)
      if (filtroAsesor) q = q.eq('asesor', filtroAsesor)
      if (filtroProducto) q = q.eq('producto', filtroProducto)
      if (filtroCliente) q = q.ilike('cliente', `%${filtroCliente}%`)
      if (filtroProveedor) q = q.eq('proveedor', filtroProveedor)
      if (filtroEstado) q = q.eq('estado_scop', filtroEstado)
      if (estadosActivos.length > 0) q = q.in('estado_scop', estadosActivos)
      if (kpiActivo === 'match') q = q.eq('match_placas', 'match')
      if (kpiActivo === 'diferente') q = q.in('match_placas', ['diferente', 'sin_pvo'])
      if (busqueda) {
        q = q.or(`placa_ventas.ilike.%${busqueda}%,placa_pvo.ilike.%${busqueda}%,nro_scop.ilike.%${busqueda}%,conductor.ilike.%${busqueda}%,cliente.ilike.%${busqueda}%`)
      }

      const { data, error } = await q
      if (error) throw error
      setFilas(data || [])
      setUltimaActualizacion(new Date())
      setPagina(1)
    } catch (e) {
      toast.error('Error: ' + e.message)
    } finally {
      setCargando(false)
    }
  }, [funcionKPIs, vistaSQL, desde, hasta, filtroPlanta, filtroAsesor, filtroProducto, filtroCliente, filtroEstado, filtroProveedor, busqueda, estadosActivos, kpiActivo])

  useEffect(() => { cargar() }, [cargar])

  // ── Datos para gráficos ─────────────────────────────────────────
  const porPlanta = {}
  filas.forEach((f) => {
    porPlanta[f.planta] = porPlanta[f.planta] || { planta: f.planta, galonaje: 0 }
    porPlanta[f.planta].galonaje += Number(f.galonaje || 0)
  })
  const datosPlanta = Object.values(porPlanta).sort((a, b) => b.galonaje - a.galonaje).slice(0, 10)

  const porProducto = {}
  filas.forEach((f) => {
    porProducto[f.producto] = porProducto[f.producto] || { producto: f.producto, galonaje: 0 }
    porProducto[f.producto].galonaje += Number(f.galonaje || 0)
  })
  const totalGalonaje = Object.values(porProducto).reduce((a, b) => a + b.galonaje, 0)
  const datosProducto = Object.values(porProducto)
    .map((d) => ({ ...d, porcentaje: totalGalonaje > 0 ? Math.round((d.galonaje / totalGalonaje) * 100) : 0 }))
    .sort((a, b) => b.galonaje - a.galonaje)
    .slice(0, 6)

  const porAsesor = {}
  filas.forEach((f) => {
    const key = f.asesor || 'SIN ASESOR'
    porAsesor[key] = porAsesor[key] || { asesor: key, galonaje: 0 }
    porAsesor[key].galonaje += Number(f.galonaje || 0)
  })
  const datosAsesor = Object.values(porAsesor).sort((a, b) => b.galonaje - a.galonaje).slice(0, 5)

  // Galonaje por estado (modo pedidos)
  const porEstado = {}
  filas.forEach((f) => {
    const key = f.estado_scop || 'SIN ESTADO'
    porEstado[key] = porEstado[key] || { estado: key, galonaje: 0, cantidad: 0 }
    porEstado[key].galonaje += Number(f.galonaje || 0)
    porEstado[key].cantidad += 1
  })
  const datosEstado = Object.values(porEstado).sort((a, b) => b.galonaje - a.galonaje)

  // Contadores de estado (para botones)
  const conteoEstados = {}
  filas.forEach((f) => {
    const key = f.estado_scop || 'SIN ESTADO'
    conteoEstados[key] = (conteoEstados[key] || 0) + 1
  })

  // ── Ordenamiento y paginación ───────────────────────────────────
  const filasOrdenadas = [...filas].sort((a, b) => {
    const valA = a[ordenCampo]
    const valB = b[ordenCampo]
    if (valA === valB) return 0
    if (valA === null || valA === undefined) return 1
    if (valB === null || valB === undefined) return -1
    const cmp = typeof valA === 'number' ? valA - valB : String(valA).localeCompare(String(valB))
    return ordenDir === 'asc' ? cmp : -cmp
  })

  const totalFilas = filasOrdenadas.length
  const totalPaginas = Math.ceil(totalFilas / filasPorPagina) || 1
  const filasPaginadas = filasOrdenadas.slice((pagina - 1) * filasPorPagina, pagina * filasPorPagina)

  const handleOrden = (campo) => {
    if (ordenCampo === campo) {
      setOrdenDir(ordenDir === 'asc' ? 'desc' : 'asc')
    } else {
      setOrdenCampo(campo)
      setOrdenDir('desc')
    }
  }

  const getIconoOrden = (campo) => {
    if (ordenCampo !== campo) return ' ⇅'
    return ordenDir === 'asc' ? ' ↑' : ' ↓'
  }

  // ── Toggle de estado (modo pedidos) ─────────────────────────────
  const toggleEstado = (estado) => {
    setEstadosActivos(prev =>
      prev.includes(estado) ? prev.filter(e => e !== estado) : [...prev, estado]
    )
  }

  // ── Limpiar filtros ─────────────────────────────────────────────
  const limpiarTodo = () => {
    setFiltroPlanta('')
    setFiltroAsesor('')
    setFiltroProducto('')
    setFiltroCliente('')
    setFiltroEstado('')
    setFiltroProveedor('')
    setEstadosActivos([])
    setKpiActivo('')
    setBusqueda('')
    aplicarPreset('hoy')
  }

  // ── Chips de filtros activos ────────────────────────────────────
  const chips = []
  if (preset !== 'hoy' || desde !== hasta) {
    chips.push({ label: `📅 ${fmtFechaCorta(desde)}${desde !== hasta ? ' → ' + fmtFechaCorta(hasta) : ''}`, color: AZUL, onClear: () => aplicarPreset('hoy') })
  }
  if (filtroPlanta) chips.push({ label: `🏭 ${filtroPlanta}`, color: AZUL, onClear: () => setFiltroPlanta('') })
  if (filtroAsesor) chips.push({ label: `👤 ${filtroAsesor}`, color: AZUL, onClear: () => setFiltroAsesor('') })
  if (filtroProducto) chips.push({ label: `⛽ ${filtroProducto}`, color: AZUL, onClear: () => setFiltroProducto('') })
  if (filtroCliente) chips.push({ label: `🏢 ${filtroCliente}`, color: AZUL, onClear: () => setFiltroCliente('') })
  if (filtroProveedor) chips.push({ label: `📦 ${filtroProveedor}`, color: AZUL, onClear: () => setFiltroProveedor('') })
  if (filtroEstado) chips.push({ label: `📦 ${filtroEstado}`, color: ESTADO_COLOR[filtroEstado] || GRIS, onClear: () => setFiltroEstado('') })
  estadosActivos.forEach(e => chips.push({ label: `🎨 ${e}`, color: ESTADO_COLOR[e] || GRIS, onClear: () => toggleEstado(e) }))
  if (kpiActivo) chips.push({ label: `🔍 ${kpiActivo === 'match' ? '✅ Match' : '❌ Diferente'}`, color: kpiActivo === 'match' ? VERDE : ROJO, onClear: () => setKpiActivo('') })
  if (busqueda) chips.push({ label: `🔎 "${busqueda}"`, color: GRIS, onClear: () => setBusqueda('') })

  // ── KPI Card interactiva ────────────────────────────────────────
  const kpiCard = (titulo, valor, sub, color, icono, onClick) => {
    const activo = kpiActivo === titulo
    return (
      <Card
        onClick={onClick}
        style={{
          padding: '14px 12px',
          textAlign: 'center',
          background: `linear-gradient(135deg, ${color} 0%, ${color}dd 100%)`,
          color: 'white',
          boxShadow: activo ? `0 0 0 3px ${color}, 0 8px 20px rgba(0,0,0,0.25)` : '0 4px 12px rgba(0,0,0,0.15)',
          border: 'none',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '130px',
          cursor: onClick ? 'pointer' : 'default',
          transition: 'all 0.2s',
          transform: activo ? 'scale(1.03)' : 'scale(1)',
          position: 'relative'
        }}
      >
        {activo && (
          <div style={{
            position: 'absolute', top: '6px', right: '8px',
            background: 'rgba(255,255,255,0.95)', color: color,
            borderRadius: '50%', width: '20px', height: '20px',
            display: 'grid', placeItems: 'center', fontSize: '12px', fontWeight: 900
          }}>✓</div>
        )}
        <div style={{ fontSize: '22px', marginBottom: '4px', lineHeight: 1 }}>{icono}</div>
        <div style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.5px', opacity: 0.95, marginBottom: '6px', lineHeight: 1.2, wordWrap: 'break-word', whiteSpace: 'normal', maxWidth: '100%', textTransform: 'uppercase' }}>
          {titulo}
        </div>
        <div style={{ fontSize: '20px', fontWeight: 900, margin: '4px 0', lineHeight: 1.1, wordWrap: 'break-word', overflowWrap: 'break-word', maxWidth: '100%' }}>
          {valor}
        </div>
        <div style={{ fontSize: '10px', opacity: 0.9, lineHeight: 1.2, wordWrap: 'break-word', whiteSpace: 'normal', maxWidth: '100%' }}>
          {sub}
        </div>
      </Card>
    )
  }

  // ── Badges ──────────────────────────────────────────────────────
  const getMatchBadge = (match) => {
    switch (match) {
      case 'match': return { label: '✅ Match', color: VERDE, bg: '#DCFCE7' }
      case 'diferente': return { label: '❌ Diferente', color: ROJO, bg: '#FEE2E2' }
      case 'sin_pvo': return { label: '⚠️ Sin PVO', color: AMARILLO, bg: '#FEF3C7' }
      case 'sin_venta': return { label: '⚠️ Sin Venta', color: GRIS, bg: '#F3F4F6' }
      default: return { label: '—', color: GRIS, bg: '#F3F4F6' }
    }
  }

  const getEstadoBadge = (estado) => {
    if (!estado) return { label: '—', color: GRIS, bg: '#F3F4F6' }
    return {
      label: estado,
      color: ESTADO_COLOR[estado] || GRIS,
      bg: ESTADO_BG[estado] || '#F3F4F6'
    }
  }

  // ── Exportar CSV ────────────────────────────────────────────────
  const exportarCSV = () => {
    const headers = esPedidos
      ? 'Planta,Proveedor,Asesor,Producto,Galonaje,Cliente,Conductor,Placa Ventas,Placa PVO,Match,SCOP,Estado SCOP,Tipo Negocio,Facturador,Fecha Registro'
      : 'Planta,Proveedor,Asesor,Producto,Galonaje,Cliente,Conductor,Placa Ventas,Placa PVO,Match,SCOP,Estado SCOP,Tipo Negocio,Facturador,Fecha Registro'
    const csv = [headers,
      ...filasOrdenadas.map(f => `${f.planta},${f.proveedor || ''},${f.asesor || ''},${f.producto},${f.galonaje},${f.cliente || ''},${f.conductor || ''},${f.placa_ventas || ''},${f.placa_pvo || ''},${f.match_placas},${f.nro_scop || ''},${f.estado_scop || ''},${f.tipo_negocio || ''},${f.facturador || ''},${fmtFecha(f.fecha_registro)}`)
    ].join('\n')
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${esPedidos ? 'registro_pedidos' : 'ventas_detalle'}_${desde}_${hasta}.csv`
    a.click()
    toast.success('CSV exportado')
  }

  if (cargando) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: GRIS, minHeight: '100vh', background: GRIS_CLARO }}>
        <div style={{ fontSize: '48px', marginBottom: '16px' }}>{icono}</div>
        <div style={{ fontSize: '16px', fontWeight: 600 }}>Cargando {titulo}…</div>
      </div>
    )
  }

  // ── Columnas de la tabla ────────────────────────────────────────
  const columnas = [
    { campo: 'planta', label: 'Planta', align: 'left', width: '9%' },
    { campo: 'proveedor', label: 'Proveedor', align: 'left', width: '12%' },
    { campo: 'asesor', label: 'Asesor', align: 'left', width: '11%' },
    { campo: 'producto', label: 'Producto', align: 'left', width: '12%' },
    { campo: 'galonaje', label: 'Galonaje', align: 'right', width: '9%' },
    { campo: 'cliente', label: 'Cliente', align: 'left', width: '15%' },
    { campo: 'conductor', label: 'Conductor', align: 'left', width: '12%' },
    { campo: 'placa_ventas', label: 'Placa Ventas', align: 'center', width: '7%' },
    { campo: 'placa_pvo', label: 'Placa PVO', align: 'center', width: '7%' },
    { campo: 'match_placas', label: 'Match', align: 'center', width: '7%' },
    { campo: 'nro_scop', label: 'SCOP', align: 'center', width: '7%' },
    { campo: 'estado_scop', label: 'Estado', align: 'center', width: '7%' },
    { campo: 'fecha_registro', label: 'Fecha', align: 'center', width: '9%' }
  ]

  return (
    <div style={{ minHeight: '100vh', backgroundColor: GRIS_CLARO }}>
      {/* ═══ HEADER ÚNICO ═══ */}
      <header style={{
        background: `linear-gradient(118deg, #001B5E 0%, ${AZUL} 45%, ${AZUL_MEDIO} 78%, ${CYAN} 100%)`,
        padding: '16px 40px',
        boxShadow: '0 4px 12px rgba(0,27,94,0.3)',
        borderBottom: `3px solid ${CYAN}`,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <button onClick={onVolver} style={{
            background: 'rgba(255,255,255,0.15)',
            border: '1px solid rgba(255,255,255,0.3)',
            color: 'white', padding: '8px 16px', borderRadius: '6px',
            cursor: 'pointer', fontSize: '13px', fontWeight: 600
          }}>← Volver al Menú</button>
          <div style={{
            width: '48px', height: '48px', display: 'grid', placeItems: 'center',
            fontSize: '24px', borderRadius: '12px',
            background: 'rgba(255,255,255,0.2)', border: '1px solid rgba(255,255,255,0.3)'
          }}>{icono}</div>
          <div>
            <h1 style={{ margin: 0, color: 'white', fontSize: '22px', fontWeight: 900, letterSpacing: '0.5px' }}>
              {titulo}
            </h1>
            <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: '11px', marginTop: '2px' }}>
              {ultimaActualizacion && `🕐 Actualizado: ${ultimaActualizacion.toLocaleString('es-PE')}`}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{
            width: '10px', height: '10px', borderRadius: '50%',
            background: '#10B981', boxShadow: '0 0 8px rgba(16,185,129,0.6)',
            animation: 'pulse 2s infinite'
          }} />
          <span style={{ color: 'white', fontSize: '12px', fontWeight: 600 }}>En vivo</span>
        </div>
      </header>

      {/* ═══ LAYOUT: SIDEBAR + CONTENIDO ═══ */}
      <div style={{ display: 'flex', gap: '16px', padding: '20px 40px', maxWidth: '1800px', margin: '0 auto' }}>

        {/* ── Sidebar (solo modo pedidos) ── */}
        {esPedidos && (
          <aside style={{ width: '220px', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <Card style={{ padding: '12px', border: `2px solid ${AZUL}` }}>
              <div style={{ background: AZUL, color: 'white', padding: '6px 10px', margin: '-12px -12px 10px -12px', fontSize: '12px', fontWeight: 800, textAlign: 'center' }}>
                🏭 Planta
              </div>
              <select value={filtroPlanta} onChange={(e) => setFiltroPlanta(e.target.value)}
                style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '12px' }}>
                <option value="">Todas</option>
                {[...new Set(filas.map(f => f.planta).filter(Boolean))].sort().map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </Card>

            <Card style={{ padding: '12px', border: `2px solid ${AZUL}` }}>
              <div style={{ background: AZUL, color: 'white', padding: '6px 10px', margin: '-12px -12px 10px -12px', fontSize: '12px', fontWeight: 800, textAlign: 'center' }}>
                🏢 Proveedor
              </div>
              <select value={filtroProveedor} onChange={(e) => setFiltroProveedor(e.target.value)}
                style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '12px' }}>
                <option value="">Todos</option>
                {[...new Set(filas.map(f => f.proveedor).filter(Boolean))].sort().map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </Card>

            <Card style={{ padding: '12px', border: `2px solid ${AZUL}` }}>
              <div style={{ background: AZUL, color: 'white', padding: '6px 10px', margin: '-12px -12px 10px -12px', fontSize: '12px', fontWeight: 800, textAlign: 'center' }}>
                👤 Asesor
              </div>
              <div style={{ maxHeight: '200px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <button onClick={() => setFiltroAsesor('')}
                  style={{
                    padding: '6px 10px', borderRadius: '4px', border: '1px solid #D1D5DB',
                    background: !filtroAsesor ? AZUL : 'white',
                    color: !filtroAsesor ? 'white' : '#374151',
                    fontSize: '11px', cursor: 'pointer', textAlign: 'left', fontWeight: 600
                  }}>TODOS</button>
                {[...new Set(filas.map(f => f.asesor).filter(Boolean))].sort().map(a => (
                  <button key={a} onClick={() => setFiltroAsesor(a)}
                    style={{
                      padding: '6px 10px', borderRadius: '4px', border: '1px solid #D1D5DB',
                      background: filtroAsesor === a ? AZUL : 'white',
                      color: filtroAsesor === a ? 'white' : '#374151',
                      fontSize: '11px', cursor: 'pointer', textAlign: 'left', fontWeight: 600
                    }}>
                    {a}
                  </button>
                ))}
              </div>
            </Card>

            <Boton variante="outline" onClick={limpiarTodo} style={{ fontSize: '11px', padding: '8px' }}>
              🧹 Limpiar filtros
            </Boton>
          </aside>
        )}

        {/* ── Contenido principal ── */}
        <div style={{ flex: 1, minWidth: 0 }}>
          {/* ═══ FILTROS SUPERIORES ═══ */}
          <Card style={{ padding: '16px', marginBottom: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
            {/* Slicer de fecha con presets */}
            <div style={{ marginBottom: '12px' }}>
              <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '6px', textTransform: 'uppercase' }}>
                📅 Fecha
              </label>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                {PRESETS.map(p => (
                  <button key={p.id} onClick={() => aplicarPreset(p.id)}
                    style={{
                      padding: '6px 12px', borderRadius: '16px',
                      border: `1px solid ${preset === p.id ? AZUL : '#D1D5DB'}`,
                      background: preset === p.id ? AZUL : 'white',
                      color: preset === p.id ? 'white' : '#374151',
                      fontSize: '11px', fontWeight: 700, cursor: 'pointer', transition: 'all 0.2s'
                    }}>
                    {p.label}
                  </button>
                ))}
                {preset === 'custom' && (
                  <>
                    <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)}
                      style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '12px' }} />
                    <span style={{ color: GRIS, fontSize: '12px' }}>→</span>
                    <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)}
                      style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '12px' }} />
                  </>
                )}
                <span style={{ marginLeft: 'auto', fontSize: '11px', color: GRIS, fontWeight: 600 }}>
                  {fmtFechaCorta(desde)} → {fmtFechaCorta(hasta)} · {diasRango} día{diasRango !== 1 ? 's' : ''} · {totalFilas} registros
                </span>
              </div>
            </div>

            {/* Filtros adicionales */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px', alignItems: 'end' }}>
              {!esPedidos && (
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>🏭 Planta</label>
                  <select value={filtroPlanta} onChange={(e) => setFiltroPlanta(e.target.value)}
                    style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }}>
                    <option value="">Todas</option>
                    {[...new Set(filas.map(f => f.planta).filter(Boolean))].sort().map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
              )}
              {!esPedidos && (
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>👤 Asesor</label>
                  <select value={filtroAsesor} onChange={(e) => setFiltroAsesor(e.target.value)}
                    style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }}>
                    <option value="">Todos</option>
                    {[...new Set(filas.map(f => f.asesor).filter(Boolean))].sort().map(a => <option key={a} value={a}>{a}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>⛽ Producto</label>
                <select value={filtroProducto} onChange={(e) => setFiltroProducto(e.target.value)}
                  style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }}>
                  <option value="">Todos</option>
                  {[...new Set(filas.map(f => f.producto).filter(Boolean))].sort().map(p => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>🏢 Cliente</label>
                <input type="text" value={filtroCliente} onChange={(e) => setFiltroCliente(e.target.value)}
                  placeholder="Buscar cliente..."
                  style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }} />
              </div>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>📦 Estado SCOP</label>
                <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}
                  style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }}>
                  <option value="">Todos</option>
                  <option value="SOLICITADA">SOLICITADA</option>
                  <option value="VENDIDA">VENDIDA</option>
                  <option value="POR DESPACHAR">POR DESPACHAR</option>
                  <option value="DESPACHADA">DESPACHADA</option>
                  <option value="CERRADA">CERRADA</option>
                  <option value="RECHAZADA">RECHAZADA</option>
                  <option value="ANULADA">ANULADA</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>🔍 Buscar</label>
                <input type="text" value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="SCOP / Placa / Conductor..."
                  style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }} />
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <Boton variante="outline" onClick={cargar} style={{ flex: 1 }}>🔄 Actualizar</Boton>
                <Boton variante="primary" onClick={exportarCSV}>📥 CSV</Boton>
              </div>
            </div>
          </Card>

          {/* ═══ CHIPS DE FILTROS ACTIVOS ═══ */}
          {chips.length > 0 && (
            <div style={{
              display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center',
              padding: '10px 14px', marginBottom: '12px',
              background: 'white', borderRadius: '8px', border: '1px solid #E5E7EB',
              boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
            }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: GRIS }}>Filtros activos:</span>
              {chips.map((c, i) => (
                <span key={i} style={{
                  display: 'inline-flex', alignItems: 'center', gap: '6px',
                  padding: '4px 10px', borderRadius: '14px',
                  background: c.color, color: 'white',
                  fontSize: '11px', fontWeight: 700
                }}>
                  {c.label}
                  <button onClick={c.onClear} style={{
                    background: 'rgba(255,255,255,0.25)', border: 'none', color: 'white',
                    borderRadius: '50%', width: '16px', height: '16px', cursor: 'pointer',
                    fontSize: '10px', lineHeight: 1, display: 'grid', placeItems: 'center'
                  }}>✕</button>
                </span>
              ))}
              <button onClick={limpiarTodo} style={{
                marginLeft: 'auto', padding: '4px 10px', borderRadius: '14px',
                border: '1px solid #D1D5DB', background: 'white', color: GRIS,
                fontSize: '11px', fontWeight: 700, cursor: 'pointer'
              }}>🧹 Limpiar todo</button>
            </div>
          )}

          {/* ═══ BOTONES DE ESTADO (solo modo pedidos) ═══ */}
          {esPedidos && (
            <Card style={{ padding: '12px 16px', marginBottom: '12px', border: `2px solid ${AZUL}` }}>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: AZUL }}>🎨 Estado de pedido:</span>
                {['SOLICITADA', 'VENDIDA', 'POR DESPACHAR', 'DESPACHADA', 'CERRADA', 'RECHAZADA', 'ANULADA'].map(estado => {
                  const color = ESTADO_COLOR[estado] || GRIS
                  const bg = ESTADO_BG[estado] || '#F3F4F6'
                  const activo = estadosActivos.includes(estado)
                  const conteo = conteoEstados[estado] || 0
                  return (
                    <button key={estado} onClick={() => toggleEstado(estado)}
                      style={{
                        padding: '6px 12px', borderRadius: '6px',
                        border: `2px solid ${color}`,
                        background: activo ? color : bg,
                        color: activo ? 'white' : color,
                        fontSize: '11px', fontWeight: 800, cursor: 'pointer',
                        transition: 'all 0.2s'
                      }}>
                      {estado} ({conteo})
                    </button>
                  )
                })}
              </div>
            </Card>
          )}

          {/* ═══ TOGGLE TOTAL/PROMEDIO (rango > 1 día) ═══ */}
          {diasRango > 1 && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '8px', gap: '4px' }}>
              <span style={{ fontSize: '11px', color: GRIS, fontWeight: 600, alignSelf: 'center', marginRight: '4px' }}>Modo KPIs:</span>
              {['total', 'promedio'].map(m => (
                <button key={m} onClick={() => setModoKPI(m)}
                  style={{
                    padding: '4px 10px', borderRadius: '12px',
                    border: `1px solid ${modoKPI === m ? AZUL : '#D1D5DB'}`,
                    background: modoKPI === m ? AZUL : 'white',
                    color: modoKPI === m ? 'white' : '#374151',
                    fontSize: '11px', fontWeight: 700, cursor: 'pointer'
                  }}>
                  {m === 'total' ? 'Total' : 'Promedio/día'}
                </button>
              ))}
            </div>
          )}

          {/* ═══ KPIs ═══ */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginBottom: '16px' }}>
            {esPedidos ? (
              <>
                {kpiCard('GALONAJE', fmtGLS(diasRango > 1 && modoKPI === 'promedio' ? (kpis?.galonaje_total || 0) / diasRango : (kpis?.galonaje_total || 0)),
                  diasRango > 1 && modoKPI === 'promedio' ? 'gls/día' : 'gls pedidos', AZUL, '⛽')}
                {kpiCard('MONTO', fmtMoneda(diasRango > 1 && modoKPI === 'promedio' ? (kpis?.monto_total || 0) / diasRango : (kpis?.monto_total || 0)),
                  diasRango > 1 && modoKPI === 'promedio' ? 'S/ día' : 'facturado', VERDE, '💰')}
                {kpiCard('N° PEDIDOS', kpis?.n_pedidos || 0, `${kpis?.n_asesores || 0} asesores`, CYAN, '📋')}
                {kpiCard('N° CISTERNAS', kpis?.n_cisternas || 0, 'placas únicas', '#7C3AED', '🚛')}
                {kpiCard('CLIENTES', kpis?.n_clientes || 0, `ticket ${fmtMoneda(kpis?.ticket_promedio || 0)}`, '#7C3AED', '🏢')}
                {kpiCard('PLACAS MATCH', `${kpis?.placas_match || 0}`,
                  `${kpis?.placas_match && kpis?.n_pedidos ? Math.round((kpis.placas_match / kpis.n_pedidos) * 100) : 0}% del total`,
                  VERDE, '✅', () => setKpiActivo(kpiActivo === 'PLACAS MATCH' ? '' : 'match'))}
                {kpiCard('PLACAS DIFF', `${kpis?.placas_diferente || 0}`, `${kpis?.placas_sin_pvo || 0} sin PVO`,
                  ROJO, '❌', () => setKpiActivo(kpiActivo === 'PLACAS DIFF' ? '' : 'diferente'))}
              </>
            ) : (
              <>
                {kpiCard('GALONAJE', fmtGLS(kpis?.galonaje || 0), 'gls vendidos', AZUL, '⛽')}
                {kpiCard('MONTO', fmtMoneda(kpis?.monto || 0), 'facturado', VERDE, '💰')}
                {kpiCard('OPERACIONES', kpis?.operaciones || 0, `${kpis?.asesores || 0} asesores`, CYAN, '📋')}
                {kpiCard('CLIENTES', kpis?.clientes || 0, `ticket ${fmtMoneda(kpis?.ticket_promedio || 0)}`, '#7C3AED', '🏢')}
                {kpiCard('PLACAS MATCH', `${kpis?.placas_match || 0}`,
                  `${kpis?.placas_match && kpis?.operaciones ? Math.round((kpis.placas_match / kpis.operaciones) * 100) : 0}% del total`,
                  VERDE, '✅', () => setKpiActivo(kpiActivo === 'PLACAS MATCH' ? '' : 'match'))}
                {kpiCard('PLACAS DIFF', `${kpis?.placas_diferente || 0}`, `${kpis?.placas_sin_pvo || 0} sin PVO`,
                  ROJO, '❌', () => setKpiActivo(kpiActivo === 'PLACAS DIFF' ? '' : 'diferente'))}
              </>
            )}
          </div>

          {/* ═══ GRÁFICOS ═══ */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px', marginBottom: '16px' }}>
            {esPedidos ? (
              <>
                <Card style={{ padding: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
                  <h4 style={{ margin: '0 0 12px', color: AZUL, fontSize: '13px', fontWeight: 800 }}>📊 Galonaje por estado</h4>
                  <ResponsiveContainer width="100%" height={280}>
                    <PieChart>
                      <Pie data={datosEstado} dataKey="galonaje" nameKey="estado" cx="50%" cy="50%" outerRadius={90}
                        labelLine={false} label={false}>
                        {datosEstado.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={ESTADO_COLOR[entry.estado] || GRIS}
                            onClick={() => toggleEstado(entry.estado)}
                            style={{ cursor: 'pointer' }} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v, name) => [fmtGLS(v) + ' gls', name]} />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </Card>
                <Card style={{ padding: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
                  <h4 style={{ margin: '0 0 12px', color: AZUL, fontSize: '13px', fontWeight: 800 }}>⛽ Galonaje por producto</h4>
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={datosProducto}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="producto" tick={{ fontSize: 10 }} angle={-20} textAnchor="end" height={60} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(v) => fmtGLS(v) + ' gls'} />
                      <Bar dataKey="galonaje" fill={CYAN} radius={[4, 4, 0, 0]}
                        onClick={(d) => d && d.producto && setFiltroProducto(d.producto)}
                        style={{ cursor: 'pointer' }} />
                    </BarChart>
                  </ResponsiveContainer>
                </Card>
                <Card style={{ padding: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
                  <h4 style={{ margin: '0 0 12px', color: AZUL, fontSize: '13px', fontWeight: 800 }}>🏭 Galonaje por planta</h4>
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={datosPlanta} layout="vertical" margin={{ left: 80 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis type="number" tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="planta" tick={{ fontSize: 10 }} width={80} />
                      <Tooltip formatter={(v) => fmtGLS(v) + ' gls'} />
                      <Bar dataKey="galonaje" fill={AZUL} radius={[0, 4, 4, 0]}
                        onClick={(d) => d && d.planta && setFiltroPlanta(d.planta)}
                        style={{ cursor: 'pointer' }} />
                    </BarChart>
                  </ResponsiveContainer>
                </Card>
              </>
            ) : (
              <>
                <Card style={{ padding: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
                  <h4 style={{ margin: '0 0 12px', color: AZUL, fontSize: '13px', fontWeight: 800 }}>🏭 Galonaje por Planta</h4>
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={datosPlanta} layout="vertical" margin={{ left: 80 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis type="number" tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="planta" tick={{ fontSize: 10 }} width={80} />
                      <Tooltip formatter={(v) => fmtGLS(v) + ' gls'} />
                      <Bar dataKey="galonaje" fill={AZUL} radius={[0, 4, 4, 0]}
                        onClick={(d) => d && d.planta && setFiltroPlanta(d.planta)}
                        style={{ cursor: 'pointer' }} />
                    </BarChart>
                  </ResponsiveContainer>
                </Card>
                <Card style={{ padding: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
                  <h4 style={{ margin: '0 0 12px', color: AZUL, fontSize: '13px', fontWeight: 800 }}>⛽ Distribución por Producto</h4>
                  <ResponsiveContainer width="100%" height={280}>
                    <PieChart>
                      <Pie data={datosProducto} dataKey="galonaje" nameKey="producto" cx="50%" cy="50%" outerRadius={90}
                        labelLine={false} label={false}>
                        {datosProducto.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORES_PASTEL[index % COLORES_PASTEL.length]}
                            onClick={() => entry.producto && setFiltroProducto(entry.producto)}
                            style={{ cursor: 'pointer' }} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v, name) => [fmtGLS(v) + ' gls', name]} />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </Card>
                <Card style={{ padding: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
                  <h4 style={{ margin: '0 0 12px', color: AZUL, fontSize: '13px', fontWeight: 800 }}>👤 Top 5 Asesores</h4>
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={datosAsesor}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="asesor" tick={{ fontSize: 10 }} angle={-20} textAnchor="end" height={60} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(v) => fmtGLS(v) + ' gls'} />
                      <Bar dataKey="galonaje" fill={VERDE} radius={[4, 4, 0, 0]}
                        onClick={(d) => d && d.asesor && setFiltroAsesor(d.asesor)}
                        style={{ cursor: 'pointer' }} />
                    </BarChart>
                  </ResponsiveContainer>
                </Card>
              </>
            )}
          </div>

          {/* ═══ TABLA DETALLE ═══ */}
          <Card style={{ padding: 0, overflow: 'hidden', marginBottom: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
            <div style={{ padding: '12px 20px', background: `linear-gradient(90deg, ${AZUL} 0%, ${AZUL_MEDIO} 100%)`, color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 800 }}>{tituloTabla}</h4>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '12px' }}>
                <span>{totalFilas} registros · Página {pagina} de {totalPaginas}</span>
                <select value={filasPorPagina} onChange={(e) => { setFilasPorPagina(Number(e.target.value)); setPagina(1) }}
                  style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.3)', background: 'rgba(255,255,255,0.15)', color: 'white', fontSize: '12px' }}>
                  <option value={25}>25 / página</option>
                  <option value={50}>50 / página</option>
                  <option value={100}>100 / página</option>
                </select>
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px', tableLayout: 'fixed' }}>
                <thead style={{ background: '#F8FAFC', borderBottom: '2px solid #E5E7EB', position: 'sticky', top: 0, zIndex: 10 }}>
                  <tr>
                    {columnas.map((col) => (
                      <th key={col.campo} onClick={() => handleOrden(col.campo)}
                        style={{ padding: '10px 6px', textAlign: col.align, fontSize: '10px', fontWeight: 800, color: AZUL, textTransform: 'uppercase', letterSpacing: '0.5px', cursor: 'pointer', width: col.width, userSelect: 'none', borderRight: '1px solid #E5E7EB' }}>
                        {col.label}{getIconoOrden(col.campo)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filasPaginadas.length === 0 ? (
                    <tr><td colSpan={columnas.length} style={{ padding: '40px', textAlign: 'center', color: GRIS }}>Sin registros para los filtros seleccionados</td></tr>
                  ) : (
                    filasPaginadas.map((f, i) => {
                      const matchBadge = getMatchBadge(f.match_placas)
                      const estadoBadge = getEstadoBadge(f.estado_scop)
                      const cell = {
                        padding: '8px 6px',
                        borderRight: '1px solid #F1F5F9',
                        whiteSpace: 'normal',
                        wordBreak: 'break-word',
                        overflowWrap: 'break-word',
                        verticalAlign: 'top',
                        lineHeight: 1.35
                      }
                      return (
                        <tr key={f.id || i} style={{
                          borderBottom: '1px solid #F1F5F9',
                          background: f.match_placas === 'diferente' ? '#FEF2F2' : i % 2 ? '#FAFBFC' : 'white',
                          transition: 'background 0.2s'
                        }}>
                          <td style={{ ...cell, fontWeight: 700 }}>{f.planta}</td>
                          <td style={cell}>{f.proveedor || '—'}</td>
                          <td style={cell}>{f.asesor || '—'}</td>
                          <td style={cell}>{f.producto}</td>
                          <td style={{ ...cell, textAlign: 'right', fontWeight: 700, color: AZUL }}>{fmtGLS(f.galonaje)}</td>
                          <td style={cell}>{f.cliente || '—'}</td>
                          <td style={cell}>{f.conductor || '—'}</td>
                          <td style={{ ...cell, textAlign: 'center', fontFamily: 'monospace', fontWeight: 700 }}>{f.placa_ventas || '—'}</td>
                          <td style={{ ...cell, textAlign: 'center', fontFamily: 'monospace', fontWeight: 700, color: f.placa_pvo ? AMARILLO : GRIS }}>{f.placa_pvo || '—'}</td>
                          <td style={{ ...cell, textAlign: 'center' }}>
                            <span style={{ background: matchBadge.bg, color: matchBadge.color, padding: '3px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: 700, whiteSpace: 'nowrap' }}>{matchBadge.label}</span>
                          </td>
                          <td style={{ ...cell, textAlign: 'center', fontFamily: 'monospace', fontSize: '10px' }}>{f.nro_scop || '—'}</td>
                          <td style={{ ...cell, textAlign: 'center' }}>
                            <span style={{ background: estadoBadge.bg, color: estadoBadge.color, padding: '3px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: 700, whiteSpace: 'nowrap' }}>{estadoBadge.label}</span>
                          </td>
                          <td style={{ ...cell, textAlign: 'center', fontSize: '10px' }}>{fmtFecha(f.fecha_registro)}</td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
                {/* Fila de totales */}
                {filasPaginadas.length > 0 && (
                  <tfoot>
                    <tr style={{ background: AZUL, color: 'white', fontWeight: 800 }}>
                      <td colSpan={4} style={{ padding: '10px 6px', textAlign: 'right' }}>TOTAL</td>
                      <td style={{ padding: '10px 6px', textAlign: 'right' }}>{fmtGLS(filasPaginadas.reduce((a, f) => a + Number(f.galonaje || 0), 0))}</td>
                      <td colSpan={8} style={{ padding: '10px 6px', fontSize: '10px' }}>
                        {filasPaginadas.length} filas · {new Set(filasPaginadas.map(f => f.cliente).filter(Boolean)).size} clientes · {new Set(filasPaginadas.map(f => f.placa_ventas).filter(Boolean)).size} cisternas
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            {/* Paginación */}
            <div style={{ padding: '12px 20px', background: '#F8FAFC', borderTop: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px' }}>
              <div style={{ color: GRIS }}>Mostrando {(pagina - 1) * filasPorPagina + 1} - {Math.min(pagina * filasPorPagina, totalFilas)} de {totalFilas} registros</div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <Boton variante="outline" onClick={() => setPagina(Math.max(1, pagina - 1))} disabled={pagina <= 1}>◀ Anterior</Boton>
                <Boton variante="outline" onClick={() => setPagina(Math.min(totalPaginas, pagina + 1))} disabled={pagina >= totalPaginas}>Siguiente ▶</Boton>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <style>{`@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }`}</style>
    </div>
  )
}
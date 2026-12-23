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

// ══════════════════════════════════════════════════════════════════
// PALETA CORPORATIVA
// ══════════════════════════════════════════════════════════════════
const AZUL = '#0033A0'
const AZUL_MEDIO = '#0057D8'
const CYAN = '#00AEEF'
const VERDE = '#166534'
const ROJO = '#DC2626'
const AMARILLO = '#EAB308'
const AMBAR = '#F97316'
const MORADO = '#7C3AED'
const GRIS = '#6b7280'
const GRIS_CLARO = '#F1F5F9'
const GRIS_BORDE = '#E5E7EB'

// ══════════════════════════════════════════════════════════════════
// COLORES DE ESTADO SCOP (regla de negocio)
// ══════════════════════════════════════════════════════════════════
const ESTADO_COLOR = {
  'SOLICITADA': AMARILLO,
  'VENDIDA': AMBAR,
  'POR DESPACHAR': VERDE,
  'DESPACHADA': VERDE,
  'CERRADA': VERDE,
  'RECHAZADA': ROJO,
  'ANULADA': ROJO,
}

const ESTADO_BG = {
  'SOLICITADA': '#FEF3C7',
  'VENDIDA': '#FFEDD5',
  'POR DESPACHAR': '#DCFCE7',
  'DESPACHADA': '#DCFCE7',
  'CERRADA': '#DCFCE7',
  'RECHAZADA': '#FEE2E2',
  'ANULADA': '#FEE2E2',
}

// ══════════════════════════════════════════════════════════════════
// HELPERS
// ══════════════════════════════════════════════════════════════════
const fmtFecha = (d) => {
  if (!d) return '—'
  const f = new Date(d)
  const dd = String(f.getDate()).padStart(2, '0')
  const mm = String(f.getMonth() + 1).padStart(2, '0')
  const yy = String(f.getFullYear()).slice(2)
  return `${dd}/${mm}/${yy}`
}

const fmtMoneda = (n) =>
  new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN', maximumFractionDigits: 0 }).format(Number(n || 0))

const hoyISO = () => new Date().toISOString().slice(0, 10)

const diasEntre = (d1, d2) => Math.ceil((new Date(d2) - new Date(d1)) / 86400000)

const sumarDias = (iso, n) => {
  const d = new Date(iso)
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}

// ✅ FIX 1: normalizar respuesta RPC (RETURNS TABLE devuelve array)
const normalizarKpis = (k) => {
  if (Array.isArray(k)) return k[0] || null
  return k
}

const VENTANA_DIAS = 90 // rango máximo del slider

// ══════════════════════════════════════════════════════════════════
// COMPONENTE PRINCIPAL
// ══════════════════════════════════════════════════════════════════
export default function DashboardVentas({ rol, permisos, onVolver, modo = 'ventas' }) {
  // ── Estado de datos ──
  const [filas, setFilas] = useState([])
  const [kpis, setKpis] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [ultimaActualizacion, setUltimaActualizacion] = useState(null)

  // ── Slider de fecha (dinámico) ──
  const fechaMin = useMemo(() => sumarDias(hoyISO(), -VENTANA_DIAS), [])
  const fechaMax = useMemo(() => hoyISO(), [])
  const [fechaDesde, setFechaDesde] = useState(hoyISO())
  const [fechaHasta, setFechaHasta] = useState(hoyISO())
  const [modoPersonalizado, setModoPersonalizado] = useState(false)

  const idxDesde = Math.max(0, Math.min(VENTANA_DIAS, diasEntre(fechaMin, fechaDesde)))
  const idxHasta = Math.max(0, Math.min(VENTANA_DIAS, diasEntre(fechaMin, fechaHasta)))

  const onDragDesde = (i) => {
    const s = sumarDias(fechaMin, i)
    setFechaDesde(s > fechaHasta ? fechaHasta : s)
    setPagina(1)
  }
  const onDragHasta = (i) => {
    const s = sumarDias(fechaMin, i)
    setFechaHasta(s < fechaDesde ? fechaDesde : s)
    setPagina(1)
  }

  // ── Filtros ──
  const [filtroPlanta, setFiltroPlanta] = useState('')
  const [filtroProveedor, setFiltroProveedor] = useState('')
  const [filtroAsesor, setFiltroAsesor] = useState('')
  const [filtroProducto, setFiltroProducto] = useState('')
  const [filtroCliente, setFiltroCliente] = useState('')
  const [filtroEstado, setFiltroEstado] = useState('')
  const [busqueda, setBusqueda] = useState('')

  // ── Paginación y ordenamiento ──
  const [pagina, setPagina] = useState(1)
  const [filasPorPagina, setFilasPorPagina] = useState(25)
  const [ordenCampo, setOrdenCampo] = useState('galonaje')
  const [ordenDir, setOrdenDir] = useState('desc')

  // ── Tarjeta KPI activa (filtro) ──
  const [kpiActivo, setKpiActivo] = useState('')

  // ── Config según modo ──
  const esPedidos = modo === 'pedidos'
  const vistaSQL = esPedidos ? 'vw_control_registro_pedidos' : 'vw_dashboard_ventas_detalle'
  const funcionKPIs = esPedidos ? 'fn_kpis_registro_pedidos' : 'fn_kpis_ventas_detalle'
  const titulo = esPedidos ? 'CONTROL DE REGISTRO DE PEDIDOS' : 'DASHBOARD DE VENTAS'
  const icono = esPedidos ? '📋' : '📊'

  // ── Presets de fecha ──
  const aplicarPreset = (preset) => {
    setModoPersonalizado(false)
    const hoy = hoyISO()
    switch (preset) {
      case 'hoy':
        setFechaDesde(hoy)
        setFechaHasta(hoy)
        break
      case 'ayer': {
        const a = sumarDias(hoy, -1)
        setFechaDesde(a)
        setFechaHasta(a)
        break
      }
      case '7d':
        setFechaDesde(sumarDias(hoy, -7))
        setFechaHasta(hoy)
        break
      case '30d':
        setFechaDesde(sumarDias(hoy, -30))
        setFechaHasta(hoy)
        break
      case 'mes': {
        const d = new Date()
        const p = new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10)
        setFechaDesde(p)
        setFechaHasta(hoy)
        break
      }
      case 'custom':
        setModoPersonalizado(true)
        break
      default:
        break
    }
    setPagina(1)
  }

  // ── Carga de datos ──
  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      // ✅ FIX 2: capturar error del RPC + normalizar array
      const { data: k, error: errK } = await supabase.rpc(funcionKPIs, {
        p_desde: fechaDesde,
        p_hasta: fechaHasta
      })
      if (errK) {
        console.error('❌ Error RPC KPIs:', errK)
        toast.error('Error KPIs: ' + errK.message)
      }
      const kpisObj = normalizarKpis(k)
      console.log('📊 KPIs normalizados:', kpisObj)
      setKpis(kpisObj)

      // ✅ FIX 3: filtrar por fecha_od (consistente con KPIs)
      let q = supabase
        .from(vistaSQL)
        .select('*')
        .gte('fecha_od', `${fechaDesde}T00:00:00`)
        .lte('fecha_od', `${fechaHasta}T23:59:59`)

      if (filtroPlanta) q = q.eq('planta', filtroPlanta)
      if (filtroAsesor) q = q.eq('asesor', filtroAsesor)
      if (filtroProducto) q = q.eq('producto', filtroProducto)
      if (filtroCliente) q = q.ilike('cliente', `%${filtroCliente}%`)
      if (filtroProveedor) q = q.eq('proveedor', filtroProveedor)
      if (filtroEstado) q = q.eq('estado_scop', filtroEstado)
      if (busqueda) {
        // ✅ FIX 4: placa_cisterna (no placa_ventas)
        q = q.or(`placa_cisterna.ilike.%${busqueda}%,placa_pvo.ilike.%${busqueda}%,nro_scop.ilike.%${busqueda}%,cliente.ilike.%${busqueda}%`)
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
  }, [fechaDesde, fechaHasta, filtroPlanta, filtroAsesor, filtroProducto, filtroCliente, filtroEstado, filtroProveedor, busqueda, vistaSQL, funcionKPIs])

  useEffect(() => { cargar() }, [cargar])

  // ── Datos para gráficos ──
  const porPlanta = useMemo(() => {
    const agg = {}
    filas.forEach((f) => {
      agg[f.planta] = agg[f.planta] || { planta: f.planta, galonaje: 0 }
      agg[f.planta].galonaje += Number(f.galonaje || 0)
    })
    return Object.values(agg).sort((a, b) => b.galonaje - a.galonaje).slice(0, 10)
  }, [filas])

  const porProducto = useMemo(() => {
    const agg = {}
    filas.forEach((f) => {
      agg[f.producto] = agg[f.producto] || { producto: f.producto, galonaje: 0 }
      agg[f.producto].galonaje += Number(f.galonaje || 0)
    })
    const total = Object.values(agg).reduce((a, b) => a + b.galonaje, 0)
    return Object.values(agg)
      .map((d) => ({ ...d, porcentaje: total > 0 ? Math.round((d.galonaje / total) * 100) : 0 }))
      .sort((a, b) => b.galonaje - a.galonaje)
      .slice(0, 6)
  }, [filas])

  const porEstado = useMemo(() => {
    const agg = {}
    filas.forEach((f) => {
      const key = f.estado_scop || 'SIN ESTADO'
      agg[key] = agg[key] || { estado: key, galonaje: 0, cantidad: 0 }
      agg[key].galonaje += Number(f.galonaje || 0)
      agg[key].cantidad += 1
    })
    return Object.values(agg).sort((a, b) => b.galonaje - a.galonaje)
  }, [filas])

  // ── Ordenamiento y paginación ──
  const filasOrdenadas = useMemo(() => {
    let r = [...filas]
    if (kpiActivo === 'galonaje') r.sort((a, b) => Number(b.galonaje || 0) - Number(a.galonaje || 0))
    else if (kpiActivo === 'monto') r.sort((a, b) => Number(b.monto || 0) - Number(a.monto || 0))
    else if (kpiActivo === 'pedidos') r.sort((a, b) => String(a.asesor || '').localeCompare(String(b.asesor || '')))
    else if (kpiActivo === 'clientes') r.sort((a, b) => String(a.cliente || '').localeCompare(String(b.cliente || '')))
    else {
      r.sort((a, b) => {
        const valA = a[ordenCampo]
        const valB = b[ordenCampo]
        if (valA === valB) return 0
        if (valA === null || valA === undefined) return 1
        if (valB === null || valB === undefined) return -1
        const cmp = typeof valA === 'number' ? valA - valB : String(valA).localeCompare(String(valB))
        return ordenDir === 'asc' ? cmp : -cmp
      })
    }
    return r
  }, [filas, ordenCampo, ordenDir, kpiActivo])

  const totalFilas = filasOrdenadas.length
  const totalPaginas = Math.ceil(totalFilas / filasPorPagina)
  const filasPaginadas = filasOrdenadas.slice((pagina - 1) * filasPorPagina, pagina * filasPorPagina)

  const handleOrden = (campo) => {
    setKpiActivo('')
    if (ordenCampo === campo) setOrdenDir(ordenDir === 'asc' ? 'desc' : 'asc')
    else { setOrdenCampo(campo); setOrdenDir('desc') }
  }

  const getIconoOrden = (campo) => {
    if (ordenCampo !== campo) return ' ⇅'
    return ordenDir === 'asc' ? ' ↑' : ' ↓'
  }

  // ── Badges ──
  const getMatchBadge = (match) => {
    switch (match) {
      case 'match': return { label: '✅ MATCH', color: VERDE, bg: '#DCFCE7' }
      case 'diferente': return { label: '❌ DIFF', color: ROJO, bg: '#FEE2E2' }
      case 'sin_pvo': return { label: '❓ SIN PVO', color: GRIS, bg: '#F3F4F6' }
      case 'sin_venta': return { label: '⚠️ SIN VENTA', color: AMBAR, bg: '#FEF3C7' }
      default: return { label: '—', color: GRIS, bg: '#F3F4F6' }
    }
  }

  const getEstadoBadge = (estado) => {
    if (!estado) return { label: '—', color: GRIS, bg: '#F3F4F6' }
    return { label: estado, color: ESTADO_COLOR[estado] || GRIS, bg: ESTADO_BG[estado] || '#F3F4F6' }
  }

  // ════════════════════════════════════════════════════════════════
  // RENDER
  // ════════════════════════════════════════════════════════════════
  if (cargando) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: GRIS, minHeight: '100vh', background: GRIS_CLARO }}>
        <div style={{ fontSize: '48px', marginBottom: '16px' }}>{icono}</div>
        <div style={{ fontSize: '16px', fontWeight: 600 }}>Cargando {titulo}…</div>
      </div>
    )
  }

  return (
    <div style={{ minHeight: '100vh', backgroundColor: GRIS_CLARO }}>
      {/* ═══ HEADER ═══ */}
      <header style={{
        background: `linear-gradient(118deg, #001B5E 0%, ${AZUL} 45%, ${AZUL_MEDIO} 78%, ${CYAN} 100%)`,
        padding: '16px 40px',
        boxShadow: '0 4px 12px rgba(0,27,94,0.3)',
        borderBottom: `3px solid ${CYAN}`,
        display: 'flex', justifyContent: 'space-between', alignItems: 'center'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <button onClick={onVolver} style={{
            background: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.3)',
            color: 'white', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: 600
          }}>← Volver al Menú</button>
          <div style={{
            width: '48px', height: '48px', display: 'grid', placeItems: 'center', fontSize: '24px',
            borderRadius: '12px', background: 'rgba(255,255,255,0.2)', border: '1px solid rgba(255,255,255,0.3)'
          }}>{icono}</div>
          <div>
            <h1 style={{ margin: 0, color: 'white', fontSize: '22px', fontWeight: 900, letterSpacing: '0.5px' }}>{titulo}</h1>
            <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: '11px', marginTop: '2px' }}>
              {ultimaActualizacion && `🕐 Actualizado: ${ultimaActualizacion.toLocaleString('es-PE')}`}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#10B981', boxShadow: '0 0 8px rgba(16,185,129,0.6)', animation: 'pulse 2s infinite' }} />
          <span style={{ color: 'white', fontSize: '12px', fontWeight: 600 }}>En vivo</span>
        </div>
      </header>

      {/* ═══ ZONA SUPERIOR: Panel Lateral + Área Principal ═══ */}
      <div style={{ display: 'flex', gap: '16px', padding: '20px 40px', maxWidth: '1920px', margin: '0 auto' }}>

        {/* ── PANEL LATERAL (22%) ── */}
        <aside style={{ width: '22%', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '12px' }}>

          {/* 🏭 Planta */}
          <Card style={{ padding: '12px', border: `2px solid ${AZUL}`, boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
            <div style={{ background: AZUL, color: 'white', padding: '8px 10px', margin: '-12px -12px 10px -12px', fontSize: '13px', fontWeight: 800, textAlign: 'center' }}>
              🏭 Planta
            </div>
            <select value={filtroPlanta} onChange={(e) => { setFiltroPlanta(e.target.value); setPagina(1) }}
              style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '13px', background: 'white', color: '#111827' }}>
              <option value="" style={{ color: '#111827', background: 'white' }}>Todas</option>
              {[...new Set(filas.map(f => f.planta).filter(Boolean))].sort().map(p => (
                <option key={p} value={p} style={{ color: '#111827', background: 'white' }}>{p}</option>
              ))}
            </select>
          </Card>

          {/* 🤝 Proveedor */}
          <Card style={{ padding: '12px', border: `2px solid ${AZUL}`, boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
            <div style={{ background: AZUL, color: 'white', padding: '8px 10px', margin: '-12px -12px 10px -12px', fontSize: '13px', fontWeight: 800, textAlign: 'center' }}>
              🤝 Proveedor
            </div>
            <select value={filtroProveedor} onChange={(e) => { setFiltroProveedor(e.target.value); setPagina(1) }}
              style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '13px', background: 'white', color: '#111827' }}>
              <option value="" style={{ color: '#111827', background: 'white' }}>Todos</option>
              {[...new Set(filas.map(f => f.proveedor).filter(Boolean))].sort().map(p => (
                <option key={p} value={p} style={{ color: '#111827', background: 'white' }}>{p}</option>
              ))}
            </select>
          </Card>

          {/* 🧑‍💼 Asesor */}
          <Card style={{ padding: '12px', border: `2px solid ${AZUL}`, boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
            <div style={{ background: AZUL, color: 'white', padding: '8px 10px', margin: '-12px -12px 10px -12px', fontSize: '13px', fontWeight: 800, textAlign: 'center' }}>
              🧑‍💼 Asesor
            </div>
            <div style={{ maxHeight: '180px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <button onClick={() => { setFiltroAsesor(''); setPagina(1) }}
                style={{
                  padding: '8px 10px', borderRadius: '4px', border: '1px solid #D1D5DB',
                  background: !filtroAsesor ? AZUL : 'white',
                  color: !filtroAsesor ? 'white' : '#374151',
                  fontSize: '12px', cursor: 'pointer', textAlign: 'left', fontWeight: 700
                }}>TODOS</button>
              {[...new Set(filas.map(f => f.asesor).filter(Boolean))].sort().map(a => (
                <button key={a} onClick={() => { setFiltroAsesor(a); setPagina(1) }}
                  style={{
                    padding: '8px 10px', borderRadius: '4px', border: '1px solid #D1D5DB',
                    background: filtroAsesor === a ? AZUL : 'white',
                    color: filtroAsesor === a ? 'white' : '#374151',
                    fontSize: '11px', cursor: 'pointer', textAlign: 'left', fontWeight: 600
                  }}>{a}</button>
              ))}
            </div>
          </Card>

          {/* 🎯 Estado de SCOP */}
          <Card style={{ padding: '12px', border: `2px solid ${AZUL}`, boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
            <div style={{ background: AZUL, color: 'white', padding: '8px 10px', margin: '-12px -12px 10px -12px', fontSize: '13px', fontWeight: 800, textAlign: 'center' }}>
              🎯 Estado de SCOP
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {['SOLICITADA', 'VENDIDA', 'POR DESPACHAR', 'DESPACHADA', 'CERRADA', 'RECHAZADA', 'ANULADA'].map(estado => {
                const color = ESTADO_COLOR[estado] || GRIS
                const bg = ESTADO_BG[estado] || '#F3F4F6'
                const activo = filtroEstado === estado
                const conteo = porEstado.find(e => e.estado === estado)?.cantidad || 0
                return (
                  <button key={estado} onClick={() => { setFiltroEstado(activo ? '' : estado); setPagina(1) }}
                    style={{
                      padding: '6px 10px', borderRadius: '6px',
                      border: `2px solid ${color}`,
                      background: activo ? color : bg,
                      color: activo ? 'white' : color,
                      fontSize: '11px', fontWeight: 800, cursor: 'pointer',
                      textAlign: 'left', transition: 'all 0.2s',
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                    }}>
                    <span>{estado}</span>
                    <span style={{ background: 'rgba(255,255,255,0.3)', padding: '2px 6px', borderRadius: '10px', fontSize: '10px' }}>{conteo}</span>
                  </button>
                )
              })}
            </div>
          </Card>
        </aside>

        {/* ── ÁREA PRINCIPAL (78%) ── */}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '16px' }}>

          {/* ═══ ✅ FIX 5: SLIDER DINÁMICO REAL ═══ */}
          <Card style={{ padding: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: AZUL, marginBottom: '14px', textTransform: 'uppercase', letterSpacing: '0.5px', textAlign: 'center' }}>
              📅 Rango de fechas
            </div>

            {!modoPersonalizado ? (
              <>
                {/* Dual-range slider */}
                <div style={{ position: 'relative', height: '36px', marginBottom: '8px' }}>
                  {/* track base */}
                  <div style={{ position: 'absolute', top: '14px', left: 0, right: 0, height: '8px', background: '#E5E7EB', borderRadius: '4px' }} />
                  {/* track progreso */}
                  <div style={{
                    position: 'absolute', top: '14px', height: '8px', borderRadius: '4px',
                    background: `linear-gradient(90deg, ${AZUL}, ${CYAN})`,
                    left: `${(idxDesde / VENTANA_DIAS) * 100}%`,
                    right: `${100 - (idxHasta / VENTANA_DIAS) * 100}%`
                  }} />
                  {/* range desde */}
                  <input type="range" className="dual-range" min="0" max={VENTANA_DIAS} value={idxDesde}
                    onChange={(e) => onDragDesde(Number(e.target.value))}
                    style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '36px' }} />
                  {/* range hasta */}
                  <input type="range" className="dual-range" min="0" max={VENTANA_DIAS} value={idxHasta}
                    onChange={(e) => onDragHasta(Number(e.target.value))}
                    style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '36px' }} />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: AZUL, fontWeight: 800, marginBottom: '14px' }}>
                  <span>{fmtFecha(fechaDesde)}</span>
                  <span>{fmtFecha(fechaHasta)}</span>
                </div>

                {/* Presets */}
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '8px', justifyContent: 'center' }}>
                  {[
                    { id: 'hoy', label: 'Hoy' },
                    { id: 'ayer', label: 'Ayer' },
                    { id: '7d', label: '7 días' },
                    { id: '30d', label: '30 días' },
                    { id: 'mes', label: 'Este mes' },
                    { id: 'custom', label: 'Personalizado' },
                  ].map(p => (
                    <button key={p.id} onClick={() => aplicarPreset(p.id)}
                      style={{
                        padding: '6px 12px', borderRadius: '14px',
                        border: '1px solid #D1D5DB',
                        background: 'white',
                        color: '#374151',
                        fontSize: '11px', fontWeight: 700, cursor: 'pointer',
                        transition: 'all 0.2s'
                      }}>
                      {p.label}
                    </button>
                  ))}
                </div>

                <div style={{ fontSize: '11px', color: GRIS, textAlign: 'center' }}>
                  Mostrando: {fmtFecha(fechaDesde)} → {fmtFecha(fechaHasta)} ({diasEntre(fechaDesde, fechaHasta) + 1} {diasEntre(fechaDesde, fechaHasta) === 0 ? 'día' : 'días'})
                </div>
              </>
            ) : (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                  <div>
                    <label style={{ fontSize: '11px', fontWeight: 700, color: GRIS, display: 'block', marginBottom: '4px' }}>Desde</label>
                    <input type="date" value={fechaDesde} min={fechaMin} max={fechaHasta}
                      onChange={(e) => { setFechaDesde(e.target.value); setPagina(1) }}
                      style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '13px' }} />
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', fontWeight: 700, color: GRIS, display: 'block', marginBottom: '4px' }}>Hasta</label>
                    <input type="date" value={fechaHasta} min={fechaDesde} max={fechaMax}
                      onChange={(e) => { setFechaHasta(e.target.value); setPagina(1) }}
                      style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '13px' }} />
                  </div>
                </div>
                <button onClick={() => setModoPersonalizado(false)}
                  style={{ padding: '6px 12px', borderRadius: '14px', border: '1px solid #D1D5DB', background: 'white', color: '#374151', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}>
                  ← Volver a presets
                </button>
              </>
            )}
          </Card>

          {/* Filtros de búsqueda + botones */}
          <Card style={{ padding: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr auto', gap: '12px', alignItems: 'end' }}>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>🔍 Buscar cliente</label>
                <input type="text" value={filtroCliente} onChange={(e) => { setFiltroCliente(e.target.value); setPagina(1) }}
                  placeholder="Buscar cliente..."
                  style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }} />
              </div>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>⛽ Producto</label>
                <select value={filtroProducto} onChange={(e) => { setFiltroProducto(e.target.value); setPagina(1) }}
                  style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px', background: 'white', color: '#111827' }}>
                  <option value="" style={{ color: '#111827', background: 'white' }}>Todos</option>
                  {[...new Set(filas.map(f => f.producto).filter(Boolean))].sort().map(p => <option key={p} value={p} style={{ color: '#111827', background: 'white' }}>{p}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>🔎 SCOP/Placa</label>
                <input type="text" value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setPagina(1) }}
                  placeholder="SCOP / Placa / Cor..."
                  style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }} />
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <Boton variante="outline" onClick={cargar}>🔄</Boton>
                <Boton variante="primary" onClick={() => {
                  const csv = ['Planta,Proveedor,Asesor,Producto,Galonaje,Cliente,Placa Cisterna,Placa PVO,Match,SCOP,Estado SCOP,Fecha OD',
                    ...filasOrdenadas.map(f => `${f.planta},${f.proveedor || ''},${f.asesor || ''},${f.producto},${f.galonaje},${f.cliente || ''},${f.placa_cisterna || ''},${f.placa_pvo || ''},${f.match_placas || ''},${f.nro_scop || ''},${f.estado_scop || ''},${fmtFecha(f.fecha_od || f.fecha_registro)}`)
                  ].join('\n')
                  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv' })
                  const a = document.createElement('a')
                  a.href = URL.createObjectURL(blob)
                  a.download = `registro_pedidos_${fechaDesde}_${fechaHasta}.csv`
                  a.click()
                  toast.success('CSV exportado')
                }}>📥 CSV</Boton>
              </div>
            </div>
          </Card>

          {/* Tarjetas KPI interactivas */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px' }}>
            {[
              { id: 'galonaje', titulo: 'GALONAJE', valor: fmtGLS(kpis?.galonaje_total || 0), sub: 'gls pedidos', color: AZUL, icono: '🛢️' },
              { id: 'monto', titulo: 'MONTO', valor: fmtMoneda(kpis?.monto_total || 0), sub: 'facturado', color: VERDE, icono: '💰' },
              { id: 'pedidos', titulo: 'N° PEDIDOS', valor: kpis?.n_pedidos || 0, sub: `${kpis?.n_asesores || 0} asesores`, color: CYAN, icono: '📋' },
              { id: 'clientes', titulo: 'N° CLIENTES', valor: kpis?.n_clientes || 0, sub: `ticket ${fmtMoneda(kpis?.ticket_promedio || 0)}`, color: MORADO, icono: '🏢' },
            ].map(kpi => {
              const activo = kpiActivo === kpi.id
              return (
                <Card
                  key={kpi.id}
                  onClick={() => setKpiActivo(activo ? '' : kpi.id)}
                  style={{
                    padding: '16px',
                    textAlign: 'center',
                    background: `linear-gradient(135deg, ${kpi.color} 0%, ${kpi.color}dd 100%)`,
                    color: 'white',
                    boxShadow: activo ? `0 0 0 3px ${kpi.color}, 0 8px 20px rgba(0,0,0,0.25)` : '0 4px 12px rgba(0,0,0,0.15)',
                    border: 'none',
                    borderBottom: activo ? '3px solid rgba(255,255,255,0.9)' : '3px solid transparent',
                    cursor: 'pointer',
                    transition: 'all 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)',
                    transform: activo ? 'scale(1.03)' : 'scale(1)',
                    position: 'relative',
                  }}
                  onMouseEnter={(e) => {
                    if (!activo) {
                      e.currentTarget.style.transform = 'translateY(-8px) scale(1.02)'
                      e.currentTarget.style.boxShadow = '0 12px 24px rgba(0,0,0,0.25)'
                      e.currentTarget.style.borderBottom = '3px solid rgba(255,255,255,0.9)'
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!activo) {
                      e.currentTarget.style.transform = 'scale(1)'
                      e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.15)'
                      e.currentTarget.style.borderBottom = '3px solid transparent'
                    }
                  }}
                >
                  {activo && (
                    <div style={{ position: 'absolute', top: '6px', right: '8px', background: 'rgba(255,255,255,0.95)', color: kpi.color, borderRadius: '50%', width: '20px', height: '20px', display: 'grid', placeItems: 'center', fontSize: '12px', fontWeight: 900 }}>✓</div>
                  )}
                  <div style={{ fontSize: '28px', marginBottom: '6px', filter: activo ? 'drop-shadow(0 4px 8px rgba(0,0,0,0.3))' : 'none', transition: 'filter 0.35s' }}>{kpi.icono}</div>
                  <div style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.5px', opacity: 0.95, marginBottom: '6px', textTransform: 'uppercase' }}>{kpi.titulo}</div>
                  <div style={{ fontSize: '22px', fontWeight: 900, margin: '4px 0' }}>{kpi.valor}</div>
                  <div style={{ fontSize: '10px', opacity: 0.9 }}>{kpi.sub}</div>
                </Card>
              )
            })}
          </div>

          {/* Gráficos */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }}>
            <Card style={{ padding: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
              <h4 style={{ margin: '0 0 12px', color: AZUL, fontSize: '13px', fontWeight: 800, textAlign: 'center' }}>📊 Galonaje por estado</h4>
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie data={porEstado} dataKey="galonaje" nameKey="estado" cx="50%" cy="50%" outerRadius={90}
                    label={({ estado, galonaje }) => `${estado}: ${fmtGLS(galonaje)}`} labelLine={true}>
                    {porEstado.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={ESTADO_COLOR[entry.estado] || GRIS} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => fmtGLS(v) + ' gls'} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            </Card>
            <Card style={{ padding: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
              <h4 style={{ margin: '0 0 12px', color: AZUL, fontSize: '13px', fontWeight: 800, textAlign: 'center' }}>⛽ Galonaje por producto</h4>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={porProducto}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="producto" tick={{ fontSize: 10 }} angle={-20} textAnchor="end" height={60} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v) => fmtGLS(v) + ' gls'} />
                  <Bar dataKey="galonaje" fill={CYAN} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </Card>
            <Card style={{ padding: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
              <h4 style={{ margin: '0 0 12px', color: AZUL, fontSize: '13px', fontWeight: 800, textAlign: 'center' }}>🏭 Galonaje por planta</h4>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={porPlanta} layout="vertical" margin={{ left: 80 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="planta" tick={{ fontSize: 10 }} width={80} />
                  <Tooltip formatter={(v) => fmtGLS(v) + ' gls'} />
                  <Bar dataKey="galonaje" fill={AZUL} radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </div>
        </div>
      </div>

      {/* ═══ TABLA FULL-WIDTH (debajo de todo) ═══ */}
      <div style={{ padding: '0 40px 40px 40px', maxWidth: '1920px', margin: '0 auto' }}>
        <Card style={{ padding: 0, overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
          {/* Título centrado */}
          <div style={{ padding: '14px 20px', background: `linear-gradient(90deg, ${AZUL} 0%, ${AZUL_MEDIO} 100%)`, color: 'white', textAlign: 'center' }}>
            <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 800 }}>📋 Detalle - Registro de Pedidos</h4>
            <div style={{ fontSize: '11px', opacity: 0.9, marginTop: '4px' }}>
              {totalFilas} registros · Página {pagina} de {totalPaginas || 1}
            </div>
          </div>

          {/* Controles de paginación */}
          <div style={{ padding: '10px 20px', background: '#F8FAFC', borderBottom: '1px solid #E5E7EB', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '12px', fontSize: '12px' }}>
            <select value={filasPorPagina} onChange={(e) => { setFilasPorPagina(Number(e.target.value)); setPagina(1) }}
              style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #D1D5DB', fontSize: '12px', color: '#111827' }}>
              <option value={25}>25 / página</option>
              <option value={50}>50 / página</option>
              <option value={100}>100 / página</option>
            </select>
          </div>

          {/* Tabla */}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px', minWidth: '1500px' }}>
              <thead style={{ background: '#F8FAFC', borderBottom: '2px solid #E5E7EB', position: 'sticky', top: 0, zIndex: 10 }}>
                <tr>
                  {[
                    { campo: 'planta', label: 'Planta', align: 'left', width: '8%' },
                    { campo: 'proveedor', label: 'Proveedor', align: 'left', width: '11%' },
                    { campo: 'asesor', label: 'Asesor', align: 'left', width: '10%' },
                    { campo: 'producto', label: 'Producto', align: 'left', width: '11%' },
                    { campo: 'galonaje', label: 'Galonaje', align: 'right', width: '8%' },
                    { campo: 'cliente', label: 'Cliente', align: 'left', width: '14%' },
                    { campo: 'placa_cisterna', label: 'Placa Cisterna', align: 'center', width: '8%' },
                    { campo: 'placa_pvo', label: 'Placa PVO', align: 'center', width: '8%' },
                    { campo: 'match_placas', label: 'Match', align: 'center', width: '7%' },
                    { campo: 'nro_scop', label: 'SCOP', align: 'center', width: '8%' },
                    { campo: 'estado_scop', label: 'Estado SCOP', align: 'center', width: '9%' },
                    { campo: 'fecha_od', label: 'Fecha OD', align: 'center', width: '8%' }
                  ].map((col) => (
                    <th key={col.campo} onClick={() => handleOrden(col.campo)}
                      style={{ padding: '10px 6px', textAlign: col.align, fontSize: '10px', fontWeight: 800, color: AZUL, textTransform: 'uppercase', letterSpacing: '0.5px', cursor: 'pointer', width: col.width, userSelect: 'none', borderRight: '1px solid #E5E7EB' }}>
                      {col.label}{getIconoOrden(col.campo)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filasPaginadas.length === 0 ? (
                  <tr><td colSpan={12} style={{ padding: '40px', textAlign: 'center', color: GRIS }}>Sin registros para los filtros seleccionados</td></tr>
                ) : (
                  filasPaginadas.map((f, i) => {
                    const matchBadge = getMatchBadge(f.match_placas)
                    const estadoBadge = getEstadoBadge(f.estado_scop)
                    const scopValido = f.nro_scop && String(f.nro_scop).length === 11
                    // ✅ FIX 6: fallback para FECHA OD
                    const fechaOD = f.fecha_od || f.fecha_orden_entrega || f.fecha_registro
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
                        <td style={{ ...cell, textAlign: 'center', fontFamily: 'monospace', fontWeight: 700 }}>{f.placa_cisterna || '—'}</td>
                        <td style={{ ...cell, textAlign: 'center', fontFamily: 'monospace', fontWeight: 700, color: f.placa_pvo ? AMBAR : GRIS }}>{f.placa_pvo || '—'}</td>
                        <td style={{ ...cell, textAlign: 'center' }}>
                          <span style={{ background: matchBadge.bg, color: matchBadge.color, padding: '3px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: 700, whiteSpace: 'nowrap' }}>{matchBadge.label}</span>
                        </td>
                        <td style={{ ...cell, textAlign: 'center', fontFamily: 'monospace', fontSize: '10px', color: scopValido ? '#111827' : GRIS }}>
                          {scopValido ? f.nro_scop : '—'}
                        </td>
                        <td style={{ ...cell, textAlign: 'center' }}>
                          <span style={{ background: estadoBadge.bg, color: estadoBadge.color, padding: '3px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: 700, whiteSpace: 'nowrap' }}>{estadoBadge.label}</span>
                        </td>
                        <td style={{ ...cell, textAlign: 'center', fontSize: '10px' }}>{fmtFecha(fechaOD)}</td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Paginación inferior */}
          <div style={{ padding: '12px 20px', background: '#F8FAFC', borderTop: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px' }}>
            <div style={{ color: GRIS }}>Mostrando {(pagina - 1) * filasPorPagina + 1} - {Math.min(pagina * filasPorPagina, totalFilas)} de {totalFilas} registros</div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <Boton variante="outline" onClick={() => setPagina(Math.max(1, pagina - 1))} disabled={pagina <= 1}>◀ Anterior</Boton>
              <Boton variante="outline" onClick={() => setPagina(Math.min(totalPaginas, pagina + 1))} disabled={pagina >= totalPaginas}>Siguiente ▶</Boton>
            </div>
          </div>
        </Card>
      </div>

      {/* ═══ ESTILOS GLOBALES ═══ */}
      <style>{`
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }
        /* ✅ FIX 7: fuerza color oscuro en todos los selects y opciones */
        select, select option { color: #111827 !important; background: white !important; }
        /* ✅ FIX 8: estilos del dual-range slider */
        input.dual-range {
          -webkit-appearance: none;
          appearance: none;
          background: transparent;
          pointer-events: none;
          outline: none;
          margin: 0;
        }
        input.dual-range::-webkit-slider-runnable-track { background: transparent; border: none; }
        input.dual-range::-moz-range-track { background: transparent; border: none; }
        input.dual-range::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          pointer-events: auto;
          width: 18px;
          height: 18px;
          border-radius: 50%;
          background: #fff;
          border: 3px solid ${AZUL};
          cursor: grab;
          box-shadow: 0 2px 6px rgba(0,0,0,0.3);
          margin-top: 0;
        }
        input.dual-range::-moz-range-thumb {
          pointer-events: auto;
          width: 18px;
          height: 18px;
          border-radius: 50%;
          background: #fff;
          border: 3px solid ${AZUL};
          cursor: grab;
          box-shadow: 0 2px 6px rgba(0,0,0,0.3);
        }
        input.dual-range:active::-webkit-slider-thumb { cursor: grabbing; }
      `}</style>
    </div>
  )
}
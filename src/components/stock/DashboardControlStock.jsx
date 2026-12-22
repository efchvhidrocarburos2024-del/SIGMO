// src/components/stock/DashboardControlStock.jsx
import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { supabase } from '../../supabase'
import toast from 'react-hot-toast'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts'
import { Card, Boton } from '../ui'
import { fmtGLS } from '../../utils/stock'

// ══════════════════════════════════════════════════════════════════
// PALETA DE COLORES
// ══════════════════════════════════════════════════════════════════
const AZUL_PROF = '#001B5E'
const AZUL = '#0033A0'
const AZUL_MEDIO = '#0057D8'
const CYAN = '#00AEEF'
const VERDE = '#166534'
const VERDE_CLARO = '#22C55E'
const ROJO = '#DC2626'
const AMARILLO = '#D97706'
const GRIS = '#6b7280'
const GRIS_CLARO = '#F1F5F9'
const GRIS_BORDE = '#E5E7EB'

// ══════════════════════════════════════════════════════════════════
// SLICER DE FECHA (presets)
// ══════════════════════════════════════════════════════════════════
const PRESETS_STOCK = [
  { id: 'mes', label: '📅 Mes actual' },
  { id: 'mes_pasado', label: 'Mes pasado' },
  { id: 'trimestre', label: 'Trimestre' },
  { id: 'anio', label: 'Año' },
  { id: 'custom', label: 'Personalizado' },
]

const getRangoPreset = (id) => {
  const hoy = new Date()
  const y = hoy.getFullYear()
  const m = hoy.getMonth()
  let desde = hoy, hasta = hoy
  switch (id) {
    case 'mes':
      desde = new Date(y, m, 1); hasta = hoy
      break
    case 'mes_pasado':
      desde = new Date(y, m - 1, 1); hasta = new Date(y, m, 0)
      break
    case 'trimestre':
      desde = new Date(y, Math.floor(m / 3) * 3, 1); hasta = hoy
      break
    case 'anio':
      desde = new Date(y, 0, 1); hasta = hoy
      break
    default:
      break
  }
  return { desde: desde.toISOString().slice(0, 10), hasta: hasta.toISOString().slice(0, 10) }
}

// ══════════════════════════════════════════════════════════════════
// UTILIDADES
// ══════════════════════════════════════════════════════════════════
const fmtFecha = (d) => {
  if (!d) return '—'
  const [y, m, dd] = String(d).slice(0, 10).split('-')
  return `${dd}/${m}/${y}`
}

const fmtFechaCorta = (d) => {
  if (!d) return '—'
  const [y, m, dd] = String(d).slice(0, 10).split('-')
  return `${dd}/${m}/${y.slice(2)}`
}

// Semáforo unificado: umbrales 80 / 40
const barColor = (p) => (p >= 80 ? VERDE : p >= 40 ? AMARILLO : ROJO)
const semforoEstado = (p) => (p >= 80 ? 'ok' : p >= 40 ? 'atencion' : 'riesgo')
const SEMAFORO_LABEL = {
  ok: '✅ OK (≥80%)',
  atencion: '⚠️ Atención (40-79%)',
  riesgo: '🔴 Riesgo (<40%)'
}
const SEMAFORO_COLOR = { ok: VERDE, atencion: AMARILLO, riesgo: ROJO }

// Estado de vigencia de una cuota respecto a hoy
const estadoVigencia = (fechaInicio, fechaFin) => {
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  const fin = new Date(fechaFin)
  fin.setHours(0, 0, 0, 0)
  const inicio = new Date(fechaInicio)
  inicio.setHours(0, 0, 0, 0)
  const diasParaVencer = Math.ceil((fin - hoy) / (1000 * 60 * 60 * 24))

  if (fin < hoy) return { estado: 'vencida', color: ROJO, label: 'Vencida', icono: '🔴' }
  if (diasParaVencer <= 7) return { estado: 'por_vencer', color: AMARILLO, label: 'Por vencer', icono: '🟡' }
  if (inicio <= hoy && fin >= hoy) return { estado: 'vigente', color: VERDE_CLARO, label: 'Vigente', icono: '🟢' }
  return { estado: 'futura', color: AZUL, label: 'Futura', icono: '🔵' }
}

// ══════════════════════════════════════════════════════════════════
// COMPONENTE KpiCard (con hover intensificado)
// ══════════════════════════════════════════════════════════════════
function KpiCard({ titulo, valor, sub, color, icono, onClick, activo }) {
  const [hover, setHover] = useState(false)
  return (
    <Card
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        padding: '20px',
        textAlign: 'center',
        background: `linear-gradient(135deg, ${color} 0%, ${color}dd 100%)`,
        color: 'white',
        boxShadow: activo
          ? `0 0 0 3px ${color}, 0 8px 20px rgba(0,0,0,0.25)`
          : hover
            ? '0 20px 40px rgba(0,0,0,0.35), 0 8px 16px rgba(0,0,0,0.20)'
            : '0 4px 12px rgba(0,0,0,0.15)',
        border: 'none',
        borderBottom: hover ? `3px solid rgba(255,255,255,0.9)` : '3px solid transparent',
        transition: 'all 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)',
        cursor: onClick ? 'pointer' : 'default',
        transform: hover ? 'translateY(-12px) scale(1.04)' : activo ? 'scale(1.03)' : 'scale(1)',
        position: 'relative',
        zIndex: hover ? 10 : 1
      }}
    >
      {activo && (
        <div style={{
          position: 'absolute', top: '8px', right: '10px',
          background: 'rgba(255,255,255,0.95)', color: color,
          borderRadius: '50%', width: '22px', height: '22px',
          display: 'grid', placeItems: 'center', fontSize: '13px', fontWeight: 900
        }}>✓</div>
      )}
      <div style={{ fontSize: '36px', marginBottom: '8px', filter: hover ? 'drop-shadow(0 4px 8px rgba(0,0,0,0.3))' : 'none', transition: 'filter 0.35s' }}>{icono}</div>
      <div style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '1px', opacity: 0.9, marginBottom: '8px' }}>
        {titulo}
      </div>
      <div style={{ fontSize: '28px', fontWeight: 900, margin: '8px 0' }}>{valor}</div>
      <div style={{ fontSize: '11px', opacity: 0.85 }}>{sub}</div>
      {onClick && (
        <div style={{ fontSize: '9px', opacity: 0.7, marginTop: '6px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
          {activo ? 'Clic para desactivar' : 'Clic para interactuar'}
        </div>
      )}
    </Card>
  )
}

// ══════════════════════════════════════════════════════════════════
// COMPONENTE PRINCIPAL
// ══════════════════════════════════════════════════════════════════
export default function DashboardControlStock({ rol, permisos, onVolver }) {
  const [filas, setFilas] = useState([])
  const [kpis, setKpis] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [expandidos, setExpandidos] = useState({})
  const [expandidosHistorial, setExpandidosHistorial] = useState({})
  const [ultimaActualizacion, setUltimaActualizacion] = useState(null)

  // ── Slicer de fecha ──
  const inicial = getRangoPreset('mes')
  const [preset, setPreset] = useState('mes')
  const [desde, setDesde] = useState(inicial.desde)
  const [hasta, setHasta] = useState(inicial.hasta)

  // ── Filtros clásicos ──
  const [filtroTerminal, setFiltroTerminal] = useState('')
  const [filtroProveedor, setFiltroProveedor] = useState('')
  const [filtroProducto, setFiltroProducto] = useState('')

  // ── KPIs interactivos ──
  const [kpiOrden, setKpiOrden] = useState('')
  const [kpiFiltro, setKpiFiltro] = useState('')

  // ── Filtro historial ──
  const [filtroHistorial, setFiltroHistorial] = useState('todas') // todas | vigentes | por_vencer | vencidas | futuras

  const aplicarPreset = (id) => {
    setPreset(id)
    if (id !== 'custom') {
      const r = getRangoPreset(id)
      setDesde(r.desde)
      setHasta(r.hasta)
    }
  }

  // ── Carga de datos ──
  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const { data: k } = await supabase.rpc('fn_kpis_control_stock', {
        p_desde: desde,
        p_hasta: hasta
      })
      setKpis(k)

      let q = supabase
        .from('vw_dashboard_control_stock')
        .select('*')
        .gte('fecha_fin', desde)
        .lte('fecha_inicio', hasta)

      if (filtroTerminal) q = q.eq('terminal_codigo', filtroTerminal)
      if (filtroProveedor) q = q.eq('proveedor', filtroProveedor)
      if (filtroProducto) q = q.eq('grupo_producto', filtroProducto)

      const { data, error } = await q
      if (error) throw error
      setFilas(data || [])
      setUltimaActualizacion(new Date())
    } catch (e) {
      toast.error('Error: ' + e.message)
    } finally {
      setCargando(false)
    }
  }, [desde, hasta, filtroTerminal, filtroProveedor, filtroProducto])

  useEffect(() => { cargar() }, [cargar])

  // ── Filtrado por KPI ──
  const filasFiltradas = useMemo(() => {
    let r = filas
    if (kpiFiltro === 'stock_neg') r = r.filter((f) => Number(f.stock_final || 0) < 0)
    if (kpiFiltro.startsWith('sem:')) {
      const estado = kpiFiltro.slice(4)
      r = r.filter((f) => {
        const c = Number(f.cuota_total || 0)
        const v = Number(f.ventas_totales || 0)
        const pct = c > 0 ? (v / c) * 100 : 0
        return semforoEstado(pct) === estado
      })
    }
    return r
  }, [filas, kpiFiltro])

  // ── Ordenamiento por KPI ──
  const filasOrdenadas = useMemo(() => {
    if (!kpiOrden) return filasFiltradas
    const campo = kpiOrden === 'cuota' ? 'cuota_total' : 'ventas_totales'
    return [...filasFiltradas].sort((a, b) => Number(b[campo] || 0) - Number(a[campo] || 0))
  }, [filasFiltradas, kpiOrden])

  // ── Alerta de stock negativo ──
  const filasNegativas = useMemo(
    () => filas.filter((f) => Number(f.stock_final || 0) < 0),
    [filas]
  )
  const totalNegativo = filasNegativas.reduce((a, f) => a + Math.abs(Number(f.stock_final || 0)), 0)

  // ── Historial filtrado y ordenado ──
  const historialOrdenado = useMemo(() => {
    const hoy = new Date()
    hoy.setHours(0, 0, 0, 0)
    return [...filas]
      .filter((f) => {
        if (filtroHistorial === 'todas') return true
        const vig = estadoVigencia(f.fecha_inicio, f.fecha_fin)
        return vig.estado === filtroHistorial
      })
      .sort((a, b) => {
        // Orden: vigentes → por vencer → futuras → vencidas
        const orden = { vigente: 0, por_vencer: 1, futura: 2, vencida: 3 }
        const va = estadoVigencia(a.fecha_inicio, a.fecha_fin)
        const vb = estadoVigencia(b.fecha_inicio, b.fecha_fin)
        if (orden[va.estado] !== orden[vb.estado]) return orden[va.estado] - orden[vb.estado]
        return new Date(b.fecha_inicio || 0) - new Date(a.fecha_inicio || 0)
      })
      .slice(0, 15) // Límite de filas
  }, [filas, filtroHistorial])

  // ── Agrupación de historial por terminal ──
  const historialPorTerminal = useMemo(() => {
    const grupos = {}
    historialOrdenado.forEach((f) => {
      if (!grupos[f.terminal]) grupos[f.terminal] = []
      grupos[f.terminal].push(f)
    })
    return grupos
  }, [historialOrdenado])

  // ── Chips de filtros activos ──
  const chips = []
  if (preset !== 'mes') {
    chips.push({
      label: `📅 ${fmtFechaCorta(desde)} → ${fmtFechaCorta(hasta)}`,
      color: AZUL,
      onClear: () => aplicarPreset('mes')
    })
  }
  if (filtroTerminal) chips.push({ label: `🏭 ${filtroTerminal}`, color: AZUL, onClear: () => setFiltroTerminal('') })
  if (filtroProveedor) chips.push({ label: `🏢 ${filtroProveedor}`, color: AZUL, onClear: () => setFiltroProveedor('') })
  if (filtroProducto) chips.push({ label: `⛽ ${filtroProducto}`, color: AZUL, onClear: () => setFiltroProducto('') })
  if (kpiFiltro === 'stock_neg') chips.push({ label: '🔻 Solo stock final negativo', color: ROJO, onClear: () => setKpiFiltro('') })
  if (kpiFiltro.startsWith('sem:')) chips.push({
    label: `🚦 ${SEMAFORO_LABEL[kpiFiltro.slice(4)]}`,
    color: SEMAFORO_COLOR[kpiFiltro.slice(4)],
    onClear: () => setKpiFiltro('')
  })
  if (kpiOrden) chips.push({
    label: `↕ Orden: ${kpiOrden === 'cuota' ? 'Cuota' : 'Venta'} ↓`,
    color: GRIS,
    onClear: () => setKpiOrden('')
  })

  const limpiarTodo = () => {
    setFiltroTerminal('')
    setFiltroProveedor('')
    setFiltroProducto('')
    setKpiFiltro('')
    setKpiOrden('')
    setFiltroHistorial('todas')
    aplicarPreset('mes')
  }

  // ── Jerarquía Terminal → Proveedor → Producto ──
  const jerarquia = {}
  filasOrdenadas.forEach((f) => {
    if (!jerarquia[f.terminal]) {
      jerarquia[f.terminal] = { total: { cuota: 0, venta: 0, stock: 0, pvo: 0, final: 0 }, proveedores: {} }
    }
    if (!jerarquia[f.terminal].proveedores[f.proveedor]) {
      jerarquia[f.terminal].proveedores[f.proveedor] = { total: { cuota: 0, venta: 0, stock: 0, pvo: 0, final: 0 }, productos: [] }
    }
    jerarquia[f.terminal].proveedores[f.proveedor].productos.push(f)
    const pr = jerarquia[f.terminal].proveedores[f.proveedor].total
    const te = jerarquia[f.terminal].total
    pr.cuota += Number(f.cuota_total || 0)
    pr.venta += Number(f.ventas_totales || 0)
    pr.stock += Number(f.stock_disponible || 0)
    pr.pvo += Number(f.galonaje_pvo || 0)
    pr.final += Number(f.stock_final || 0)
    te.cuota += Number(f.cuota_total || 0)
    te.venta += Number(f.ventas_totales || 0)
    te.stock += Number(f.stock_disponible || 0)
    te.pvo += Number(f.galonaje_pvo || 0)
    te.final += Number(f.stock_final || 0)
  })

  const toggle = (key) => setExpandidos((prev) => ({ ...prev, [key]: !prev[key] }))
  const toggleHistorial = (key) => setExpandidosHistorial((prev) => ({ ...prev, [key]: !prev[key] }))

  // ── Gráfico avance por producto ──
  const porProd = {}
  filasFiltradas.forEach((f) => {
    porProd[f.producto] = porProd[f.producto] || { producto: f.producto, venta: 0, saldo: 0 }
    porProd[f.producto].venta += Number(f.ventas_totales || 0)
    porProd[f.producto].saldo += Number(f.stock_disponible || 0)
  })
  const chartData = Object.values(porProd).map((d) => {
    const t = d.venta + d.saldo
    return {
      producto: d.producto,
      'Ventas %': t ? Math.round((d.venta / t) * 100) : 0,
      'Saldo %': t ? Math.round((d.saldo / t) * 100) : 0
    }
  })

  // ── Loading ──
  if (cargando) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: GRIS, minHeight: '100vh', background: GRIS_CLARO }}>
        <div style={{ fontSize: '48px', marginBottom: '16px' }}>📦</div>
        <div style={{ fontSize: '16px', fontWeight: 600 }}>Cargando Control de Stock…</div>
      </div>
    )
  }

  return (
    <div style={{ minHeight: '100vh', backgroundColor: GRIS_CLARO }}>
      {/* ═══ HEADER ═══ */}
      <header style={{
        background: `linear-gradient(118deg, ${AZUL_PROF} 0%, ${AZUL} 45%, ${AZUL_MEDIO} 78%, ${CYAN} 100%)`,
        padding: '20px 40px',
        boxShadow: '0 4px 12px rgba(0,27,94,0.3)',
        borderBottom: `3px solid ${CYAN}`
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', maxWidth: '1400px', margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <button onClick={onVolver} style={{
              background: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.3)',
              color: 'white', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: 600
            }}>← Volver al Menú</button>
            <div style={{
              width: '48px', height: '48px', display: 'grid', placeItems: 'center', fontSize: '24px',
              borderRadius: '12px', background: 'rgba(255,255,255,0.2)', border: '1px solid rgba(255,255,255,0.3)'
            }}>📦</div>
            <div>
              <h1 style={{ margin: 0, color: 'white', fontSize: '24px', fontWeight: 900, letterSpacing: '0.5px' }}>
                CONTROL GENERAL DE STOCK
              </h1>
              <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: '12px', marginTop: '4px' }}>
                {ultimaActualizacion && `🕐 Actualizado: ${ultimaActualizacion.toLocaleString('es-PE')}`}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{
              width: '10px', height: '10px', borderRadius: '50%', background: '#10B981',
              boxShadow: '0 0 8px rgba(16,185,129,0.6)', animation: 'pulse 2s infinite'
            }} />
            <span style={{ color: 'white', fontSize: '12px', fontWeight: 600 }}>En vivo</span>
          </div>
        </div>
      </header>

      <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '24px 40px' }}>
        {/* ═══ FILTROS: SLICER + SELECTS ═══ */}
        <Card style={{ padding: '20px', marginBottom: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
          <div style={{ marginBottom: '16px' }}>
            <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              📅 Periodo (cuota vigente)
            </label>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              {PRESETS_STOCK.map((p) => (
                <button key={p.id} onClick={() => aplicarPreset(p.id)}
                  style={{
                    padding: '7px 14px', borderRadius: '18px',
                    border: `1px solid ${preset === p.id ? AZUL : '#D1D5DB'}`,
                    background: preset === p.id ? AZUL : 'white',
                    color: preset === p.id ? 'white' : '#374151',
                    fontSize: '12px', fontWeight: 700, cursor: 'pointer', transition: 'all 0.2s'
                  }}>
                  {p.label}
                </button>
              ))}
              {preset === 'custom' && (
                <>
                  <input type="date" value={desde} onChange={(e) => { setDesde(e.target.value); setPreset('custom') }}
                    style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }} />
                  <span style={{ color: GRIS, fontSize: '13px' }}>→</span>
                  <input type="date" value={hasta} onChange={(e) => { setHasta(e.target.value); setPreset('custom') }}
                    style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }} />
                </>
              )}
              <span style={{ marginLeft: 'auto', fontSize: '11px', color: GRIS, fontWeight: 600 }}>
                {fmtFechaCorta(desde)} → {fmtFechaCorta(hasta)} · {filas.length} registros
              </span>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', alignItems: 'end' }}>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>🏭 Terminal</label>
              <select value={filtroTerminal} onChange={(e) => setFiltroTerminal(e.target.value)}
                style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }}>
                <option value="">Todas</option>
                {[...new Set(filas.map((f) => f.terminal_codigo).filter(Boolean))].sort().map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>🏢 Proveedor</label>
              <select value={filtroProveedor} onChange={(e) => setFiltroProveedor(e.target.value)}
                style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }}>
                <option value="">Todos</option>
                {[...new Set(filas.map((f) => f.proveedor).filter(Boolean))].sort().map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>⛽ Producto</label>
              <select value={filtroProducto} onChange={(e) => setFiltroProducto(e.target.value)}
                style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }}>
                <option value="">Todos</option>
                <option value="DIESEL">DIESEL</option>
                <option value="REGULAR">REGULAR (Gasohol/Gasolina)</option>
                <option value="PREMIUM">PREMIUM (Gasohol/Gasolina)</option>
              </select>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <Boton variante="outline" onClick={cargar} style={{ flex: 1 }}>🔄 Actualizar</Boton>
              <Boton variante="primary" onClick={() => {
                const csv = [
                  'Terminal,Proveedor,Producto,Cuota,Ventas,Stock,PVO,StockFinal',
                  ...filasOrdenadas.map((f) =>
                    `${f.terminal},${f.proveedor},${f.producto},${f.cuota_total},${f.ventas_totales},${f.stock_disponible},${f.galonaje_pvo},${f.stock_final}`)
                ].join('\n')
                const blob = new Blob(['\ufeff' + csv], { type: 'text/csv' })
                const a = document.createElement('a')
                a.href = URL.createObjectURL(blob)
                a.download = `control_stock_${desde}_${hasta}.csv`
                a.click()
                toast.success('CSV exportado (vista filtrada)')
              }}>📥 CSV</Boton>
            </div>
          </div>
        </Card>

        {/* ═══ CHIPS DE FILTROS ACTIVOS ═══ */}
        {chips.length > 0 && (
          <div style={{
            display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center',
            padding: '10px 14px', marginBottom: '16px', background: 'white',
            borderRadius: '8px', border: '1px solid #E5E7EB', boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
          }}>
            <span style={{ fontSize: '11px', fontWeight: 700, color: GRIS }}>Filtros activos:</span>
            {chips.map((c, i) => (
              <span key={i} style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px',
                padding: '4px 10px', borderRadius: '14px', background: c.color,
                color: 'white', fontSize: '11px', fontWeight: 700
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

        {/* ═══ KPIs INTERACTIVOS ═══ */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '24px' }}>
          <KpiCard
            titulo="CUOTA TOTAL"
            valor={fmtGLS(kpis?.cuota_total || 0)}
            sub={`${kpis?.terminales || 0} terminales`}
            color={AZUL}
            icono="⛽"
            onClick={() => setKpiOrden(kpiOrden === 'cuota' ? '' : 'cuota')}
            activo={kpiOrden === 'cuota'}
          />
          <KpiCard
            titulo="VENTA TOTAL"
            valor={fmtGLS(kpis?.venta_total || 0)}
            sub="facturado"
            color={VERDE}
            icono="🧾"
            onClick={() => setKpiOrden(kpiOrden === 'venta' ? '' : 'venta')}
            activo={kpiOrden === 'venta'}
          />
          <KpiCard
            titulo="STOCK RESTANTE"
            valor={fmtGLS(kpis?.stock_restante || 0)}
            sub={filasNegativas.length > 0 ? `⚠️ ${filasNegativas.length} líneas en déficit` : 'disponible'}
            color={CYAN}
            icono="🛢️"
            onClick={() => setKpiFiltro(kpiFiltro === 'stock_neg' ? '' : 'stock_neg')}
            activo={kpiFiltro === 'stock_neg'}
          />
          <KpiCard
            titulo="% AVANCE"
            valor={`${kpis?.pct_avance || 0}%`}
            sub={kpiFiltro.startsWith('sem:') ? 'Filtro semáforo activo' : 'Clic: ciclar riesgo → atención → OK'}
            color={barColor(kpis?.pct_avance || 0)}
            icono="📈"
            onClick={() => setKpiFiltro(
              kpiFiltro === 'sem:riesgo' ? 'sem:atencion' :
              kpiFiltro === 'sem:atencion' ? 'sem:ok' :
              kpiFiltro === 'sem:ok' ? '' : 'sem:riesgo'
            )}
            activo={kpiFiltro.startsWith('sem:')}
          />
        </div>

        {/* ═══ ALERTA DE STOCK NEGATIVO ═══ */}
        {filasNegativas.length > 0 && kpiFiltro !== 'stock_neg' && (
          <Card
            onClick={() => setKpiFiltro('stock_neg')}
            style={{
              padding: '20px', marginBottom: '24px',
              background: 'linear-gradient(135deg, #FEF2F2 0%, #FEE2E2 100%)',
              border: '2px solid #DC2626', boxShadow: '0 4px 12px rgba(220,38,38,0.2)',
              cursor: 'pointer'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              <span style={{ fontSize: '40px' }}>⚠️</span>
              <div style={{ flex: 1 }}>
                <h3 style={{ margin: 0, color: ROJO, fontSize: '18px', fontWeight: 900 }}>
                  ALERTA: {filasNegativas.length} línea(s) con Stock Final Negativo
                </h3>
                <p style={{ margin: '8px 0 0', color: ROJO, fontSize: '14px', fontWeight: 500 }}>
                  Déficit acumulado de <strong style={{ fontSize: '16px' }}>{fmtGLS(totalNegativo)} galones</strong>.
                  El total agregado los oculta — <strong>haz clic para ver solo las líneas en déficit</strong>.
                </p>
              </div>
              <span style={{ color: ROJO, fontSize: '22px', fontWeight: 900 }}>🔍</span>
            </div>
          </Card>
        )}

        {/* ═══ TABLA JERÁRQUICA ═══ */}
        <Card style={{ padding: 0, overflow: 'hidden', marginBottom: '24px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
          <div style={{
            padding: '16px 20px',
            background: `linear-gradient(90deg, ${AZUL} 0%, ${AZUL_MEDIO} 100%)`,
            color: 'white',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            gap: '4px',
            textAlign: 'center'
          }}>
            <h4 style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>
              📋 Detalle de Cuotas vs. Ventas por Terminal y Proveedor
            </h4>
            <span style={{ fontSize: '12px', opacity: 0.9 }}>
              {filasOrdenadas.length} de {filas.length} filas · {fmtFechaCorta(desde)} → {fmtFechaCorta(hasta)}
            </span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead style={{ background: '#F8FAFC', borderBottom: '2px solid #E5E7EB' }}>
                <tr>
                  {['Terminal / Proveedor / Producto', 'Cuota Total', 'Ventas Totales', 'Stock Disponible', 'Proyección PVO', 'Stock Final'].map((h) => (
                    <th key={h} style={{
                      padding: '12px',
                      textAlign: (h.includes('Cuota') || h.includes('Ventas') || h.includes('Stock') || h.includes('PVO')) ? 'right' : 'left',
                      fontSize: '11px', fontWeight: 800, color: AZUL, textTransform: 'uppercase', letterSpacing: '0.5px'
                    }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.keys(jerarquia).length === 0 ? (
                  <tr><td colSpan={6} style={{ padding: '40px', textAlign: 'center', color: GRIS }}>Sin registros para los filtros seleccionados</td></tr>
                ) : Object.entries(jerarquia).map(([terminal, t]) => {
                  const kT = `T-${terminal}`
                  const pctT = t.total.cuota > 0 ? (t.total.venta / t.total.cuota) * 100 : 0
                  return (
                    <React.Fragment key={kT}>
                      <tr onClick={() => toggle(kT)} style={{
                        background: expandidos[kT] ? '#DBEAFE' : '#EFF6FF', cursor: 'pointer', borderBottom: '1px solid #DBEAFE'
                      }}>
                        <td style={{ padding: '12px', fontWeight: 800, color: AZUL, fontSize: '13px' }}>
                          {expandidos[kT] ? '▼' : '▶'} 📍 {terminal}
                          <span style={{ marginLeft: '10px', fontSize: '11px', fontWeight: 800, color: barColor(pctT) }}>
                            {Math.round(pctT)}%
                          </span>
                        </td>
                        <td style={{ padding: '12px', textAlign: 'right', fontWeight: 800, fontSize: '13px' }}>{fmtGLS(t.total.cuota)}</td>
                        <td style={{ padding: '12px', textAlign: 'right', fontWeight: 800, color: VERDE, fontSize: '13px' }}>{fmtGLS(t.total.venta)}</td>
                        <td style={{ padding: '12px', textAlign: 'right', fontWeight: 800, color: AZUL, fontSize: '13px' }}>{fmtGLS(t.total.stock)}</td>
                        <td style={{ padding: '12px', textAlign: 'right', fontWeight: 800, color: AMARILLO, fontSize: '13px' }}>{fmtGLS(t.total.pvo)}</td>
                        <td style={{ padding: '12px', textAlign: 'right', fontWeight: 800, fontSize: '13px', color: t.total.final < 0 ? ROJO : VERDE }}>
                          {fmtGLS(t.total.final)}{t.total.final < 0 && ' ⚠️'}
                        </td>
                      </tr>
                      {expandidos[kT] && Object.entries(t.proveedores).map(([prov, pr]) => {
                        const kP = `P-${terminal}-${prov}`
                        return (
                          <React.Fragment key={kP}>
                            <tr onClick={() => toggle(kP)} style={{
                              background: expandidos[kP] ? '#F1F5F9' : '#F8FAFC', cursor: 'pointer', borderBottom: '1px solid #E5E7EB'
                            }}>
                              <td style={{ padding: '10px 10px 10px 40px', fontWeight: 700, fontSize: '12px' }}>
                                {expandidos[kP] ? '▼' : '▶'} {prov}
                              </td>
                              <td style={{ padding: '10px', textAlign: 'right', fontWeight: 700 }}>{fmtGLS(pr.total.cuota)}</td>
                              <td style={{ padding: '10px', textAlign: 'right', fontWeight: 700, color: VERDE }}>{fmtGLS(pr.total.venta)}</td>
                              <td style={{ padding: '10px', textAlign: 'right', fontWeight: 700, color: AZUL }}>{fmtGLS(pr.total.stock)}</td>
                              <td style={{ padding: '10px', textAlign: 'right', fontWeight: 700, color: AMARILLO }}>{fmtGLS(pr.total.pvo)}</td>
                              <td style={{ padding: '10px', textAlign: 'right', fontWeight: 700, color: pr.total.final < 0 ? ROJO : VERDE }}>
                                {fmtGLS(pr.total.final)}
                              </td>
                            </tr>
                            {expandidos[kP] && pr.productos.map((f, i) => {
                              const pct = Number(f.cuota_total || 0) > 0 ? (Number(f.ventas_totales || 0) / Number(f.cuota_total || 0)) * 100 : 0
                              const neg = Number(f.stock_final || 0) < 0
                              return (
                                <tr key={`${kP}-${i}`} style={{
                                  borderBottom: '1px solid #F1F5F9',
                                  background: neg ? '#FEF2F2' : i % 2 ? '#FAFBFC' : 'white'
                                }}>
                                  <td style={{ padding: '10px 10px 10px 60px', fontSize: '11px' }}>
                                    {f.producto}
                                    <span style={{ marginLeft: '8px', fontSize: '10px', fontWeight: 800, color: barColor(pct) }}>
                                      {Math.round(pct)}%
                                    </span>
                                  </td>
                                  <td style={{ padding: '10px', textAlign: 'right', fontSize: '11px' }}>{fmtGLS(f.cuota_total)}</td>
                                  <td style={{ padding: '10px', textAlign: 'right', color: VERDE, fontSize: '11px' }}>{fmtGLS(f.ventas_totales)}</td>
                                  <td style={{ padding: '10px', textAlign: 'right', color: AZUL, fontWeight: 700, fontSize: '11px' }}>{fmtGLS(f.stock_disponible)}</td>
                                  <td style={{ padding: '10px', textAlign: 'right', color: AMARILLO, fontWeight: 700, fontSize: '11px' }}>{fmtGLS(f.galonaje_pvo)}</td>
                                  <td style={{ padding: '10px', textAlign: 'right', fontWeight: 800, fontSize: '11px', color: neg ? ROJO : VERDE }}>
                                    {fmtGLS(f.stock_final)}{neg && ' ⚠️'}
                                  </td>
                                </tr>
                              )
                            })}
                          </React.Fragment>
                        )
                      })}
                    </React.Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>

        {/* ═══ PROYECCIÓN PVO + GRÁFICO ═══ */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '20px', marginBottom: '24px' }}>
          <Card style={{ padding: 0, overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
            <div style={{ padding: '16px 20px', background: `linear-gradient(90deg, ${CYAN} 0%, ${AZUL_MEDIO} 100%)`, color: 'white' }}>
              <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 800 }}>📊 Proyección de Ventas a Terceros según PVO</h4>
            </div>
            <div style={{ overflowX: 'auto', maxHeight: '320px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
                <thead style={{ background: '#F0F9FF', borderBottom: '2px solid #BAE6FD', position: 'sticky', top: 0 }}>
                  <tr>
                    <th style={{ padding: '10px', textAlign: 'left', fontSize: '10px', fontWeight: 800, color: AZUL, textTransform: 'uppercase', width: '20%' }}>Terminal</th>
                    <th style={{ padding: '10px', textAlign: 'left', fontSize: '10px', fontWeight: 800, color: AZUL, textTransform: 'uppercase', width: '25%' }}>Producto</th>
                    <th style={{ padding: '10px', textAlign: 'center', fontSize: '10px', fontWeight: 800, color: AZUL, textTransform: 'uppercase', width: '18%' }}>Stock Actual</th>
                    <th style={{ padding: '10px', textAlign: 'center', fontSize: '10px', fontWeight: 800, color: AZUL, textTransform: 'uppercase', width: '17%' }}>Galonaje PVO</th>
                    <th style={{ padding: '10px', textAlign: 'center', fontSize: '10px', fontWeight: 800, color: AZUL, textTransform: 'uppercase', width: '20%' }}>Stock Final</th>
                  </tr>
                </thead>
                <tbody>
                  {filasFiltradas
                    .filter((f) => f.galonaje_pvo > 0 || f.stock_disponible !== 0)
                    .map((f, i) => {
                      const neg = Number(f.stock_final || 0) < 0
                      const cero = Number(f.stock_final || 0) === 0
                      const badgeColor = neg ? ROJO : cero ? GRIS : VERDE
                      const badgeIcono = neg ? '⚠' : cero ? '—' : '✓'
                      return (
                        <tr key={i} style={{
                          borderBottom: '1px solid #F1F5F9',
                          background: i % 2 ? '#FAFBFC' : 'white'
                        }}>
                          <td style={{ padding: '8px', fontSize: '11px', textAlign: 'left' }}>{f.terminal}</td>
                          <td style={{ padding: '8px', fontSize: '11px', textAlign: 'left' }}>{f.producto}</td>
                          <td style={{ padding: '8px', textAlign: 'right', color: AZUL, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{fmtGLS(f.stock_disponible)}</td>
                          <td style={{ padding: '8px', textAlign: 'right', color: AMARILLO, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{fmtGLS(f.galonaje_pvo)}</td>
                          <td style={{ padding: '8px', textAlign: 'right', fontWeight: 800, color: badgeColor, fontVariantNumeric: 'tabular-nums' }}>
                            {fmtGLS(f.stock_final)}
                            <span style={{ marginLeft: '6px', fontSize: '10px', color: badgeColor, fontWeight: 900 }}>{badgeIcono}</span>
                          </td>
                        </tr>
                      )
                    })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card style={{ padding: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
            <h4 style={{ margin: '0 0 16px', color: AZUL, fontSize: '14px', fontWeight: 800 }}>📊 Avance de Ventas y Saldo % por Producto</h4>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="producto" tick={{ fontSize: 11, fontWeight: 600 }} />
                <YAxis tick={{ fontSize: 11 }} domain={[0, 100]} label={{ value: '%', angle: -90, position: 'insideLeft' }} />
                <Tooltip formatter={(v) => v + '%'} contentStyle={{ borderRadius: '8px', border: '1px solid #E5E7EB' }} />
                <Legend wrapperStyle={{ fontSize: '12px', fontWeight: 600 }} />
                <Bar dataKey="Ventas %" stackId="a" fill={AZUL} />
                <Bar dataKey="Saldo %" stackId="a" fill={CYAN} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </div>

        {/* ═══ HISTORIAL DE STATUS DE ASIGNACIÓN ═══ */}
        <Card style={{ padding: 0, overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
          <div style={{ padding: '16px 20px', background: `linear-gradient(90deg, ${AZUL_PROF} 0%, ${AZUL} 100%)`, color: 'white' }}>
            <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 800 }}>📚 Historial de Status de Asignación</h4>
          </div>

          {/* Filtros rápidos de historial */}
          <div style={{ padding: '12px 20px', borderBottom: '1px solid #E5E7EB', display: 'flex', gap: '8px', flexWrap: 'wrap', background: '#FAFBFC' }}>
            {[
              { id: 'todas', label: 'Todas', color: GRIS },
              { id: 'vigente', label: '🟢 Vigentes', color: VERDE_CLARO },
              { id: 'por_vencer', label: '🟡 Por vencer', color: AMARILLO },
              { id: 'futura', label: '🔵 Futuras', color: AZUL },
              { id: 'vencida', label: '🔴 Vencidas', color: ROJO },
            ].map((f) => (
              <button key={f.id} onClick={() => setFiltroHistorial(f.id)}
                style={{
                  padding: '5px 12px', borderRadius: '14px',
                  border: `1px solid ${filtroHistorial === f.id ? f.color : '#D1D5DB'}`,
                  background: filtroHistorial === f.id ? f.color : 'white',
                  color: filtroHistorial === f.id ? 'white' : '#374151',
                  fontSize: '11px', fontWeight: 700, cursor: 'pointer', transition: 'all 0.2s'
                }}>
                {f.label}
              </button>
            ))}
            <span style={{ marginLeft: 'auto', fontSize: '11px', color: GRIS, alignSelf: 'center', fontWeight: 600 }}>
              {historialOrdenado.length} registros (máx. 15)
            </span>
          </div>

          <div style={{ overflowX: 'auto', maxHeight: '320px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
              <thead style={{ background: '#F8FAFC', borderBottom: '2px solid #E5E7EB', position: 'sticky', top: 0, zIndex: 1 }}>
                <tr>
                  <th style={{ padding: '10px', textAlign: 'center', fontSize: '10px', fontWeight: 800, color: AZUL, textTransform: 'uppercase', letterSpacing: '0.5px', width: '18%' }}>Terminal</th>
                  <th style={{ padding: '10px', textAlign: 'center', fontSize: '10px', fontWeight: 800, color: AZUL, textTransform: 'uppercase', letterSpacing: '0.5px', width: '20%' }}>Proveedor</th>
                  <th style={{ padding: '10px', textAlign: 'center', fontSize: '10px', fontWeight: 800, color: AZUL, textTransform: 'uppercase', letterSpacing: '0.5px', width: '25%' }}>Producto</th>
                  <th style={{ padding: '10px', textAlign: 'center', fontSize: '10px', fontWeight: 800, color: AZUL, textTransform: 'uppercase', letterSpacing: '0.5px', width: '10%' }}>Tipo</th>
                  <th style={{ padding: '10px', textAlign: 'center', fontSize: '10px', fontWeight: 800, color: AZUL, textTransform: 'uppercase', letterSpacing: '0.5px', width: '27%' }}>Periodo</th>
                  <th style={{ padding: '10px', textAlign: 'center', fontSize: '10px', fontWeight: 800, color: AZUL, textTransform: 'uppercase', letterSpacing: '0.5px', width: '10%' }}>Estado</th>
                </tr>
              </thead>
              <tbody>
                {Object.keys(historialPorTerminal).length === 0 ? (
                  <tr><td colSpan={6} style={{ padding: '40px', textAlign: 'center', color: GRIS }}>Sin registros</td></tr>
                ) : Object.entries(historialPorTerminal).map(([terminal, filasT]) => {
                  const kH = `H-${terminal}`
                  return (
                    <React.Fragment key={kH}>
                      <tr onClick={() => toggleHistorial(kH)} style={{
                        background: expandidosHistorial[kH] ? '#DBEAFE' : '#EFF6FF',
                        cursor: 'pointer', borderBottom: '1px solid #DBEAFE'
                      }}>
                        <td colSpan={6} style={{ padding: '10px 12px', fontWeight: 800, color: AZUL, fontSize: '12px' }}>
                          {expandidosHistorial[kH] ? '▼' : '▶'} 📍 {terminal}
                          <span style={{ marginLeft: '10px', fontSize: '10px', fontWeight: 600, color: GRIS }}>
                            ({filasT.length} {filasT.length === 1 ? 'cuota' : 'cuotas'})
                          </span>
                        </td>
                      </tr>
                      {expandidosHistorial[kH] && filasT.map((f, i) => {
                        const vig = estadoVigencia(f.fecha_inicio, f.fecha_fin)
                        const periodo = `${fmtFechaCorta(f.fecha_inicio)} → ${fmtFechaCorta(f.fecha_fin)}`
                        return (
                          <tr key={`${kH}-${i}`} style={{
                            borderBottom: '1px solid #F1F5F9',
                            background: i % 2 ? '#FAFBFC' : 'white'
                          }}>
                            <td style={{ padding: '8px', textAlign: 'center', fontSize: '11px' }}>{f.terminal}</td>
                            <td style={{ padding: '8px', textAlign: 'center', fontSize: '11px' }}>{f.proveedor}</td>
                            <td style={{ padding: '8px', textAlign: 'center', fontSize: '11px' }}>{f.producto}</td>
                            <td style={{ padding: '8px', textAlign: 'center', fontSize: '11px' }}>{f.tipo_cuota || '—'}</td>
                            <td style={{ padding: '8px', textAlign: 'center', fontSize: '11px', fontVariantNumeric: 'tabular-nums' }}>{periodo}</td>
                            <td style={{ padding: '8px', textAlign: 'center', fontSize: '11px' }}>
                              <span style={{
                                display: 'inline-block',
                                padding: '2px 8px',
                                borderRadius: '10px',
                                background: `${vig.color}22`,
                                color: vig.color,
                                fontWeight: 700,
                                fontSize: '10px',
                                border: `1px solid ${vig.color}44`
                              }}>
                                {vig.icono} {vig.label}
                              </span>
                            </td>
                          </tr>
                        )
                      })}
                    </React.Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <style>{`
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }
        td, th { font-variant-numeric: tabular-nums; }
      `}</style>
    </div>
  )
}
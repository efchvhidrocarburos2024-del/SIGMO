// src/components/stock/DashboardVentas.jsx
import React, { useState, useEffect, useCallback } from 'react'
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

// ── Mapeo de estados (regla de negocio confirmada) ────────────────
const ESTADO_PEDIDO = {
  'SOLICITADA': 'EN PROCESO',
  'VENDIDA': 'EN PROCESO',
  'POR DESPACHAR': 'EN EJECUCIÓN',
  'DESPACHADA': 'EN EJECUCIÓN',
  'CERRADA': 'EN EJECUCIÓN',
  'RECHAZADA': 'EXCEPCIÓN',
  'ANULADA': 'EXCEPCIÓN',
  'SIN ESTADO': 'SIN ESTADO',
}

const ESTADO_COLOR = {
  'EN PROCESO': '#EAB308',
  'EN EJECUCIÓN': '#166534',
  'EXCEPCIÓN': '#DC2626',
  'SIN ESTADO': '#6B7280',
}

const ESTADO_BG = {
  'EN PROCESO': '#FEF3C7',
  'EN EJECUCIÓN': '#DCFCE7',
  'EXCEPCIÓN': '#FEE2E2',
  'SIN ESTADO': '#F3F4F6',
}

const COLORES_PASTEL = ['#0033A0', '#0057D8', '#00AEEF', '#166534', '#D97706', '#DC2626', '#6b7280', '#8B5CF6']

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

export default function DashboardVentas({ rol, permisos, onVolver, modo = 'ventas' }) {
  // ── Estado de datos ─────────────────────────────────────────────
  const [filas, setFilas] = useState([])
  const [kpis, setKpis] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [ultimaActualizacion, setUltimaActualizacion] = useState(null)

  // ── Filtros superiores ──────────────────────────────────────────
  const hoy = new Date().toISOString().slice(0, 10)
  const [fecha, setFecha] = useState(hoy)
  const [filtroPlanta, setFiltroPlanta] = useState('')
  const [filtroAsesor, setFiltroAsesor] = useState('')
  const [filtroProducto, setFiltroProducto] = useState('')
  const [filtroCliente, setFiltroCliente] = useState('')
  const [filtroEstado, setFiltroEstado] = useState('')
  const [busqueda, setBusqueda] = useState('')

  // ── Filtros específicos modo "pedidos" ──────────────────────────
  const [tipoDoc, setTipoDoc] = useState('FAC')
  const [validacionFact, setValidacionFact] = useState('')
  const [dia, setDia] = useState('')
  const [mes, setMes] = useState(String(new Date().getMonth() + 1).padStart(2, '0'))
  const [anio, setAnio] = useState(String(new Date().getFullYear()))
  const [filtroProveedor, setFiltroProveedor] = useState('')
  const [estadosActivos, setEstadosActivos] = useState([])

  // ── Paginación y ordenamiento ───────────────────────────────────
  const [pagina, setPagina] = useState(1)
  const [filasPorPagina, setFilasPorPagina] = useState(25)
  const [ordenCampo, setOrdenCampo] = useState('galonaje')
  const [ordenDir, setOrdenDir] = useState('desc')

  // ── Configuración según modo ────────────────────────────────────
  const esPedidos = modo === 'pedidos'
  const vistaSQL = esPedidos ? 'vw_control_registro_pedidos' : 'vw_dashboard_ventas_detalle'
  const funcionKPIs = esPedidos ? 'fn_kpis_registro_pedidos' : 'fn_kpis_ventas_detalle'
  const titulo = esPedidos ? 'CONTROL DE REGISTRO DE PEDIDOS' : 'DASHBOARD DE VENTAS'
  const icono = esPedidos ? '📋' : '📊'

  // ── Carga de datos ──────────────────────────────────────────────
  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      // Calcular rango de fechas
      let desde = fecha
      let hasta = fecha
      if (esPedidos && dia) {
        desde = `${anio}-${mes}-${dia.padStart(2, '0')}`
        hasta = desde
      } else if (esPedidos && mes && anio) {
        desde = `${anio}-${mes}-01`
        const ultimoDia = new Date(anio, mes, 0).getDate()
        hasta = `${anio}-${mes}-${String(ultimoDia).padStart(2, '0')}`
      }

      // KPIs
      if (esPedidos) {
        const { data: k } = await supabase.rpc('fn_kpis_registro_pedidos', {
          p_desde: desde,
          p_hasta: hasta,
          p_estado_pedido: estadosActivos.length === 1 ? estadosActivos[0] : null
        })
        setKpis(k)
      } else {
        const { data: k } = await supabase.rpc('fn_kpis_ventas_detalle', {
          p_desde: desde,
          p_hasta: hasta
        })
        setKpis(k)
      }

      // Query de datos
      let q = supabase
        .from(vistaSQL)
        .select('*')
        .gte('fecha_registro', `${desde}T00:00:00`)
        .lte('fecha_registro', `${hasta}T23:59:59`)

      if (filtroPlanta) q = q.eq('planta', filtroPlanta)
      if (filtroAsesor) q = q.eq('asesor', filtroAsesor)
      if (filtroProducto) q = q.eq('producto', filtroProducto)
      if (filtroCliente) q = q.ilike('cliente', `%${filtroCliente}%`)
      if (filtroEstado) q = q.eq('estado_scop', filtroEstado)
      if (esPedidos && filtroProveedor) q = q.eq('proveedor', filtroProveedor)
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
  }, [fecha, filtroPlanta, filtroAsesor, filtroProducto, filtroCliente, filtroEstado, busqueda, esPedidos, dia, mes, anio, filtroProveedor, estadosActivos])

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

  // Galonaje por estado (solo modo pedidos)
  const porEstado = {}
  if (esPedidos) {
    filas.forEach((f) => {
      const estadoRaw = f.estado_scop || 'SIN ESTADO'
      const estadoMapped = ESTADO_PEDIDO[estadoRaw] || 'EXCEPCIÓN'
      porEstado[estadoMapped] = porEstado[estadoMapped] || { estado: estadoMapped, galonaje: 0, cantidad: 0 }
      porEstado[estadoMapped].galonaje += Number(f.galonaje || 0)
      porEstado[estadoMapped].cantidad += 1
    })
  }
  const datosEstado = Object.values(porEstado).sort((a, b) => b.galonaje - a.galonaje)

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
  const totalPaginas = Math.ceil(totalFilas / filasPorPagina)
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

  // ── KPI Cards ───────────────────────────────────────────────────
  const kpiCard = (titulo, valor, sub, color, icono) => (
    <Card
      style={{
        padding: '14px 12px',
        textAlign: 'center',
        background: `linear-gradient(135deg, ${color} 0%, ${color}dd 100%)`,
        color: 'white',
        boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
        border: 'none',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '130px'
      }}
    >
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
    const estadoMapped = ESTADO_PEDIDO[estado] || 'EXCEPCIÓN'
    return {
      label: estado || '—',
      color: ESTADO_COLOR[estadoMapped] || GRIS,
      bg: ESTADO_BG[estadoMapped] || '#F3F4F6'
    }
  }

  if (cargando) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: GRIS }}>
        <div style={{ fontSize: '48px', marginBottom: '16px' }}>{icono}</div>
        <div style={{ fontSize: '16px', fontWeight: 600 }}>Cargando {titulo}…</div>
      </div>
    )
  }

  return (
    <div style={{ minHeight: '100vh', backgroundColor: GRIS_CLARO }}>
      {/* Header */}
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

      <div style={{ display: 'flex', gap: '16px', padding: '20px 40px', maxWidth: '1800px', margin: '0 auto' }}>
        {/* Sidebar (solo modo pedidos) */}
        {esPedidos && (
          <aside style={{ width: '220px', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <Card style={{ padding: '12px', border: `2px solid ${AZUL}` }}>
              <div style={{ background: AZUL, color: 'white', padding: '6px 10px', margin: '-12px -12px 10px -12px', fontSize: '12px', fontWeight: 800, textAlign: 'center' }}>
                🏭 Planta
              </div>
              <select value={filtroPlanta} onChange={(e) => setFiltroPlanta(e.target.value)}
                style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '12px' }}>
                <option value="">Todas</option>
                {[...new Set(filas.map(f => f.planta).filter(Boolean))].map(p => (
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
                {[...new Set(filas.map(f => f.proveedor).filter(Boolean))].map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </Card>

            <Card style={{ padding: '12px', border: `2px solid ${AZUL}` }}>
              <div style={{ background: AZUL, color: 'white', padding: '6px 10px', margin: '-12px -12px 10px -12px', fontSize: '12px', fontWeight: 800, textAlign: 'center' }}>
                👤 Asesor
              </div>
              <div style={{ maxHeight: '200px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {['TODOS', ...new Set(filas.map(f => f.asesor).filter(Boolean))].map(a => (
                  <button key={a} onClick={() => setFiltroAsesor(a === 'TODOS' ? '' : a)}
                    style={{
                      padding: '6px 10px', borderRadius: '4px', border: '1px solid #D1D5DB',
                      background: (a === 'TODOS' && !filtroAsesor) || filtroAsesor === a ? AZUL : 'white',
                      color: (a === 'TODOS' && !filtroAsesor) || filtroAsesor === a ? 'white' : '#374151',
                      fontSize: '11px', cursor: 'pointer', textAlign: 'left', fontWeight: 600
                    }}>
                    {a}
                  </button>
                ))}
              </div>
            </Card>
          </aside>
        )}

        {/* Contenido principal */}
        <div style={{ flex: 1, minWidth: 0 }}>
          {/* Filtros superiores */}
          <Card style={{ padding: '16px', marginBottom: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
            <div style={{ display: 'grid', gridTemplateColumns: esPedidos ? 'repeat(5, 1fr)' : 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px', alignItems: 'end' }}>
              {esPedidos ? (
                <>
                  <div>
                    <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>📅 Día</label>
                    <select value={dia} onChange={(e) => setDia(e.target.value)}
                      style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '12px' }}>
                      <option value="">Seleccionar</option>
                      {Array.from({ length: 31 }, (_, i) => i + 1).map(d => (
                        <option key={d} value={String(d)}>{d}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>📅 Mes</label>
                    <select value={mes} onChange={(e) => setMes(e.target.value)}
                      style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '12px' }}>
                      {['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']
                        .map((m, i) => <option key={i+1} value={String(i+1).padStart(2,'0')}>{m}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>📅 Año</label>
                    <select value={anio} onChange={(e) => setAnio(e.target.value)}
                      style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '12px' }}>
                      {[2024, 2025, 2026, 2027].map(y => <option key={y} value={String(y)}>{y}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>📄 Tipo Doc</label>
                    <select value={tipoDoc} onChange={(e) => setTipoDoc(e.target.value)}
                      style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '12px' }}>
                      <option value="FAC">FAC</option>
                      <option value="N/C">N/C</option>
                      <option value="N/D">N/D</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>🔍 Buscar</label>
                    <input type="text" value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
                      placeholder="SCOP / Placa / Conductor..."
                      style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '12px' }} />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>📅 Fecha</label>
                    <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)}
                      style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '12px' }} />
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>🏭 Planta</label>
                    <select value={filtroPlanta} onChange={(e) => setFiltroPlanta(e.target.value)}
                      style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '12px' }}>
                      <option value="">Todas</option>
                      {[...new Set(filas.map(f => f.planta).filter(Boolean))].map(p => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>👤 Asesor</label>
                    <select value={filtroAsesor} onChange={(e) => setFiltroAsesor(e.target.value)}
                      style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '12px' }}>
                      <option value="">Todos</option>
                      {[...new Set(filas.map(f => f.asesor).filter(Boolean))].map(a => <option key={a} value={a}>{a}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>⛽ Producto</label>
                    <select value={filtroProducto} onChange={(e) => setFiltroProducto(e.target.value)}
                      style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '12px' }}>
                      <option value="">Todos</option>
                      {[...new Set(filas.map(f => f.producto).filter(Boolean))].map(p => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>🏢 Cliente</label>
                    <input type="text" value={filtroCliente} onChange={(e) => setFiltroCliente(e.target.value)}
                      placeholder="Buscar cliente..."
                      style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '12px' }} />
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>📦 Estado SCOP</label>
                    <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}
                      style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '12px' }}>
                      <option value="">Todos</option>
                      <option value="VENDIDA">VENDIDA</option>
                      <option value="CERRADA">CERRADA</option>
                      <option value="SOLICITADA">SOLICITADA</option>
                      <option value="ANULADA">ANULADA</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>🔍 Buscar</label>
                    <input type="text" value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
                      placeholder="SCOP / Placa / Conductor..."
                      style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '12px' }} />
                  </div>
                </>
              )}
              <div style={{ display: 'flex', gap: '8px' }}>
                <Boton variante="outline" onClick={cargar} style={{ flex: 1 }}>🔄 Actualizar</Boton>
                <Boton variante="primary" onClick={() => {
                  const csv = [
                    'Planta,Proveedor,Asesor,Producto,Galonaje,Cliente,Conductor,Placa Ventas,Placa PVO,Match,SCOP,Estado SCOP,Tipo Negocio,Facturador,Fecha Registro',
                    ...filasOrdenadas.map(f => `${f.planta},${f.proveedor || ''},${f.asesor || ''},${f.producto},${f.galonaje},${f.cliente || ''},${f.conductor || ''},${f.placa_ventas || ''},${f.placa_pvo || ''},${f.match_placas},${f.nro_scop || ''},${f.estado_scop || ''},${f.tipo_negocio || ''},${f.facturador || ''},${fmtFecha(f.fecha_registro)}`)
                  ].join('\n')
                  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv' })
                  const a = document.createElement('a')
                  a.href = URL.createObjectURL(blob)
                  a.download = `${esPedidos ? 'registro_pedidos' : 'ventas_detalle'}_${fecha}.csv`
                  a.click()
                  toast.success('CSV exportado')
                }}>📥 CSV</Boton>
              </div>
            </div>
          </Card>

          {/* KPIs */}
          <div style={{ display: 'grid', gridTemplateColumns: esPedidos ? 'repeat(3, 1fr)' : 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginBottom: '16px' }}>
            {esPedidos ? (
              <>
                {kpiCard('GALONAJE', fmtGLS(kpis?.galonaje_total || 0), 'gls pedidos', AZUL, '⛽')}
                {kpiCard('N° PEDIDOS', kpis?.n_pedidos || 0, 'SCOP activos', VERDE, '📋')}
                {kpiCard('N° CISTERNAS', kpis?.n_cisternas || 0, 'placas únicas', CYAN, '🚛')}
              </>
            ) : (
              <>
                {kpiCard('GALONAJE', fmtGLS(kpis?.galonaje || 0), 'gls vendidos', AZUL, '⛽')}
                {kpiCard('MONTO', fmtMoneda(kpis?.monto || 0), 'facturado', VERDE, '💰')}
                {kpiCard('OPERACIONES', kpis?.operaciones || 0, `${kpis?.asesores || 0} asesores`, CYAN, '📋')}
                {kpiCard('CLIENTES', kpis?.clientes || 0, `ticket ${fmtMoneda(kpis?.ticket_promedio || 0)}`, '#7C3AED', '🏢')}
                {kpiCard('PLACAS MATCH', `${kpis?.placas_match || 0}`, `${kpis?.placas_match && kpis?.operaciones ? Math.round((kpis.placas_match / kpis.operaciones) * 100) : 0}% del total`, VERDE, '✅')}
                {kpiCard('PLACAS DIFF', `${kpis?.placas_diferente || 0}`, `${kpis?.placas_sin_pvo || 0} sin PVO`, ROJO, '❌')}
              </>
            )}
          </div>

          {/* Botones de estado (solo modo pedidos) */}
          {esPedidos && (
            <Card style={{ padding: '12px', marginBottom: '16px', border: `2px solid ${AZUL}` }}>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: AZUL }}>🎨 Estado de pedido:</span>
                {['EN PROCESO', 'EN EJECUCIÓN', 'EXCEPCIÓN'].map(estado => (
                  <button key={estado} onClick={() => toggleEstado(estado)}
                    style={{
                      padding: '8px 16px', borderRadius: '6px',
                      border: `2px solid ${ESTADO_COLOR[estado]}`,
                      background: estadosActivos.includes(estado) ? ESTADO_COLOR[estado] : 'white',
                      color: estadosActivos.includes(estado) ? 'white' : ESTADO_COLOR[estado],
                      fontSize: '11px', fontWeight: 800, cursor: 'pointer',
                      transition: 'all 0.2s'
                    }}>
                    {estado} ({kpis?.[estado.toLowerCase().replace(' ', '_')] || 0})
                  </button>
                ))}
              </div>
            </Card>
          )}

          {/* Gráficos */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px', marginBottom: '16px' }}>
            {esPedidos ? (
              <>
                <Card style={{ padding: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
                  <h4 style={{ margin: '0 0 12px', color: AZUL, fontSize: '13px', fontWeight: 800 }}>📊 Galonaje por estado</h4>
                  <ResponsiveContainer width="100%" height={280}>
                    <PieChart>
                      <Pie data={datosEstado} dataKey="galonaje" nameKey="estado" cx="50%" cy="50%" outerRadius={90}
                        label={({ estado, galonaje }) => `${estado}: ${fmtGLS(galonaje)}`} labelLine={true}>
                        {datosEstado.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={ESTADO_COLOR[entry.estado] || GRIS} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v) => fmtGLS(v) + ' gls'} />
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
                      <Bar dataKey="galonaje" fill={CYAN} radius={[4, 4, 0, 0]} />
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
                      <Bar dataKey="galonaje" fill={AZUL} radius={[0, 4, 4, 0]} />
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
                      <Bar dataKey="galonaje" fill={AZUL} radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Card>
                <Card style={{ padding: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
                  <h4 style={{ margin: '0 0 12px', color: AZUL, fontSize: '13px', fontWeight: 800 }}>⛽ Distribución por Producto</h4>
                  <ResponsiveContainer width="100%" height={280}>
                    <PieChart>
                      <Pie data={datosProducto} dataKey="galonaje" nameKey="producto" cx="50%" cy="50%" outerRadius={90}
                        label={({ producto, porcentaje }) => `${producto}: ${porcentaje}%`} labelLine={true}>
                        {datosProducto.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORES_PASTEL[index % COLORES_PASTEL.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v) => fmtGLS(v) + ' gls'} />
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
                      <Bar dataKey="galonaje" fill={VERDE} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Card>
              </>
            )}
          </div>

          {/* Tabla detalle */}
          <Card style={{ padding: 0, overflow: 'hidden', marginBottom: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
            <div style={{ padding: '12px 20px', background: `linear-gradient(90deg, ${AZUL} 0%, ${AZUL_MEDIO} 100%)`, color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 800 }}>📋 Detalle de {esPedidos ? 'Pedidos' : 'Operaciones'}</h4>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '12px' }}>
                <span>{totalFilas} registros · Página {pagina} de {totalPaginas || 1}</span>
                <select value={filasPorPagina} onChange={(e) => { setFilasPorPagina(Number(e.target.value)); setPagina(1) }}
                  style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.3)', background: 'rgba(255,255,255,0.15)', color: 'white', fontSize: '12px' }}>
                  <option value={25}>25 / página</option>
                  <option value={50}>50 / página</option>
                  <option value={100}>100 / página</option>
                </select>
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px', minWidth: '1800px' }}>
                <thead style={{ background: '#F8FAFC', borderBottom: '2px solid #E5E7EB', position: 'sticky', top: 0, zIndex: 10 }}>
                  <tr>
                    {[
                      { campo: 'planta', label: 'Planta', align: 'left', width: '130px' },
                      { campo: 'proveedor', label: 'Proveedor', align: 'left', width: '160px' },
                      { campo: 'asesor', label: 'Asesor', align: 'left', width: '140px' },
                      { campo: 'producto', label: 'Producto', align: 'left', width: '170px' },
                      { campo: 'galonaje', label: 'Galonaje', align: 'right', width: '100px' },
                      { campo: 'cliente', label: 'Cliente', align: 'left', width: '180px' },
                      { campo: 'conductor', label: 'Conductor', align: 'left', width: '140px' },
                      { campo: 'placa_ventas', label: 'Placa (Ventas)', align: 'center', width: '110px' },
                      { campo: 'placa_pvo', label: 'Placa (PVO)', align: 'center', width: '110px' },
                      { campo: 'match_placas', label: 'Match', align: 'center', width: '110px' },
                      { campo: 'nro_scop', label: 'SCOP', align: 'center', width: '110px' },
                      { campo: 'estado_scop', label: 'Estado SCOP', align: 'center', width: '120px' },
                      { campo: 'tipo_negocio', label: 'Tipo Negocio', align: 'left', width: '140px' },
                      { campo: 'facturador', label: 'Facturador', align: 'center', width: '120px' },
                      { campo: 'fecha_registro', label: 'Fecha Registro', align: 'center', width: '130px' }
                    ].map((col) => (
                      <th key={col.campo} onClick={() => handleOrden(col.campo)}
                        style={{ padding: '10px 8px', textAlign: col.align, fontSize: '10px', fontWeight: 800, color: AZUL, textTransform: 'uppercase', letterSpacing: '0.5px', cursor: 'pointer', width: col.width, userSelect: 'none', borderRight: '1px solid #E5E7EB' }}>
                        {col.label}{getIconoOrden(col.campo)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filasPaginadas.length === 0 ? (
                    <tr><td colSpan={15} style={{ padding: '40px', textAlign: 'center', color: GRIS }}>Sin registros para los filtros seleccionados</td></tr>
                  ) : (
                    filasPaginadas.map((f, i) => {
                      const matchBadge = getMatchBadge(f.match_placas)
                      const estadoBadge = getEstadoBadge(f.estado_scop)
                      return (
                        <tr key={f.id || i} style={{
                          borderBottom: '1px solid #F1F5F9',
                          background: f.match_placas === 'diferente' ? '#FEF2F2' : i % 2 ? '#FAFBFC' : 'white',
                          transition: 'background 0.2s'
                        }}>
                          <td style={{ padding: '8px', fontWeight: 700, borderRight: '1px solid #F1F5F9' }}>{f.planta}</td>
                          <td style={{ padding: '8px', borderRight: '1px solid #F1F5F9' }}>{f.proveedor || '—'}</td>
                          <td style={{ padding: '8px', borderRight: '1px solid #F1F5F9' }}>{f.asesor || '—'}</td>
                          <td style={{ padding: '8px', borderRight: '1px solid #F1F5F9' }}>{f.producto}</td>
                          <td style={{ padding: '8px', textAlign: 'right', fontWeight: 700, color: AZUL, borderRight: '1px solid #F1F5F9' }}>{fmtGLS(f.galonaje)}</td>
                          <td style={{ padding: '8px', borderRight: '1px solid #F1F5F9' }}>{f.cliente || '—'}</td>
                          <td style={{ padding: '8px', borderRight: '1px solid #F1F5F9' }}>{f.conductor || '—'}</td>
                          <td style={{ padding: '8px', textAlign: 'center', fontFamily: 'monospace', fontWeight: 700, borderRight: '1px solid #F1F5F9' }}>{f.placa_ventas || '—'}</td>
                          <td style={{ padding: '8px', textAlign: 'center', fontFamily: 'monospace', fontWeight: 700, color: f.placa_pvo ? AMARILLO : GRIS, borderRight: '1px solid #F1F5F9' }}>{f.placa_pvo || '—'}</td>
                          <td style={{ padding: '8px', textAlign: 'center', borderRight: '1px solid #F1F5F9' }}>
                            <span style={{ background: matchBadge.bg, color: matchBadge.color, padding: '3px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: 700 }}>{matchBadge.label}</span>
                          </td>
                          <td style={{ padding: '8px', textAlign: 'center', fontFamily: 'monospace', fontSize: '10px', borderRight: '1px solid #F1F5F9' }}>{f.nro_scop || '—'}</td>
                          <td style={{ padding: '8px', textAlign: 'center', borderRight: '1px solid #F1F5F9' }}>
                            <span style={{ background: estadoBadge.bg, color: estadoBadge.color, padding: '3px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: 700 }}>{estadoBadge.label}</span>
                          </td>
                          <td style={{ padding: '8px', borderRight: '1px solid #F1F5F9' }}>{f.tipo_negocio || '—'}</td>
                          <td style={{ padding: '8px', textAlign: 'center', borderRight: '1px solid #F1F5F9' }}>{f.facturador || '—'}</td>
                          <td style={{ padding: '8px', textAlign: 'center', fontSize: '10px' }}>{fmtFecha(f.fecha_registro)}</td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>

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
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

const AZUL_PROF = '#001B5E'
const AZUL = '#0033A0'
const AZUL_MEDIO = '#0057D8'
const CYAN = '#00AEEF'
const VERDE = '#166534'
const ROJO = '#DC2626'
const AMARILLO = '#D97706'
const GRIS = '#6b7280'
const GRIS_CLARO = '#F1F5F9'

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

// Colores para gráfico de pastel
const COLORES_PASTEL = ['#0033A0', '#0057D8', '#00AEEF', '#166534', '#D97706', '#DC2626', '#6b7280', '#8B5CF6']

export default function DashboardVentas({ rol, permisos, onVolver }) {
  const [filas, setFilas] = useState([])
  const [kpis, setKpis] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [ultimaActualizacion, setUltimaActualizacion] = useState(null)

  // Filtros
  const hoy = new Date().toISOString().slice(0, 10)
  const [fecha, setFecha] = useState(hoy)
  const [filtroPlanta, setFiltroPlanta] = useState('')
  const [filtroAsesor, setFiltroAsesor] = useState('')
  const [filtroProducto, setFiltroProducto] = useState('')
  const [filtroCliente, setFiltroCliente] = useState('')
  const [filtroEstado, setFiltroEstado] = useState('')
  const [busqueda, setBusqueda] = useState('')

  // Paginación
  const [pagina, setPagina] = useState(1)
  const [filasPorPagina, setFilasPorPagina] = useState(25)

  // Ordenamiento
  const [ordenCampo, setOrdenCampo] = useState('galonaje')
  const [ordenDir, setOrdenDir] = useState('desc')

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const { data: k } = await supabase.rpc('fn_kpis_ventas_detalle', {
        p_desde: fecha,
        p_hasta: fecha
      })
      setKpis(k)

      let q = supabase
        .from('vw_dashboard_ventas_detalle')
        .select('*')
        .gte('fecha_registro', `${fecha}T00:00:00`)
        .lte('fecha_registro', `${fecha}T23:59:59`)

      if (filtroPlanta) q = q.eq('planta', filtroPlanta)
      if (filtroAsesor) q = q.eq('asesor', filtroAsesor)
      if (filtroProducto) q = q.eq('producto', filtroProducto)
      if (filtroCliente) q = q.ilike('cliente', `%${filtroCliente}%`)
      if (filtroEstado) q = q.eq('estado_scop', filtroEstado)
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
  }, [fecha, filtroPlanta, filtroAsesor, filtroProducto, filtroCliente, filtroEstado, busqueda])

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

  const porEstado = {}
  filas.forEach((f) => {
    const key = f.estado_scop || 'SIN ESTADO'
    porEstado[key] = porEstado[key] || { estado: key, cantidad: 0 }
    porEstado[key].cantidad += 1
  })
  const datosEstado = Object.values(porEstado).sort((a, b) => b.cantidad - a.cantidad)

  // ── Ordenamiento ────────────────────────────────────────────────
  const filasOrdenadas = [...filas].sort((a, b) => {
    const valA = a[ordenCampo]
    const valB = b[ordenCampo]
    if (valA === valB) return 0
    if (valA === null || valA === undefined) return 1
    if (valB === null || valB === undefined) return -1
    const cmp = typeof valA === 'number' ? valA - valB : String(valA).localeCompare(String(valB))
    return ordenDir === 'asc' ? cmp : -cmp
  })

  // ── Paginación ──────────────────────────────────────────────────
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

  // ── KPI Cards ───────────────────────────────────────────────────
  const kpiCard = (titulo, valor, sub, color, icono) => (
    <Card
      style={{
        padding: '18px',
        textAlign: 'center',
        background: `linear-gradient(135deg, ${color} 0%, ${color}dd 100%)`,
        color: 'white',
        boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
        border: 'none'
      }}
    >
      <div style={{ fontSize: '28px', marginBottom: '6px' }}>{icono}</div>
      <div style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '1px', opacity: 0.9, marginBottom: '6px' }}>
        {titulo}
      </div>
      <div style={{ fontSize: '26px', fontWeight: 900, margin: '4px 0' }}>{valor}</div>
      <div style={{ fontSize: '11px', opacity: 0.85 }}>{sub}</div>
    </Card>
  )

  // ── Indicador de match de placas ────────────────────────────────
  const getMatchBadge = (match) => {
    switch (match) {
      case 'match':
        return { label: '✅ Match', color: VERDE, bg: '#DCFCE7' }
      case 'diferente':
        return { label: '❌ Diferente', color: ROJO, bg: '#FEE2E2' }
      case 'sin_pvo':
        return { label: '⚠️ Sin PVO', color: AMARILLO, bg: '#FEF3C7' }
      case 'sin_venta':
        return { label: '⚠️ Sin Venta', color: GRIS, bg: '#F3F4F6' }
      default:
        return { label: '—', color: GRIS, bg: '#F3F4F6' }
    }
  }

  const getEstadoBadge = (estado) => {
    switch (estado?.toUpperCase()) {
      case 'VENDIDA':
        return { label: '✅ VENDIDA', color: VERDE, bg: '#DCFCE7' }
      case 'CERRADA':
        return { label: '🟡 CERRADA', color: AMARILLO, bg: '#FEF3C7' }
      case 'SOLICITADA':
        return { label: '🔵 SOLICITADA', color: AZUL, bg: '#DBEAFE' }
      case 'ANULADA':
        return { label: '❌ ANULADA', color: ROJO, bg: '#FEE2E2' }
      default:
        return { label: estado || '—', color: GRIS, bg: '#F3F4F6' }
    }
  }

  if (cargando) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: GRIS }}>
        <div style={{ fontSize: '48px', marginBottom: '16px' }}>📊</div>
        <div style={{ fontSize: '16px', fontWeight: 600 }}>Cargando Dashboard de Ventas…</div>
      </div>
    )
  }

  return (
    <div style={{ minHeight: '100vh', backgroundColor: GRIS_CLARO }}>
      {/* Header */}
      <header
        style={{
          background: `linear-gradient(118deg, ${AZUL_PROF} 0%, ${AZUL} 45%, ${AZUL_MEDIO} 78%, ${CYAN} 100%)`,
          padding: '20px 40px',
          boxShadow: '0 4px 12px rgba(0,27,94,0.3)',
          borderBottom: `3px solid ${CYAN}`
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            maxWidth: '1600px',
            margin: '0 auto'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <button
              onClick={onVolver}
              style={{
                background: 'rgba(255,255,255,0.15)',
                border: '1px solid rgba(255,255,255,0.3)',
                color: 'white',
                padding: '8px 16px',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: 600
              }}
            >
              ← Volver al Menú
            </button>
            <div
              style={{
                width: '48px',
                height: '48px',
                display: 'grid',
                placeItems: 'center',
                fontSize: '24px',
                borderRadius: '12px',
                background: 'rgba(255,255,255,0.2)',
                border: '1px solid rgba(255,255,255,0.3)'
              }}
            >
              📊
            </div>
            <div>
              <h1
                style={{
                  margin: 0,
                  color: 'white',
                  fontSize: '24px',
                  fontWeight: 900,
                  letterSpacing: '0.5px'
                }}
              >
                DASHBOARD DE VENTAS
              </h1>
              <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: '12px', marginTop: '4px' }}>
                {ultimaActualizacion && `🕐 Actualizado: ${ultimaActualizacion.toLocaleString('es-PE')}`}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                width: '10px',
                height: '10px',
                borderRadius: '50%',
                background: '#10B981',
                boxShadow: '0 0 8px rgba(16,185,129,0.6)',
                animation: 'pulse 2s infinite'
              }}
            />
            <span style={{ color: 'white', fontSize: '12px', fontWeight: 600 }}>En vivo</span>
          </div>
        </div>
      </header>

      <div style={{ maxWidth: '1600px', margin: '0 auto', padding: '24px 40px' }}>
        {/* Filtros */}
        <Card
          style={{
            padding: '16px',
            marginBottom: '20px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
            border: '1px solid #E5E7EB'
          }}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
              gap: '12px',
              alignItems: 'end'
            }}
          >
            <div>
              <label
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: AZUL,
                  display: 'block',
                  marginBottom: '4px',
                  textTransform: 'uppercase'
                }}
              >
                📅 Fecha
              </label>
              <input
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px',
                  borderRadius: '8px',
                  border: '1px solid #D1D5DB',
                  fontSize: '13px'
                }}
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: AZUL,
                  display: 'block',
                  marginBottom: '4px',
                  textTransform: 'uppercase'
                }}
              >
                🏭 Planta
              </label>
              <select
                value={filtroPlanta}
                onChange={(e) => setFiltroPlanta(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px',
                  borderRadius: '8px',
                  border: '1px solid #D1D5DB',
                  fontSize: '13px'
                }}
              >
                <option value="">Todas</option>
                {[...new Set(filas.map((f) => f.planta).filter(Boolean))].map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: AZUL,
                  display: 'block',
                  marginBottom: '4px',
                  textTransform: 'uppercase'
                }}
              >
                👤 Asesor
              </label>
              <select
                value={filtroAsesor}
                onChange={(e) => setFiltroAsesor(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px',
                  borderRadius: '8px',
                  border: '1px solid #D1D5DB',
                  fontSize: '13px'
                }}
              >
                <option value="">Todos</option>
                {[...new Set(filas.map((f) => f.asesor).filter(Boolean))].map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: AZUL,
                  display: 'block',
                  marginBottom: '4px',
                  textTransform: 'uppercase'
                }}
              >
                ⛽ Producto
              </label>
              <select
                value={filtroProducto}
                onChange={(e) => setFiltroProducto(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px',
                  borderRadius: '8px',
                  border: '1px solid #D1D5DB',
                  fontSize: '13px'
                }}
              >
                <option value="">Todos</option>
                {[...new Set(filas.map((f) => f.producto).filter(Boolean))].map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: AZUL,
                  display: 'block',
                  marginBottom: '4px',
                  textTransform: 'uppercase'
                }}
              >
                🏢 Cliente
              </label>
              <input
                type="text"
                value={filtroCliente}
                onChange={(e) => setFiltroCliente(e.target.value)}
                placeholder="Buscar cliente..."
                style={{
                  width: '100%',
                  padding: '8px',
                  borderRadius: '8px',
                  border: '1px solid #D1D5DB',
                  fontSize: '13px'
                }}
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: AZUL,
                  display: 'block',
                  marginBottom: '4px',
                  textTransform: 'uppercase'
                }}
              >
                📦 Estado SCOP
              </label>
              <select
                value={filtroEstado}
                onChange={(e) => setFiltroEstado(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px',
                  borderRadius: '8px',
                  border: '1px solid #D1D5DB',
                  fontSize: '13px'
                }}
              >
                <option value="">Todos</option>
                <option value="VENDIDA">VENDIDA</option>
                <option value="CERRADA">CERRADA</option>
                <option value="SOLICITADA">SOLICITADA</option>
                <option value="ANULADA">ANULADA</option>
              </select>
            </div>
            <div>
              <label
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: AZUL,
                  display: 'block',
                  marginBottom: '4px',
                  textTransform: 'uppercase'
                }}
              >
                🔍 Buscar
              </label>
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="SCOP / Placa / Conductor..."
                style={{
                  width: '100%',
                  padding: '8px',
                  borderRadius: '8px',
                  border: '1px solid #D1D5DB',
                  fontSize: '13px'
                }}
              />
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <Boton variante="outline" onClick={cargar} style={{ flex: 1 }}>
                🔄 Actualizar
              </Boton>
              <Boton
                variante="primary"
                onClick={() => {
                  const csv = [
                    'Planta,Proveedor,Asesor,Producto,Galonaje,Cliente,Conductor,Placa Ventas,Placa PVO,Match,SCOP,Estado SCOP,Tipo Negocio,Facturador,Fecha Registro',
                    ...filasOrdenadas.map(
                      (f) =>
                        `${f.planta},${f.proveedor},${f.asesor || ''},${f.producto},${f.galonaje},${f.cliente || ''},${f.conductor || ''},${f.placa_ventas || ''},${f.placa_pvo || ''},${f.match_placas},${f.nro_scop || ''},${f.estado_scop || ''},${f.tipo_negocio || ''},${f.facturador || ''},${fmtFecha(f.fecha_registro)}`
                    )
                  ].join('\n')
                  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv' })
                  const a = document.createElement('a')
                  a.href = URL.createObjectURL(blob)
                  a.download = `ventas_detalle_${fecha}.csv`
                  a.click()
                  toast.success('CSV exportado')
                }}
              >
                📥 CSV
              </Boton>
            </div>
          </div>
        </Card>

        {/* KPIs */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '12px',
            marginBottom: '20px'
          }}
        >
          {kpiCard('GALONAJE', fmtGLS(kpis?.galonaje || 0), 'gls vendidos', AZUL, '⛽')}
          {kpiCard('MONTO', fmtMoneda(kpis?.monto || 0), 'facturado', VERDE, '💰')}
          {kpiCard('OPERACIONES', kpis?.operaciones || 0, `${kpis?.asesores || 0} asesores`, CYAN, '📋')}
          {kpiCard('CLIENTES', kpis?.clientes || 0, `ticket ${fmtMoneda(kpis?.ticket_promedio || 0)}`, '#7C3AED', '🏢')}
          {kpiCard(
            'PLACAS MATCH',
            `${kpis?.placas_match || 0}`,
            `${kpis?.placas_match && kpis?.operaciones ? Math.round((kpis.placas_match / kpis.operaciones) * 100) : 0}% del total`,
            VERDE,
            '✅'
          )}
          {kpiCard(
            'PLACAS DIFF',
            `${kpis?.placas_diferente || 0}`,
            `${kpis?.placas_sin_pvo || 0} sin PVO`,
            ROJO,
            '❌'
          )}
        </div>

        {/* Detalle de Operaciones */}
        <Card
          style={{
            padding: 0,
            overflow: 'hidden',
            marginBottom: '20px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
            border: '1px solid #E5E7EB'
          }}
        >
          <div
            style={{
              padding: '14px 20px',
              background: `linear-gradient(90deg, ${AZUL} 0%, ${AZUL_MEDIO} 100%)`,
              color: 'white',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}
          >
            <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 800 }}>📋 Detalle de Operaciones</h4>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '12px' }}>
              <span>
                {totalFilas} registros · Página {pagina} de {totalPaginas || 1}
              </span>
              <select
                value={filasPorPagina}
                onChange={(e) => {
                  setFilasPorPagina(Number(e.target.value))
                  setPagina(1)
                }}
                style={{
                  padding: '4px 8px',
                  borderRadius: '4px',
                  border: '1px solid rgba(255,255,255,0.3)',
                  background: 'rgba(255,255,255,0.15)',
                  color: 'white',
                  fontSize: '12px'
                }}
              >
                <option value={25}>25 / página</option>
                <option value={50}>50 / página</option>
                <option value={100}>100 / página</option>
              </select>
            </div>
          </div>

          <div style={{ overflowX: 'auto', maxHeight: '600px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px', minWidth: '1800px' }}>
              <thead
                style={{
                  background: '#F8FAFC',
                  borderBottom: '2px solid #E5E7EB',
                  position: 'sticky',
                  top: 0,
                  zIndex: 10
                }}
              >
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
                    <th
                      key={col.campo}
                      onClick={() => handleOrden(col.campo)}
                      style={{
                        padding: '10px 8px',
                        textAlign: col.align,
                        fontSize: '10px',
                        fontWeight: 800,
                        color: AZUL,
                        textTransform: 'uppercase',
                        letterSpacing: '0.5px',
                        cursor: 'pointer',
                        width: col.width,
                        userSelect: 'none',
                        borderRight: '1px solid #E5E7EB'
                      }}
                    >
                      {col.label}
                      {getIconoOrden(col.campo)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filasPaginadas.length === 0 ? (
                  <tr>
                    <td colSpan={15} style={{ padding: '40px', textAlign: 'center', color: GRIS }}>
                      Sin registros para la fecha seleccionada
                    </td>
                  </tr>
                ) : (
                  filasPaginadas.map((f, i) => {
                    const matchBadge = getMatchBadge(f.match_placas)
                    const estadoBadge = getEstadoBadge(f.estado_scop)
                    return (
                      <tr
                        key={f.id || i}
                        style={{
                          borderBottom: '1px solid #F1F5F9',
                          background:
                            f.match_placas === 'diferente'
                              ? '#FEF2F2'
                              : i % 2
                              ? '#FAFBFC'
                              : 'white',
                          transition: 'background 0.2s'
                        }}
                      >
                        <td style={{ padding: '8px', fontWeight: 700, borderRight: '1px solid #F1F5F9' }}>{f.planta}</td>
                        <td style={{ padding: '8px', borderRight: '1px solid #F1F5F9' }}>{f.proveedor}</td>
                        <td style={{ padding: '8px', borderRight: '1px solid #F1F5F9' }}>{f.asesor || '—'}</td>
                        <td style={{ padding: '8px', borderRight: '1px solid #F1F5F9' }}>{f.producto}</td>
                        <td
                          style={{
                            padding: '8px',
                            textAlign: 'right',
                            fontWeight: 700,
                            color: AZUL,
                            borderRight: '1px solid #F1F5F9'
                          }}
                        >
                          {fmtGLS(f.galonaje)}
                        </td>
                        <td style={{ padding: '8px', borderRight: '1px solid #F1F5F9' }}>{f.cliente || '—'}</td>
                        <td style={{ padding: '8px', borderRight: '1px solid #F1F5F9' }}>{f.conductor || '—'}</td>
                        <td
                          style={{
                            padding: '8px',
                            textAlign: 'center',
                            fontFamily: 'monospace',
                            fontWeight: 700,
                            borderRight: '1px solid #F1F5F9'
                          }}
                        >
                          {f.placa_ventas || '—'}
                        </td>
                        <td
                          style={{
                            padding: '8px',
                            textAlign: 'center',
                            fontFamily: 'monospace',
                            fontWeight: 700,
                            color: f.placa_pvo ? AMARILLO : GRIS,
                            borderRight: '1px solid #F1F5F9'
                          }}
                        >
                          {f.placa_pvo || '—'}
                        </td>
                        <td style={{ padding: '8px', textAlign: 'center', borderRight: '1px solid #F1F5F9' }}>
                          <span
                            style={{
                              background: matchBadge.bg,
                              color: matchBadge.color,
                              padding: '3px 6px',
                              borderRadius: '4px',
                              fontSize: '10px',
                              fontWeight: 700
                            }}
                          >
                            {matchBadge.label}
                          </span>
                        </td>
                        <td
                          style={{
                            padding: '8px',
                            textAlign: 'center',
                            fontFamily: 'monospace',
                            fontSize: '10px',
                            borderRight: '1px solid #F1F5F9'
                          }}
                        >
                          {f.nro_scop || '—'}
                        </td>
                        <td style={{ padding: '8px', textAlign: 'center', borderRight: '1px solid #F1F5F9' }}>
                          <span
                            style={{
                              background: estadoBadge.bg,
                              color: estadoBadge.color,
                              padding: '3px 6px',
                              borderRadius: '4px',
                              fontSize: '10px',
                              fontWeight: 700
                            }}
                          >
                            {estadoBadge.label}
                          </span>
                        </td>
                        <td style={{ padding: '8px', borderRight: '1px solid #F1F5F9' }}>{f.tipo_negocio || '—'}</td>
                        <td
                          style={{
                            padding: '8px',
                            textAlign: 'center',
                            borderRight: '1px solid #F1F5F9'
                          }}
                        >
                          {f.facturador || '—'}
                        </td>
                        <td style={{ padding: '8px', textAlign: 'center', fontSize: '10px' }}>
                          {fmtFecha(f.fecha_registro)}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Paginación footer */}
          <div
            style={{
              padding: '12px 20px',
              background: '#F8FAFC',
              borderTop: '1px solid #E5E7EB',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '12px'
            }}
          >
            <div style={{ color: GRIS }}>
              Mostrando {(pagina - 1) * filasPorPagina + 1} - {Math.min(pagina * filasPorPagina, totalFilas)} de{' '}
              {totalFilas} registros
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <Boton
                variante="outline"
                onClick={() => setPagina(Math.max(1, pagina - 1))}
                disabled={pagina <= 1}
              >
                ◀ Anterior
              </Boton>
              <Boton
                variante="outline"
                onClick={() => setPagina(Math.min(totalPaginas, pagina + 1))}
                disabled={pagina >= totalPaginas}
              >
                Siguiente ▶
              </Boton>
            </div>
          </div>
        </Card>

        {/* Gráficos - 3 columnas */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))',
            gap: '20px',
            marginBottom: '20px'
          }}
        >
          {/* Galonaje por Planta */}
          <Card
            style={{
              padding: '20px',
              boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
              border: '1px solid #E5E7EB'
            }}
          >
            <h4 style={{ margin: '0 0 16px', color: AZUL, fontSize: '14px', fontWeight: 800 }}>
              🏭 Galonaje por Planta
            </h4>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={datosPlanta} layout="vertical" margin={{ left: 80 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis
                  type="category"
                  dataKey="planta"
                  tick={{ fontSize: 10 }}
                  width={80}
                />
                <Tooltip formatter={(v) => fmtGLS(v) + ' gls'} />
                <Bar dataKey="galonaje" fill={AZUL} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>

          {/* Distribución por Producto */}
          <Card
            style={{
              padding: '20px',
              boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
              border: '1px solid #E5E7EB'
            }}
          >
            <h4 style={{ margin: '0 0 16px', color: AZUL, fontSize: '14px', fontWeight: 800 }}>
              ⛽ Distribución por Producto
            </h4>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={datosProducto}
                  dataKey="galonaje"
                  nameKey="producto"
                  cx="50%"
                  cy="50%"
                  outerRadius={90}
                  label={({ producto, porcentaje }) => `${producto}: ${porcentaje}%`}
                  labelLine={true}
                >
                  {datosProducto.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={COLORES_PASTEL[index % COLORES_PASTEL.length]}
                    />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => fmtGLS(v) + ' gls'} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </Card>

          {/* Top 5 Asesores */}
          <Card
            style={{
              padding: '20px',
              boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
              border: '1px solid #E5E7EB'
            }}
          >
            <h4 style={{ margin: '0 0 16px', color: AZUL, fontSize: '14px', fontWeight: 800 }}>
              👤 Top 5 Asesores
            </h4>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={datosAsesor}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis
                  dataKey="asesor"
                  tick={{ fontSize: 10 }}
                  angle={-20}
                  textAnchor="end"
                  height={60}
                />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => fmtGLS(v) + ' gls'} />
                <Bar dataKey="galonaje" fill={VERDE} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </div>

        {/* Gráfico Estado SCOP */}
        <Card
          style={{
            padding: '20px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
            border: '1px solid #E5E7EB'
          }}
        >
          <h4 style={{ margin: '0 0 16px', color: AZUL, fontSize: '14px', fontWeight: 800 }}>
            📦 Distribución por Estado SCOP
          </h4>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={datosEstado}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis dataKey="estado" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v) => v + ' operaciones'} />
              <Legend />
              <Bar dataKey="cantidad" name="Operaciones" radius={[4, 4, 0, 0]}>
                {datosEstado.map((entry, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={
                      entry.estado === 'VENDIDA'
                        ? VERDE
                        : entry.estado === 'CERRADA'
                        ? AMARILLO
                        : entry.estado === 'SOLICITADA'
                        ? AZUL
                        : entry.estado === 'ANULADA'
                        ? ROJO
                        : GRIS
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>

      {/* Animación CSS */}
      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
      `}</style>
    </div>
  )
}
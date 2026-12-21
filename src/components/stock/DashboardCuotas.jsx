// src/components/stock/DashboardCuotas.jsx
import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { supabase } from '../../supabase'
import toast from 'react-hot-toast'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line
} from 'recharts'
import { Card, Boton } from '../ui'
import { fmtGLS } from '../../utils/stock'

// ── Paleta de colores ─────────────────────────────────────────────
const AZUL = '#0033A0'
const AZUL_MEDIO = '#0057D8'
const CYAN = '#00AEEF'
const VERDE = '#166534'
const VERDE_CLARO = '#22C55E'
const ROJO = '#DC2626'
const AMARILLO = '#D97706'
const GRIS = '#6b7280'
const GRIS_CLARO = '#F1F5F9'

const COLORES_PASTEL = ['#0033A0', '#0057D8', '#00AEEF', '#166534', '#D97706', '#DC2626', '#6b7280', '#8B5CF6']

// ── Utilidades ────────────────────────────────────────────────────
const fmtMoneda = (n) =>
  new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN', maximumFractionDigits: 0 }).format(Number(n || 0))

const fmtFecha = (d) => {
  if (!d) return '—'
  const fecha = new Date(d)
  const dd = String(fecha.getDate()).padStart(2, '0')
  const mm = String(fecha.getMonth() + 1).padStart(2, '0')
  const yy = String(fecha.getFullYear()).slice(2)
  return `${dd}/${mm}/${yy}`
}

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
]

// ── Semáforo de riesgo ────────────────────────────────────────────
const getSemáforo = (porcentaje) => {
  if (porcentaje >= 90) return { label: '✅ OK', color: VERDE, bg: '#DCFCE7', estado: 'ok' }
  if (porcentaje >= 70) return { label: '⚠️ Atención', color: AMARILLO, bg: '#FEF3C7', estado: 'atencion' }
  return { label: '🔴 Riesgo', color: ROJO, bg: '#FEE2E2', estado: 'riesgo' }
}

export default function DashboardCuotas({ rol, permisos, onVolver }) {
  // ── Estado de datos ─────────────────────────────────────────────
  const [filas, setFilas] = useState([])
  const [kpis, setKpis] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [ultimaActualizacion, setUltimaActualizacion] = useState(null)

  // ── Filtros ─────────────────────────────────────────────────────
  const hoy = new Date()
  const [mes, setMes] = useState(String(hoy.getMonth() + 1).padStart(2, '0'))
  const [anio, setAnio] = useState(String(hoy.getFullYear()))
  const [filtroPlanta, setFiltroPlanta] = useState('')
  const [filtroAsesor, setFiltroAsesor] = useState('')
  const [filtroEstado, setFiltroEstado] = useState('') // ok | atencion | riesgo | todos
  const [busqueda, setBusqueda] = useState('')

  // ── Paginación y ordenamiento ───────────────────────────────────
  const [pagina, setPagina] = useState(1)
  const [filasPorPagina, setFilasPorPagina] = useState(25)
  const [ordenCampo, setOrdenCampo] = useState('porcentaje')
  const [ordenDir, setOrdenDir] = useState('asc')

  // ── Carga de datos ──────────────────────────────────────────────
  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      // 1. Obtener cuotas del mes/año
      const { data: cuotasData, error: cuotasError } = await supabase
        .from('cuotas')
        .select(`
          id,
          galonaje,
          plantas ( codigo, nombre ),
          cuotas_asesor:asesores ( id, nombre, usuario:usuarios ( nombre_completo ) )
        `)
        .eq('mes', parseInt(mes))
        .eq('anio', parseInt(anio))

      if (cuotasError) throw cuotasError

      // 2. Obtener ventas del mes/año (usando la vista existente)
      const desde = `${anio}-${mes}-01`
      const ultimoDia = new Date(anio, mes, 0).getDate()
      const hasta = `${anio}-${mes}-${String(ultimoDia).padStart(2, '0')}`

      const { data: ventasData, error: ventasError } = await supabase
        .from('vw_dashboard_ventas_detalle')
        .select('*')
        .gte('fecha_registro', `${desde}T00:00:00`)
        .lte('fecha_registro', `${hasta}T23:59:59`)

      if (ventasError) throw ventasError

      // 3. Consolidar por planta + asesor
      const mapaCuotas = {}
      (cuotasData || []).forEach(c => {
        const key = `${c.plantas?.codigo || '—'}|${c.cuotas_asesor?.usuario?.nombre_completo || c.cuotas_asesor?.nombre || '—'}`
        mapaCuotas[key] = {
          planta: c.plantas?.nombre || c.plantas?.codigo || '—',
          planta_codigo: c.plantas?.codigo || '—',
          asesor: c.cuotas_asesor?.usuario?.nombre_completo || c.cuotas_asesor?.nombre || '—',
          cuota: Number(c.galonaje || 0)
        }
      })

      const mapaVentas = {}
      (ventasData || []).forEach(v => {
        const key = `${v.planta || '—'}|${v.asesor || '—'}`
        if (!mapaVentas[key]) mapaVentas[key] = { planta: v.planta, asesor: v.asesor, venta: 0, operaciones: 0 }
        mapaVentas[key].venta += Number(v.galonaje || 0)
        mapaVentas[key].operaciones += 1
      })

      // 4. Unir cuotas + ventas
      const todasLasClaves = new Set([...Object.keys(mapaCuotas), ...Object.keys(mapaVentas)])
      const filasConsolidadas = Array.from(todasLasClaves).map(key => {
        const c = mapaCuotas[key] || { planta: '—', planta_codigo: '—', asesor: '—', cuota: 0 }
        const v = mapaVentas[key] || { planta: c.planta, asesor: c.asesor, venta: 0, operaciones: 0 }
        const porcentaje = c.cuota > 0 ? (v.venta / c.cuota) * 100 : 0
        const diferencia = v.venta - c.cuota
        const semaforo = getSemáforo(porcentaje)
        return {
          id: key,
          planta: c.planta,
          planta_codigo: c.planta_codigo,
          asesor: c.asesor,
          cuota: c.cuota,
          venta: v.venta,
          operaciones: v.operaciones,
          diferencia,
          porcentaje: Math.round(porcentaje * 10) / 10,
          estado: semaforo.estado,
          semaforo_label: semaforo.label,
          semaforo_color: semaforo.color,
          semaforo_bg: semaforo.bg
        }
      })

      setFilas(filasConsolidadas)
      setUltimaActualizacion(new Date())
      setPagina(1)
    } catch (e) {
      console.error('Error cargando DashboardCuotas:', e)
      toast.error('Error: ' + e.message)
    } finally {
      setCargando(false)
    }
  }, [mes, anio])

  useEffect(() => { cargar() }, [cargar])

  // ── KPIs calculados ─────────────────────────────────────────────
  const kpisCalculados = useMemo(() => {
    const totalCuota = filas.reduce((a, f) => a + f.cuota, 0)
    const totalVenta = filas.reduce((a, f) => a + f.venta, 0)
    const cumplimiento = totalCuota > 0 ? (totalVenta / totalCuota) * 100 : 0
    const ok = filas.filter(f => f.estado === 'ok').length
    const atencion = filas.filter(f => f.estado === 'atencion').length
    const riesgo = filas.filter(f => f.estado === 'riesgo').length
    const asesores = new Set(filas.map(f => f.asesor)).size
    return {
      total_cuota: totalCuota,
      total_venta: totalVenta,
      cumplimiento: Math.round(cumplimiento * 10) / 10,
      ok, atencion, riesgo,
      total: filas.length,
      asesores
    }
  }, [filas])

  // ── Datos para gráficos ─────────────────────────────────────────
  const porPlanta = useMemo(() => {
    const mapa = {}
    filas.forEach(f => {
      if (!mapa[f.planta]) mapa[f.planta] = { planta: f.planta, cuota: 0, venta: 0 }
      mapa[f.planta].cuota += f.cuota
      mapa[f.planta].venta += f.venta
    })
    return Object.values(mapa)
      .map(p => ({ ...p, porcentaje: p.cuota > 0 ? Math.round((p.venta / p.cuota) * 100) : 0 }))
      .sort((a, b) => b.venta - a.venta)
  }, [filas])

  const distribucionRiesgo = useMemo(() => [
    { name: 'OK (≥90%)', value: kpisCalculados.ok, color: VERDE },
    { name: 'Atención (70-89%)', value: kpisCalculados.atencion, color: AMARILLO },
    { name: 'Riesgo (<70%)', value: kpisCalculados.riesgo, color: ROJO }
  ], [kpisCalculados])

  const topAsesores = useMemo(() => {
    const mapa = {}
    filas.forEach(f => {
      if (!mapa[f.asesor]) mapa[f.asesor] = { asesor: f.asesor, cuota: 0, venta: 0 }
      mapa[f.asesor].cuota += f.cuota
      mapa[f.asesor].venta += f.venta
    })
    return Object.values(mapa)
      .map(a => ({ ...a, porcentaje: a.cuota > 0 ? Math.round((a.venta / a.cuota) * 100) : 0 }))
      .sort((a, b) => b.venta - a.venta)
      .slice(0, 10)
  }, [filas])

  // ── Filtrado ────────────────────────────────────────────────────
  const filasFiltradas = useMemo(() => {
    let resultado = filas
    if (filtroPlanta) resultado = resultado.filter(f => f.planta === filtroPlanta)
    if (filtroAsesor) resultado = resultado.filter(f => f.asesor === filtroAsesor)
    if (filtroEstado && filtroEstado !== 'todos') resultado = resultado.filter(f => f.estado === filtroEstado)
    if (busqueda) {
      const b = busqueda.toLowerCase()
      resultado = resultado.filter(f =>
        f.planta.toLowerCase().includes(b) ||
        f.asesor.toLowerCase().includes(b)
      )
    }
    return resultado
  }, [filas, filtroPlanta, filtroAsesor, filtroEstado, busqueda])

  // ── Ordenamiento y paginación ───────────────────────────────────
  const filasOrdenadas = useMemo(() => {
    return [...filasFiltradas].sort((a, b) => {
      const valA = a[ordenCampo]
      const valB = b[ordenCampo]
      if (valA === valB) return 0
      if (valA === null || valA === undefined) return 1
      if (valB === null || valB === undefined) return -1
      const cmp = typeof valA === 'number' ? valA - valB : String(valA).localeCompare(String(valB))
      return ordenDir === 'asc' ? cmp : -cmp
    })
  }, [filasFiltradas, ordenCampo, ordenDir])

  const totalFilas = filasOrdenadas.length
  const totalPaginas = Math.ceil(totalFilas / filasPorPagina) || 1
  const filasPaginadas = filasOrdenadas.slice((pagina - 1) * filasPorPagina, pagina * filasPorPagina)

  const handleOrden = (campo) => {
    if (ordenCampo === campo) {
      setOrdenDir(ordenDir === 'asc' ? 'desc' : 'asc')
    } else {
      setOrdenCampo(campo)
      setOrdenDir('asc')
    }
  }

  const getIconoOrden = (campo) => {
    if (ordenCampo !== campo) return ' ⇅'
    return ordenDir === 'asc' ? ' ↑' : ' ↓'
  }

  // ── KPI Card ────────────────────────────────────────────────────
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

  if (cargando) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: GRIS, minHeight: '100vh', background: GRIS_CLARO }}>
        <div style={{ fontSize: '48px', marginBottom: '16px' }}>📈</div>
        <div style={{ fontSize: '16px', fontWeight: 600 }}>Cargando Cuotas vs. Ventas…</div>
      </div>
    )
  }

  // ── Opciones dinámicas de filtros ───────────────────────────────
  const plantasDisponibles = [...new Set(filas.map(f => f.planta).filter(Boolean))].sort()
  const asesoresDisponibles = [...new Set(filas.map(f => f.asesor).filter(Boolean))].sort()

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
          }}>📈</div>
          <div>
            <h1 style={{ margin: 0, color: 'white', fontSize: '22px', fontWeight: 900, letterSpacing: '0.5px' }}>
              CUOTAS VS. VENTAS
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

      {/* ═══ CONTENIDO PRINCIPAL ═══ */}
      <div style={{ padding: '20px 40px', maxWidth: '1800px', margin: '0 auto' }}>
        {/* ── Filtros superiores ── */}
        <Card style={{ padding: '16px', marginBottom: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px', alignItems: 'end' }}>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>📅 Mes</label>
              <select value={mes} onChange={(e) => setMes(e.target.value)}
                style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }}>
                {MESES.map((m, i) => <option key={i + 1} value={String(i + 1).padStart(2, '0')}>{m}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>📅 Año</label>
              <select value={anio} onChange={(e) => setAnio(e.target.value)}
                style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }}>
                {[2024, 2025, 2026, 2027].map(y => <option key={y} value={String(y)}>{y}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>🏭 Planta</label>
              <select value={filtroPlanta} onChange={(e) => setFiltroPlanta(e.target.value)}
                style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }}>
                <option value="">Todas</option>
                {plantasDisponibles.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>👤 Asesor</label>
              <select value={filtroAsesor} onChange={(e) => setFiltroAsesor(e.target.value)}
                style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }}>
                <option value="">Todos</option>
                {asesoresDisponibles.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>🚦 Semáforo</label>
              <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}
                style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }}>
                <option value="">Todos</option>
                <option value="ok">✅ OK (≥90%)</option>
                <option value="atencion">⚠️ Atención (70-89%)</option>
                <option value="riesgo">🔴 Riesgo (&lt;70%)</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>🔍 Buscar</label>
              <input type="text" value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Planta / Asesor..."
                style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }} />
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <Boton variante="outline" onClick={cargar} style={{ flex: 1 }}>🔄 Actualizar</Boton>
              <Boton variante="primary" onClick={() => {
                const csv = [
                  'Planta,Asesor,Cuota (gls),Venta (gls),Diferencia,% Cumplimiento,Estado',
                  ...filasOrdenadas.map(f => `${f.planta},${f.asesor},${f.cuota},${f.venta},${f.diferencia},${f.porcentaje}%,${f.semaforo_label}`)
                ].join('\n')
                const blob = new Blob(['\ufeff' + csv], { type: 'text/csv' })
                const a = document.createElement('a')
                a.href = URL.createObjectURL(blob)
                a.download = `cuotas_vs_ventas_${anio}-${mes}.csv`
                a.click()
                toast.success('CSV exportado')
              }}>📥 CSV</Boton>
            </div>
          </div>
        </Card>

        {/* ── KPIs ── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginBottom: '16px' }}>
          {kpiCard('TOTAL CUOTAS', fmtGLS(kpisCalculados.total_cuota), `${kpisCalculados.total} registros`, AZUL, '🎯')}
          {kpiCard('TOTAL VENTAS', fmtGLS(kpisCalculados.total_venta), `${kpisCalculados.asesores} asesores`, CYAN, '⛽')}
          {kpiCard('CUMPLIMIENTO', `${kpisCalculados.cumplimiento}%`,
            kpisCalculados.cumplimiento >= 90 ? '🟢 Meta alcanzada' :
            kpisCalculados.cumplimiento >= 70 ? '🟡 En proceso' : '🔴 Bajo objetivo',
            kpisCalculados.cumplimiento >= 90 ? VERDE : kpisCalculados.cumplimiento >= 70 ? AMARILLO : ROJO, '📊')}
          {kpiCard('✅ OK', kpisCalculados.ok, `≥ 90% cumplimiento`, VERDE, '🟢')}
          {kpiCard('⚠️ ATENCIÓN', kpisCalculados.atencion, `70-89% cumplimiento`, AMARILLO, '🟡')}
          {kpiCard('🔴 RIESGO', kpisCalculados.riesgo, `< 70% cumplimiento`, ROJO, '🔴')}
        </div>

        {/* ── Gráficos ── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px', marginBottom: '16px' }}>
          <Card style={{ padding: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
            <h4 style={{ margin: '0 0 12px', color: AZUL, fontSize: '13px', fontWeight: 800 }}>🏭 Cumplimiento por Planta</h4>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={porPlanta} layout="vertical" margin={{ left: 80 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="planta" tick={{ fontSize: 10 }} width={80} />
                <Tooltip formatter={(v) => fmtGLS(v) + ' gls'} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="cuota" fill={AZUL} name="Cuota" radius={[0, 4, 4, 0]} />
                <Bar dataKey="venta" fill={CYAN} name="Venta" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>

          <Card style={{ padding: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
            <h4 style={{ margin: '0 0 12px', color: AZUL, fontSize: '13px', fontWeight: 800 }}>🚦 Distribución de Riesgo</h4>
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={distribucionRiesgo} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90}
                  label={({ name, value }) => `${name}: ${value}`} labelLine={false}>
                  {distribucionRiesgo.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(v, name) => [`${v} asesores`, name]} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </Card>

          <Card style={{ padding: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
            <h4 style={{ margin: '0 0 12px', color: AZUL, fontSize: '13px', fontWeight: 800 }}>👤 Top 10 Asesores (Venta)</h4>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={topAsesores}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="asesor" tick={{ fontSize: 9 }} angle={-25} textAnchor="end" height={70} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => fmtGLS(v) + ' gls'} />
                <Bar dataKey="venta" fill={VERDE} name="Venta" radius={[4, 4, 0, 0]} />
                <Bar dataKey="cuota" fill={GRIS} name="Cuota" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </div>

        {/* ── Tabla detalle ── */}
        <Card style={{ padding: 0, overflow: 'hidden', marginBottom: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', border: '1px solid #E5E7EB' }}>
          <div style={{ padding: '12px 20px', background: `linear-gradient(90deg, ${AZUL} 0%, ${AZUL_MEDIO} 100%)`, color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 800 }}>📋 Detalle - Cuotas vs. Ventas ({MESES[parseInt(mes) - 1]} {anio})</h4>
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
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', tableLayout: 'fixed', minWidth: '1200px' }}>
              <thead style={{ background: '#F8FAFC', borderBottom: '2px solid #E5E7EB', position: 'sticky', top: 0, zIndex: 10 }}>
                <tr>
                  {[
                    { campo: 'planta', label: 'Planta', align: 'left', width: '15%' },
                    { campo: 'asesor', label: 'Asesor', align: 'left', width: '20%' },
                    { campo: 'cuota', label: 'Cuota (gls)', align: 'right', width: '12%' },
                    { campo: 'venta', label: 'Venta (gls)', align: 'right', width: '12%' },
                    { campo: 'diferencia', label: 'Diferencia', align: 'right', width: '12%' },
                    { campo: 'porcentaje', label: '% Cumpl.', align: 'center', width: '10%' },
                    { campo: 'semaforo_label', label: 'Estado', align: 'center', width: '12%' }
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
                  <tr><td colSpan={7} style={{ padding: '40px', textAlign: 'center', color: GRIS }}>Sin registros para los filtros seleccionados</td></tr>
                ) : (
                  filasPaginadas.map((f, i) => (
                    <tr key={f.id || i} style={{
                      borderBottom: '1px solid #F1F5F9',
                      background: i % 2 ? '#FAFBFC' : 'white',
                      transition: 'background 0.2s'
                    }}>
                      <td style={{ padding: '8px', fontWeight: 700, borderRight: '1px solid #F1F5F9' }}>{f.planta}</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #F1F5F9' }}>{f.asesor}</td>
                      <td style={{ padding: '8px', textAlign: 'right', borderRight: '1px solid #F1F5F9' }}>{fmtGLS(f.cuota)}</td>
                      <td style={{ padding: '8px', textAlign: 'right', fontWeight: 700, color: AZUL, borderRight: '1px solid #F1F5F9' }}>{fmtGLS(f.venta)}</td>
                      <td style={{ padding: '8px', textAlign: 'right', color: f.diferencia >= 0 ? VERDE : ROJO, fontWeight: 700, borderRight: '1px solid #F1F5F9' }}>
                        {f.diferencia >= 0 ? '+' : ''}{fmtGLS(f.diferencia)}
                      </td>
                      <td style={{ padding: '8px', textAlign: 'center', fontWeight: 800, borderRight: '1px solid #F1F5F9', color: f.porcentaje >= 90 ? VERDE : f.porcentaje >= 70 ? AMARILLO : ROJO }}>
                        {f.porcentaje}%
                      </td>
                      <td style={{ padding: '8px', textAlign: 'center' }}>
                        <span style={{ background: f.semaforo_bg, color: f.semaforo_color, padding: '4px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: 700, whiteSpace: 'nowrap' }}>
                          {f.semaforo_label}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {filasPaginadas.length > 0 && (
                <tfoot>
                  <tr style={{ background: AZUL, color: 'white', fontWeight: 800 }}>
                    <td colSpan={2} style={{ padding: '10px 8px', textAlign: 'right' }}>TOTAL</td>
                    <td style={{ padding: '10px 8px', textAlign: 'right' }}>{fmtGLS(filasPaginadas.reduce((a, f) => a + f.cuota, 0))}</td>
                    <td style={{ padding: '10px 8px', textAlign: 'right' }}>{fmtGLS(filasPaginadas.reduce((a, f) => a + f.venta, 0))}</td>
                    <td style={{ padding: '10px 8px', textAlign: 'right' }}>
                      {fmtGLS(filasPaginadas.reduce((a, f) => a + f.diferencia, 0))}
                    </td>
                    <td colSpan={2} style={{ padding: '10px 8px', fontSize: '11px', textAlign: 'center' }}>
                      {filasPaginadas.length} filas · {new Set(filasPaginadas.map(f => f.asesor)).size} asesores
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

      <style>{`@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }`}</style>
    </div>
  )
}
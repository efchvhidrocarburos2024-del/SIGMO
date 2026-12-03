import { useState, useEffect } from 'react'
import { supabase } from '../supabase'
import toast from 'react-hot-toast'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { PageHeader, Card, Select, Input, Tabla, Spinner, Boton } from './ui'

const AZUL = '#0033A0'
const AZUL_PROFUNDO = '#001B5E'
const AZUL_MEDIO = '#0057D8'
const CYAN = '#00AEEF'
const GRIS = '#6B7280'
const VERDE = '#16A34A'
const ROJO = '#DC2626'
const AMBAR = '#D97706'

const ROLES_GLOBALES_DASH = ['admin_sistema', 'analista_operaciones', 'jefe_operaciones', 'jefe_proyecto', 'auditor']

const COLORES_ESTADO = {
  DISPONIBLE: '#16A34A', ASIGNADO: '#2563EB',
  EN_MAL_ESTADO: '#B45309', ROTO_EN_USO: '#DC2626', BAJA: '#6B7280'
}

const TARJETAS_ACTIVIDAD = [
  { key: 'viajes_registrados', label: 'Viajes Registrados', icono: '🚚', goodUp: true, nav: { pantalla: 'visualizar_viajes', estado: 'TODOS' } },
  { key: 'viajes_anulados', label: 'Viajes Anulados', icono: '🚫', goodUp: false, nav: { pantalla: 'visualizar_viajes', estado: 'ANULADA' } },
  { key: 'precintos_asignados', label: 'Precintos Asignados', icono: '🔒', goodUp: true, nav: { pantalla: 'precintos', estado: 'ASIGNADO' } },
  { key: 'precintos_liberados', label: 'Precintos Liberados', icono: '🔓', goodUp: null, nav: { pantalla: 'visualizar_viajes', estado: 'ANULADA' } },
  { key: 'precintos_rotos', label: 'Roturas', icono: '💥', goodUp: false, nav: { pantalla: 'precintos', estado: 'ROTO_EN_USO' } },
  { key: 'precintos_degradados', label: 'Degradados / Baja', icono: '⚠️', goodUp: false, nav: null },
]

const LABEL_PERIODO = {
  todo: 'Todo el histórico',
  este_mes: 'Este mes',
  mes_pasado: 'Mes pasado',
  ultimos_30_dias: 'Últimos 30 días',
  este_ano: 'Este año'
}

const aFechaLocal = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const obtenerRangos = (tipo) => {
  const ahora = new Date()
  let inicio = null, fin = null, prevInicio = null, prevFin = null

  if (tipo === 'este_mes') {
    inicio = new Date(ahora.getFullYear(), ahora.getMonth(), 1); fin = ahora
    prevInicio = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1)
    prevFin = new Date(ahora.getFullYear(), ahora.getMonth(), 0, 23, 59, 59)
  } else if (tipo === 'mes_pasado') {
    inicio = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1)
    fin = new Date(ahora.getFullYear(), ahora.getMonth(), 0, 23, 59, 59)
    prevInicio = new Date(ahora.getFullYear(), ahora.getMonth() - 2, 1)
    prevFin = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 0, 23, 59, 59)
  } else if (tipo === 'ultimos_30_dias') {
    inicio = new Date(ahora); inicio.setDate(inicio.getDate() - 30); fin = ahora
    prevInicio = new Date(ahora); prevInicio.setDate(prevInicio.getDate() - 60)
    prevFin = new Date(ahora); prevFin.setDate(prevFin.getDate() - 30)
  } else if (tipo === 'este_ano') {
    inicio = new Date(ahora.getFullYear(), 0, 1); fin = ahora
    prevInicio = new Date(ahora.getFullYear() - 1, 0, 1)
    prevFin = new Date(ahora.getFullYear() - 1, 11, 31, 23, 59, 59)
  }

  const iso = (d) => (d ? d.toISOString() : null)
  return {
    inicio: iso(inicio), fin: iso(fin),
    prevInicio: iso(prevInicio), prevFin: iso(prevFin),
    inicioDia: inicio ? aFechaLocal(inicio) : '',
    finDia: fin ? aFechaLocal(fin) : ''
  }
}

const formatearFecha = (iso) =>
  new Date(iso).toLocaleString('es-PE', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false
  })

const formatearUSD = (v) =>
  Number(v || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export default function Dashboard({ rol = '', setPantalla }) {
  const [cargandoPerfil, setCargandoPerfil] = useState(true)
  const [plantas, setPlantas] = useState([])
  const [filtroPlanta, setFiltroPlanta] = useState('')
  const [plantaBloqueada, setPlantaBloqueada] = useState(null)
  const [filtroFecha, setFiltroFecha] = useState('todo')

  // Parámetros vivos del tablero
  const [leadTime, setLeadTime] = useState(15)
  const [diasHistorial, setDiasHistorial] = useState(90)
  const [conIGV, setConIGV] = useState(true)
  const [mostrarAlertas, setMostrarAlertas] = useState(true)

  const [inventario, setInventario] = useState(null)
  const [actividad, setActividad] = useState(null)
  const [actividadPrev, setActividadPrev] = useState(null)
  const [historial, setHistorial] = useState([])
  const [alertas, setAlertas] = useState([])

  const [cargandoInv, setCargandoInv] = useState(true)
  const [cargandoAct, setCargandoAct] = useState(true)
  const [cargandoHist, setCargandoHist] = useState(true)
  const [exportandoPDF, setExportandoPDF] = useState(false)
  const [tick, setTick] = useState(0)

  const cualquierCarga = cargandoInv || cargandoAct || cargandoHist

  const navegarConFiltro = (destino, clave, payload) => {
    if (!setPantalla) return
    if (payload) sessionStorage.setItem(clave, JSON.stringify(payload))
    setPantalla(destino)
  }

  const resetearTablero = () => {
    setFiltroPlanta(plantaBloqueada ? plantaBloqueada.id : '')
    setFiltroFecha('todo')
    setLeadTime(15)
    setDiasHistorial(90)
    setConIGV(true)
    setMostrarAlertas(true)
    setTick(t => t + 1)
  }

  useEffect(() => {
    async function cargarPerfil() {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (user) {
          const { data } = await supabase
            .from('usuarios')
            .select('id_planta, plantas ( nombre )')
            .eq('id_usuario', user.id)
            .single()
          if (data && !ROLES_GLOBALES_DASH.includes(rol) && data.id_planta) {
            setPlantaBloqueada({ id: data.id_planta, nombre: data.plantas?.nombre || 'Mi planta' })
            setFiltroPlanta(data.id_planta)
          }
        }
      } catch (err) {
        console.error('Error cargando perfil:', err)
      } finally {
        setCargandoPerfil(false)
      }
    }
    cargarPerfil()
  }, [rol])

  useEffect(() => {
    async function cargarPlantas() {
      const { data } = await supabase.from('plantas').select('id_planta, nombre').order('nombre')
      if (data) setPlantas(data)
    }
    cargarPlantas()
  }, [])

  useEffect(() => {
    if (cargandoPerfil) return
    async function cargarInventario() {
      setCargandoInv(true)
      try {
        const { data, error } = await supabase.rpc('fn_dashboard_inventario', {
          p_id_planta: filtroPlanta || null
        })
        if (error) throw error
        setInventario(data)
      } catch (e) {
        console.error('Error cargando inventario:', e)
        toast.error('Error al cargar inventario: ' + e.message)
        setInventario(null)
      } finally {
        setCargandoInv(false)
      }
    }
    cargarInventario()
  }, [filtroPlanta, tick, cargandoPerfil])

  useEffect(() => {
    if (cargandoPerfil) return
    async function cargarActividad() {
      setCargandoAct(true)
      try {
        const r = obtenerRangos(filtroFecha)
        const { data, error } = await supabase.rpc('fn_dashboard_actividad', {
          p_id_planta: filtroPlanta || null,
          p_desde: r.inicio,
          p_hasta: r.fin
        })
        if (error) throw error
        setActividad(data)

        if (r.prevInicio) {
          const { data: prev, error: e2 } = await supabase.rpc('fn_dashboard_actividad', {
            p_id_planta: filtroPlanta || null,
            p_desde: r.prevInicio,
            p_hasta: r.prevFin
          })
          setActividadPrev(e2 ? null : prev)
        } else {
          setActividadPrev(null)
        }
      } catch (e) {
        console.error('Error cargando actividad:', e)
        toast.error('Error al cargar actividad: ' + e.message)
        setActividad(null); setActividadPrev(null)
      } finally {
        setCargandoAct(false)
      }
    }
    cargarActividad()
  }, [filtroPlanta, filtroFecha, tick, cargandoPerfil])

  useEffect(() => {
    if (cargandoPerfil) return
    async function cargarAlertas() {
      try {
        const { data, error } = await supabase.rpc('fn_dashboard_alertas_reposicion', {
          p_id_planta: filtroPlanta || null,
          p_lead_time: Math.max(1, Number(leadTime) || 15),
          p_dias_historial: Math.max(1, Number(diasHistorial) || 90)
        })
        if (error) throw error
        setAlertas(Array.isArray(data) ? data : [])
      } catch (e) {
        console.error('Error cargando alertas:', e)
        setAlertas([])
      }
    }
    cargarAlertas()
  }, [filtroPlanta, leadTime, diasHistorial, tick, cargandoPerfil])

  useEffect(() => {
    if (cargandoPerfil) return
    async function cargarHistorial() {
      setCargandoHist(true)
      try {
        const r = obtenerRangos(filtroFecha)
        let query = supabase
          .from('precintos_historial')
          .select('id_historial, estado_anterior, estado_nuevo, accion_realizada, fecha, precintos ( correlativo )')
          .order('fecha', { ascending: false })
          .limit(15)

        if (filtroPlanta) query = query.eq('precintos.id_planta', filtroPlanta)
        if (r.inicio) query = query.gte('fecha', r.inicio)
        if (r.fin) query = query.lte('fecha', r.fin)

        const { data, error } = await query
        if (error) throw error
        setHistorial(data || [])
      } catch (e) {
        console.error('Error cargando historial:', e)
        setHistorial([])
      } finally {
        setCargandoHist(false)
      }
    }
    cargarHistorial()
  }, [filtroPlanta, filtroFecha, tick, cargandoPerfil])

  const conteos = inventario ? {
    DISPONIBLE: inventario.disponible || 0,
    ASIGNADO: inventario.asignado || 0,
    EN_MAL_ESTADO: inventario.en_mal_estado || 0,
    ROTO_EN_USO: inventario.roto_en_uso || 0,
    BAJA: inventario.baja || 0,
  } : null

  const datosTorta = conteos
    ? Object.entries(conteos).map(([name, value]) => ({ name, value })).filter(i => i.value > 0)
    : []

  const datosPlantas = inventario?.por_planta || []
  const alertasActivas = alertas.filter(a => a.nivel !== 'OK')
  const nombrePlantaFiltro = filtroPlanta
    ? (plantas.find(p => p.id_planta === filtroPlanta)?.nombre || 'Planta')
    : 'Todas las plantas'

  const renderDelta = (key, goodUp) => {
    if (!actividadPrev || !actividad) return null
    const cur = actividad[key] || 0
    const prev = actividadPrev[key] || 0
    if (prev === 0) {
      return <span style={{ fontSize: '11px', color: GRIS }}>— sin base previa</span>
    }
    const pct = Math.round(((cur - prev) / prev) * 100)
    if (pct === 0) return <span style={{ fontSize: '11px', color: GRIS }}>0% vs previo</span>
    const sube = pct > 0
    const color = goodUp === null ? AMBAR : (sube === goodUp ? VERDE : ROJO)
    return (
      <span style={{ fontSize: '11px', color, fontWeight: 'bold' }}>
        {sube ? '▲' : '▼'} {Math.abs(pct)}% vs previo
      </span>
    )
  }

  const clickActividad = (t) => {
    if (!t.nav) return
    if (t.nav.pantalla === 'visualizar_viajes') {
      const r = obtenerRangos(filtroFecha)
      navegarConFiltro('visualizar_viajes', 'sigmo_nav_viajes', {
        estado: t.nav.estado, desde: r.inicioDia, hasta: r.finDia
      })
    } else {
      navegarConFiltro('precintos', 'sigmo_nav_precintos', { estado: t.nav.estado })
    }
  }

  // ✅ One-page PDF gerencial
  const exportarPDF = () => {
    if (!inventario || !actividad) {
      toast.error('Espera a que carguen los datos antes de exportar')
      return
    }
    setExportandoPDF(true)
    try {
      const doc = new jsPDF('landscape', 'pt', 'a4')
      const W = doc.internal.pageSize.getWidth()
      const H = doc.internal.pageSize.getHeight()

      doc.setFillColor(0, 27, 94)
      doc.rect(0, 0, W, 56, 'F')
      doc.setFillColor(0, 174, 239)
      doc.rect(0, 56, W, 3, 'F')
      doc.setTextColor(255, 255, 255)
      doc.setFontSize(16)
      doc.text('PETROAMÉRICA · SIGMO', 40, 24)
      doc.setFontSize(11)
      doc.text('Dashboard Operativo — Gestión de Precintos', 40, 40)
      doc.setFontSize(8)
      doc.setTextColor(210, 230, 255)
      doc.text(
        `Generado: ${new Date().toLocaleString('es-PE')}   |   Planta: ${nombrePlantaFiltro}   |   Periodo: ${LABEL_PERIODO[filtroFecha]}`,
        40, 50
      )

      autoTable(doc, {
        startY: 70,
        head: [['Inventario a hoy', 'Disponibles', 'Asignados', 'Mal estado', 'Roto en uso', 'Baja', `Valor US$ (${conIGV ? 'con' : 'sin'} IGV)`]],
        body: [[
          'Precintos',
          conteos.DISPONIBLE, conteos.ASIGNADO, conteos.EN_MAL_ESTADO, conteos.ROTO_EN_USO, conteos.BAJA,
          formatearUSD(conIGV ? inventario.valor_disponible_con_igv : inventario.valor_disponible_sin_igv)
        ]],
        theme: 'grid',
        styles: { fontSize: 8, cellPadding: 4 },
        headStyles: { fillColor: [0, 51, 160], textColor: 255, fontStyle: 'bold' },
        margin: { left: 40, right: 40 }
      })

      autoTable(doc, {
        startY: doc.lastAutoTable.finalY + 10,
        head: [['Actividad del periodo', 'Viajes reg.', 'Viajes anul.', 'Asignados', 'Liberados', 'Roturas', 'Degradados']],
        body: [[
          LABEL_PERIODO[filtroFecha],
          actividad.viajes_registrados || 0, actividad.viajes_anulados || 0,
          actividad.precintos_asignados || 0, actividad.precintos_liberados || 0,
          actividad.precintos_rotos || 0, actividad.precintos_degradados || 0
        ]],
        theme: 'grid',
        styles: { fontSize: 8, cellPadding: 4 },
        headStyles: { fillColor: [0, 87, 216], textColor: 255, fontStyle: 'bold' },
        margin: { left: 40, right: 40 }
      })

      let y = doc.lastAutoTable.finalY + 10
      if (alertasActivas.length > 0) {
        autoTable(doc, {
          startY: y,
          head: [['Alertas de reposición', 'Planta', 'Stock', 'Punto reposición', 'Consumo/día', 'Nivel']],
          body: alertasActivas.slice(0, 6).map(a => [
            '', a.nombre, a.stock, a.punto, a.promedio_diario, a.nivel
          ]),
          theme: 'grid',
          styles: { fontSize: 8, cellPadding: 4 },
          headStyles: { fillColor: [146, 64, 14], textColor: 255, fontStyle: 'bold' },
          margin: { left: 40, right: 40 }
        })
        y = doc.lastAutoTable.finalY + 10
      }

      autoTable(doc, {
        startY: y,
        head: [['Últimos movimientos', 'Fecha / hora', 'Precinto', 'Cambio de estado', 'Acción']],
        body: historial.slice(0, 8).map(h => [
          '', formatearFecha(h.fecha), h.precintos?.correlativo || '-',
          `${h.estado_anterior || 'NUEVO'} -> ${h.estado_nuevo}`, h.accion_realizada
        ]),
        theme: 'grid',
        styles: { fontSize: 7.5, cellPadding: 3.5 },
        headStyles: { fillColor: [11, 95, 165], textColor: 255, fontStyle: 'bold' },
        margin: { left: 40, right: 40 }
      })

      doc.setFontSize(7)
      doc.setTextColor(120, 120, 120)
      doc.text('Página 1 de 1 — SIGMO · Dashboard Operativo · documento gerencial de una página', 40, H - 16)

      doc.save(`Dashboard_Operativo_${new Date().toISOString().slice(0, 10)}.pdf`)
      toast.success('PDF gerencial de una página generado')
    } catch (e) {
      console.error('Error generando PDF:', e)
      toast.error('Error al generar el PDF: ' + e.message)
    } finally {
      setExportandoPDF(false)
    }
  }

  if (cargandoPerfil) return <Spinner />

  const togglePill = (checked, onChange, label) => (
    <label style={{
      display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700,
      color: checked ? AZUL : GRIS, cursor: 'pointer',
      background: checked ? '#eef6ff' : '#f3f4f6',
      border: `1px solid ${checked ? '#bae6fd' : '#e5e7eb'}`,
      padding: '7px 12px', borderRadius: 16, whiteSpace: 'nowrap'
    }}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ accentColor: AZUL }} />
      {label}
    </label>
  )

  return (
    <div className="page-container" style={{ maxWidth: '1200px' }}>
      <style>{`
        .dash-scroll::-webkit-scrollbar { width: 10px; height: 10px; }
        .dash-scroll::-webkit-scrollbar-track { background: #eef4fb; border-radius: 8px; }
        .dash-scroll::-webkit-scrollbar-thumb { background: #0033A0; border-radius: 8px; border: 2px solid #eef4fb; }
        .dash-scroll::-webkit-scrollbar-thumb:hover { background: #0057D8; }
        .dash-scroll { scrollbar-width: thin; scrollbar-color: #0033A0 #eef4fb; }
      `}</style>

      <PageHeader
        titulo="Dashboard Operativo"
        subtitulo="Panel de control y auditoría · Gestión de Precintos"
      />
      <div style={{
        height: 4, borderRadius: 2, marginBottom: 16,
        background: `linear-gradient(90deg, ${AZUL_PROFUNDO}, ${AZUL}, ${AZUL_MEDIO}, ${CYAN})`
      }} />

      {/* ══════════ BARRA DE CONTROL PERMANENTE ══════════ */}
      <Card>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ minWidth: 180, flex: '1 1 180px' }}>
            <Select
              label="Planta"
              value={filtroPlanta}
              onChange={(e) => setFiltroPlanta(e.target.value)}
              disabled={!!plantaBloqueada}
              placeholder={null}
              options={plantaBloqueada
                ? [{ value: plantaBloqueada.id, label: plantaBloqueada.nombre }]
                : [
                    { value: '', label: 'Todas las plantas' },
                    ...plantas.map(p => ({ value: p.id_planta, label: p.nombre }))
                  ]
              }
            />
          </div>
          <div style={{ minWidth: 170, flex: '1 1 170px' }}>
            <Select
              label="Periodo de actividad"
              value={filtroFecha}
              onChange={(e) => setFiltroFecha(e.target.value)}
              placeholder={null}
              options={[
                { value: 'todo', label: 'Todo el tiempo (Histórico)' },
                { value: 'este_mes', label: 'Este Mes' },
                { value: 'mes_pasado', label: 'Mes Pasado' },
                { value: 'ultimos_30_dias', label: 'Últimos 30 días' },
                { value: 'este_ano', label: 'Este Año' }
              ]}
            />
          </div>
          <div style={{ width: 120 }}>
            <Input
              label="Lead time (días)"
              type="number"
              min="1"
              value={leadTime}
              onChange={(e) => setLeadTime(e.target.value)}
            />
          </div>
          <div style={{ width: 130 }}>
            <Input
              label="Historial (días)"
              type="number"
              min="1"
              value={diasHistorial}
              onChange={(e) => setDiasHistorial(e.target.value)}
            />
          </div>
          {togglePill(conIGV, setConIGV, 'Valor con IGV')}
          {togglePill(mostrarAlertas, setMostrarAlertas, 'Alertas')}
          <Boton variante="secondary" onClick={resetearTablero}>↺ Reset</Boton>
          <Boton variante="secondary" onClick={() => setTick(t => t + 1)} disabled={cualquierCarga}>
            {cualquierCarga ? '⏳' : '🔄'} Actualizar
          </Boton>
          <Boton variante="danger" onClick={exportarPDF} disabled={exportandoPDF || cualquierCarga}>
            {exportandoPDF ? '⏳ Generando…' : '📄 PDF gerencial'}
          </Boton>
        </div>
      </Card>

      {plantaBloqueada && (
        <div style={{
          marginBottom: 16, padding: '10px 14px', borderRadius: 8,
          backgroundColor: '#eef6ff', border: '1px solid #bae6fd',
          color: AZUL, fontSize: 13, fontWeight: 'bold', textAlign: 'center'
        }}>
          🔒 Estás viendo únicamente los datos de tu planta: {plantaBloqueada.nombre}
        </div>
      )}

      {/* ══════════ ALERTAS DE REPOSICIÓN ══════════ */}
      {mostrarAlertas && alertasActivas.length > 0 && (
        <div style={{
          marginBottom: 20, padding: '14px 16px', borderRadius: 10,
          backgroundColor: '#fffbeb', border: '1px solid #fde68a'
        }}>
          <h3 style={{ margin: '0 0 10px 0', fontSize: 14, color: '#92400E' }}>
            ⚠️ Alertas de reposición de precintos
          </h3>
          <div className="dash-scroll" style={{ maxHeight: 200, overflowY: 'auto' }}>
            {alertasActivas.map(a => (
              <div key={a.id_planta} style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                gap: 10, flexWrap: 'wrap', padding: '8px 4px',
                borderBottom: '1px solid #fde68a'
              }}>
                <div style={{ fontSize: 13, color: '#78350F' }}>
                  <strong>{a.nombre}</strong>
                  {' · '}stock <strong>{a.stock}</strong>
                  {' · '}punto de reposición <strong>{a.punto}</strong>
                  {' · '}consumo {a.promedio_diario}/día
                  <span style={{
                    marginLeft: 8, padding: '2px 8px', borderRadius: 10, fontSize: 11, fontWeight: 'bold',
                    backgroundColor: a.nivel === 'CRITICO' ? '#FEE2E2' : '#FEF3C7',
                    color: a.nivel === 'CRITICO' ? ROJO : AMBAR
                  }}>
                    {a.nivel === 'CRITICO' ? '🔴 CRÍTICO' : '🟡 PRECAUCIÓN'}
                  </span>
                </div>
                <Boton
                  variante="secondary"
                  tamano="sm"
                  onClick={() => navegarConFiltro('proyeccion', 'sigmo_nav_proyeccion', { id_planta: a.id_planta })}
                >
                  Ver proyección
                </Boton>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ══════════ BLOQUE A: INVENTARIO HOY ══════════ */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 8, marginBottom: 12 }}>
        <h3 style={{ margin: 0, color: AZUL, fontSize: 16 }}>📦 Inventario a hoy</h3>
        <span style={{ fontSize: 12, color: GRIS }}>Corte actual · clic en una tarjeta para ver el detalle</span>
      </div>

      {cargandoInv ? (
        <Spinner />
      ) : inventario && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 15, marginBottom: 20 }}>
            {Object.entries(conteos).map(([estado, cantidad]) => (
              <div
                key={estado}
                onClick={() => navegarConFiltro('precintos', 'sigmo_nav_precintos', { estado })}
                title={`Ver precintos en estado ${estado.replace(/_/g, ' ')}`}
                style={{
                  backgroundColor: 'var(--white)', padding: 15, borderRadius: 8,
                  boxShadow: '0 2px 4px rgba(0,0,0,0.1)', borderTop: `4px solid ${COLORES_ESTADO[estado]}`,
                  textAlign: 'center', cursor: 'pointer', transition: 'transform 0.15s'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-2px)' }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)' }}
              >
                <h4 style={{ margin: '0 0 10px 0', fontSize: 12, color: 'var(--text-light)' }}>
                  {estado.replace(/_/g, ' ')}
                </h4>
                <span style={{ fontSize: 24, fontWeight: 'bold', color: COLORES_ESTADO[estado] }}>
                  {cantidad}
                </span>
              </div>
            ))}

            <div style={{
              backgroundColor: 'var(--white)', padding: 15, borderRadius: 8,
              boxShadow: '0 2px 4px rgba(0,0,0,0.1)', borderTop: '4px solid #0B5FA5',
              textAlign: 'center', gridColumn: 'span 2'
            }}>
              <h4 style={{ margin: '0 0 8px 0', fontSize: 12, color: 'var(--text-light)' }}>
                VALOR DISPONIBLE (US$)
              </h4>
              <div style={{ fontSize: 20, fontWeight: 'bold', color: AZUL }}>
                {formatearUSD(conIGV ? inventario.valor_disponible_con_igv : inventario.valor_disponible_sin_igv)}
              </div>
              <div style={{ fontSize: 11, color: GRIS, marginTop: 4 }}>
                {conIGV ? 'con IGV' : 'sin IGV'} · total precintos: {inventario.total}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 20, marginBottom: 30, flexWrap: 'wrap' }}>
            {/* Donut con total al centro */}
            <div style={{ flex: '1 1 400px', backgroundColor: 'var(--white)', padding: 20, borderRadius: 8, boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>
              <h3 style={{ marginTop: 0, textAlign: 'center', fontSize: 16, color: 'var(--text-dark)' }}>
                Distribución por Estado
              </h3>
              {datosTorta.length === 0 ? (
                <p style={{ textAlign: 'center', color: 'var(--text-light)' }}>No hay precintos registrados</p>
              ) : (
                <div style={{ position: 'relative', height: 300 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={datosTorta}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={62}
                        outerRadius={95}
                        paddingAngle={2}
                        style={{ cursor: 'pointer' }}
                        onClick={(d) => { if (d && d.name) navegarConFiltro('precintos', 'sigmo_nav_precintos', { estado: d.name }) }}
                        label={({ name, percent }) => `${name.replace(/_/g, ' ')} (${(percent * 100).toFixed(0)}%)`}
                      >
                        {datosTorta.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORES_ESTADO[entry.name]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                  <div style={{
                    position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
                    alignItems: 'center', justifyContent: 'center', pointerEvents: 'none'
                  }}>
                    <span style={{ fontSize: 30, fontWeight: 900, color: AZUL, lineHeight: 1 }}>{inventario.total}</span>
                    <span style={{ fontSize: 11, color: GRIS, marginTop: 4 }}>precintos</span>
                  </div>
                </div>
              )}
            </div>

            {/* Barras: horizontales si hay más de 5 plantas */}
            <div style={{ flex: '1 1 400px', backgroundColor: 'var(--white)', padding: 20, borderRadius: 8, boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>
              <h3 style={{ marginTop: 0, textAlign: 'center', fontSize: 16, color: 'var(--text-dark)' }}>
                Precintos por Planta
              </h3>
              {datosPlantas.length === 0 ? (
                <p style={{ textAlign: 'center', color: 'var(--text-light)' }}>No hay precintos registrados</p>
              ) : (
                <div style={{ height: 300 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    {datosPlantas.length > 5 ? (
                      <BarChart layout="vertical" data={datosPlantas} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                        <YAxis type="category" dataKey="nombre" width={110} tick={{ fontSize: 11 }} />
                        <Tooltip cursor={{ fill: '#f3f4f6' }} />
                        <Bar dataKey="cantidad" fill="#0B5FA5" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    ) : (
                      <BarChart data={datosPlantas} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="nombre" tick={{ fontSize: 12 }} />
                        <YAxis allowDecimals={false} />
                        <Tooltip cursor={{ fill: '#f3f4f6' }} />
                        <Bar dataKey="cantidad" fill="#0B5FA5" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    )}
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* ══════════ BLOQUE B: ACTIVIDAD ══════════ */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
        <h3 style={{ margin: 0, color: AZUL, fontSize: 16 }}>🔄 Actividad del periodo</h3>
        <span style={{ fontSize: 12, color: GRIS }}>
          {filtroFecha === 'todo' ? 'Todo el histórico' : 'Periodo seleccionado · compara vs periodo previo'}
        </span>
      </div>

      {cargandoAct ? (
        <Spinner />
      ) : actividad && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 15, marginBottom: 30 }}>
          {TARJETAS_ACTIVIDAD.map(t => (
            <div
              key={t.key}
              onClick={() => clickActividad(t)}
              title={t.nav ? 'Ver registros de este indicador' : 'Indicador compuesto (sin destino único)'}
              style={{
                backgroundColor: 'var(--white)', padding: 15, borderRadius: 8,
                boxShadow: '0 2px 4px rgba(0,0,0,0.1)', textAlign: 'center',
                cursor: t.nav ? 'pointer' : 'default', transition: 'transform 0.15s'
              }}
              onMouseEnter={(e) => { if (t.nav) e.currentTarget.style.transform = 'translateY(-2px)' }}
              onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)' }}
            >
              <div style={{ fontSize: 22, marginBottom: 6 }}>{t.icono}</div>
              <h4 style={{ margin: '0 0 8px 0', fontSize: 12, color: 'var(--text-light)' }}>
                {t.label.toUpperCase()}
              </h4>
              <div style={{ fontSize: 24, fontWeight: 'bold', color: 'var(--text-dark)', marginBottom: 4 }}>
                {actividad[t.key] || 0}
              </div>
              {renderDelta(t.key, t.goodUp)}
            </div>
          ))}
        </div>
      )}

      {/* ══════════ BITÁCORA ══════════ */}
      <Card titulo="Últimos Movimientos (Bitácora Inmutable)">
        {cargandoHist ? (
          <Spinner />
        ) : (
          <>
            <div className="dash-scroll" style={{ maxHeight: 320, overflowY: 'auto' }}>
              <Tabla
                columnas={['Fecha / Hora', 'Precinto', 'Cambio de Estado', 'Acción']}
                hayDatos={historial.length > 0}
                vacio="No hay movimientos en el periodo seleccionado."
              >
                {historial.map((h) => (
                  <tr
                    key={h.id_historial}
                    onClick={() => h.precintos?.correlativo && navegarConFiltro('precintos', 'sigmo_nav_precintos', { texto: h.precintos.correlativo })}
                    title="Ver este precinto en el inventario"
                    style={{ cursor: 'pointer' }}
                    onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#f0f9ff' }}
                    onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '' }}
                  >
                    <td style={{ color: 'var(--text-light)', whiteSpace: 'nowrap' }}>
                      {formatearFecha(h.fecha)}
                    </td>
                    <td style={{ fontWeight: 'bold' }}>{h.precintos?.correlativo}</td>
                    <td>
                      <span style={{ color: 'var(--text-light)' }}>{h.estado_anterior || 'NUEVO'}</span>
                      <span style={{ margin: '0 5px' }}>➔</span>
                      <span style={{ fontWeight: 'bold', color: COLORES_ESTADO[h.estado_nuevo] || 'var(--text-dark)' }}>
                        {h.estado_nuevo}
                      </span>
                    </td>
                    <td>{h.accion_realizada}</td>
                  </tr>
                ))}
              </Tabla>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, flexWrap: 'wrap', gap: 10 }}>
              <p style={{ fontSize: 12, color: GRIS, margin: 0 }}>
                Mostrando los 15 movimientos más recientes del periodo y planta seleccionados.
              </p>
              <Boton variante="secondary" tamano="sm" onClick={() => setPantalla && setPantalla('bitacora')}>
                Ver bitácora completa →
              </Boton>
            </div>
          </>
        )}
      </Card>
    </div>
  )
}
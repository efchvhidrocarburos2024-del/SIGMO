import { useState, useEffect } from 'react'
import { supabase } from '../supabase'
import toast from 'react-hot-toast'
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { PageHeader, Card, Select, Tabla, Spinner, Boton } from './ui'

const AZUL = '#0033A0'
const GRIS = '#6B7280'
const VERDE = '#16A34A'
const ROJO = '#DC2626'
const AMBAR = '#D97706'

const ROLES_GLOBALES_DASH = ['admin_sistema', 'analista_operaciones', 'jefe_operaciones', 'jefe_proyecto', 'auditor']

// ✅ Estados operativos visibles (DEVUELTO excluido por decisión de negocio: estado muerto en el flujo actual)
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

  const [inventario, setInventario] = useState(null)
  const [actividad, setActividad] = useState(null)
  const [actividadPrev, setActividadPrev] = useState(null)
  const [historial, setHistorial] = useState([])
  const [alertas, setAlertas] = useState([])

  const [cargandoInv, setCargandoInv] = useState(true)
  const [cargandoAct, setCargandoAct] = useState(true)
  const [cargandoHist, setCargandoHist] = useState(true)
  const [tick, setTick] = useState(0)

  const navegarConFiltro = (destino, clave, payload) => {
    if (!setPantalla) return
    if (payload) sessionStorage.setItem(clave, JSON.stringify(payload))
    setPantalla(destino)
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
          p_id_planta: filtroPlanta || null
        })
        if (error) throw error
        setAlertas(Array.isArray(data) ? data : [])
      } catch (e) {
        console.error('Error cargando alertas:', e)
        setAlertas([])
      }
    }
    cargarAlertas()
  }, [filtroPlanta, tick, cargandoPerfil])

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

  // ✅ Solo estados operativos (DEVUELTO excluido)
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

  const renderDelta = (key, goodUp) => {
    if (!actividadPrev || !actividad) return null
    const cur = actividad[key] || 0
    const prev = actividadPrev[key] || 0
    if (prev === 0) {
      return <span style={{ fontSize: '11px', color: GRIS }}>— sin base previa</span>
    }
    const pct = Math.round(((cur - prev) / prev) * 100)
    if (pct === 0) return <span style={{ fontSize: '11px', color: GRIS }}>＝ 0% vs previo</span>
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

  if (cargandoPerfil) return <Spinner />

  return (
    <div className="page-container" style={{ maxWidth: '1200px' }}>
      <PageHeader titulo="Panel de Control y Auditoría">
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <Select
            label={null}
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
          <Select
            label={null}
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
          <Boton variante="secondary" onClick={() => setTick(t => t + 1)}>🔄 Actualizar</Boton>
        </div>
      </PageHeader>

      {plantaBloqueada && (
        <div style={{
          marginBottom: '16px', padding: '10px 14px', borderRadius: '8px',
          backgroundColor: '#eef6ff', border: '1px solid #bae6fd',
          color: AZUL, fontSize: '13px', fontWeight: 'bold', textAlign: 'center'
        }}>
          🔒 Estás viendo únicamente los datos de tu planta: {plantaBloqueada.nombre}
        </div>
      )}

      {alertasActivas.length > 0 && (
        <div style={{
          marginBottom: '20px', padding: '14px 16px', borderRadius: '10px',
          backgroundColor: '#fffbeb', border: '1px solid #fde68a'
        }}>
          <h3 style={{ margin: '0 0 10px 0', fontSize: '14px', color: '#92400E' }}>
            ⚠️ Alertas de reposición de precintos
          </h3>
          {alertasActivas.map(a => (
            <div key={a.id_planta} style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              gap: '10px', flexWrap: 'wrap', padding: '8px 0',
              borderBottom: '1px solid #fde68a'
            }}>
              <div style={{ fontSize: '13px', color: '#78350F' }}>
                <strong>{a.nombre}</strong>
                {' · '}stock <strong>{a.stock}</strong>
                {' · '}punto de reposición <strong>{a.punto}</strong>
                {' · '}consumo {a.promedio_diario}/día
                <span style={{
                  marginLeft: '8px', padding: '2px 8px', borderRadius: '10px', fontSize: '11px', fontWeight: 'bold',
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
      )}

      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
        marginTop: '8px', marginBottom: '12px'
      }}>
        <h3 style={{ margin: 0, color: AZUL, fontSize: '16px' }}>📦 Inventario a hoy</h3>
        <span style={{ fontSize: '12px', color: GRIS }}>Corte actual · clic en una tarjeta para ver el detalle</span>
      </div>

      {cargandoInv ? (
        <Spinner />
      ) : inventario && (
        <>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
            gap: '15px',
            marginBottom: '20px'
          }}>
            {Object.entries(conteos).map(([estado, cantidad]) => (
              <div
                key={estado}
                onClick={() => navegarConFiltro('precintos', 'sigmo_nav_precintos', { estado })}
                title={`Ver precintos en estado ${estado.replace(/_/g, ' ')}`}
                style={{
                  backgroundColor: 'var(--white)', padding: '15px', borderRadius: '8px',
                  boxShadow: '0 2px 4px rgba(0,0,0,0.1)', borderTop: `4px solid ${COLORES_ESTADO[estado]}`,
                  textAlign: 'center', cursor: 'pointer', transition: 'transform 0.15s'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-2px)' }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)' }}
              >
                <h4 style={{ margin: '0 0 10px 0', fontSize: '12px', color: 'var(--text-light)' }}>
                  {estado.replace(/_/g, ' ')}
                </h4>
                <span style={{ fontSize: '24px', fontWeight: 'bold', color: COLORES_ESTADO[estado] }}>
                  {cantidad}
                </span>
              </div>
            ))}

            <div style={{
              backgroundColor: 'var(--white)', padding: '15px', borderRadius: '8px',
              boxShadow: '0 2px 4px rgba(0,0,0,0.1)', borderTop: '4px solid #0B5FA5',
              textAlign: 'center', gridColumn: 'span 2'
            }}>
              <h4 style={{ margin: '0 0 8px 0', fontSize: '12px', color: 'var(--text-light)' }}>
                VALOR DISPONIBLE (US$)
              </h4>
              <div style={{ fontSize: '20px', fontWeight: 'bold', color: AZUL }}>
                {formatearUSD(inventario.valor_disponible_con_igv)}
              </div>
              <div style={{ fontSize: '11px', color: GRIS, marginTop: '4px' }}>
                con IGV · sin IGV: {formatearUSD(inventario.valor_disponible_sin_igv)} · total precintos: {inventario.total}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '20px', marginBottom: '30px', flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 400px', backgroundColor: 'var(--white)', padding: '20px', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>
              <h3 style={{ marginTop: 0, textAlign: 'center', fontSize: '16px', color: 'var(--text-dark)' }}>
                Distribución por Estado
              </h3>
              {datosTorta.length === 0 ? (
                <p style={{ textAlign: 'center', color: 'var(--text-light)' }}>No hay precintos registrados</p>
              ) : (
                <div style={{ height: '300px' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={datosTorta}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={100}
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
                </div>
              )}
            </div>

            <div style={{ flex: '1 1 400px', backgroundColor: 'var(--white)', padding: '20px', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>
              <h3 style={{ marginTop: 0, textAlign: 'center', fontSize: '16px', color: 'var(--text-dark)' }}>
                Precintos por Planta
              </h3>
              {datosPlantas.length === 0 ? (
                <p style={{ textAlign: 'center', color: 'var(--text-light)' }}>No hay precintos registrados</p>
              ) : (
                <div style={{ height: '300px' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={datosPlantas} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="nombre" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} />
                      <Tooltip cursor={{ fill: '#f3f4f6' }} />
                      <Bar dataKey="cantidad" fill="#0B5FA5" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
        marginBottom: '12px'
      }}>
        <h3 style={{ margin: 0, color: AZUL, fontSize: '16px' }}>🔄 Actividad del periodo</h3>
        <span style={{ fontSize: '12px', color: GRIS }}>
          {filtroFecha === 'todo' ? 'Todo el histórico' : 'Periodo seleccionado · compara vs periodo previo'}
        </span>
      </div>

      {cargandoAct ? (
        <Spinner />
      ) : actividad && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: '15px',
          marginBottom: '30px'
        }}>
          {TARJETAS_ACTIVIDAD.map(t => (
            <div
              key={t.key}
              onClick={() => clickActividad(t)}
              title={t.nav ? 'Ver registros de este indicador' : 'Indicador compuesto (sin destino único)'}
              style={{
                backgroundColor: 'var(--white)', padding: '15px', borderRadius: '8px',
                boxShadow: '0 2px 4px rgba(0,0,0,0.1)', textAlign: 'center',
                cursor: t.nav ? 'pointer' : 'default', transition: 'transform 0.15s'
              }}
              onMouseEnter={(e) => { if (t.nav) e.currentTarget.style.transform = 'translateY(-2px)' }}
              onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)' }}
            >
              <div style={{ fontSize: '22px', marginBottom: '6px' }}>{t.icono}</div>
              <h4 style={{ margin: '0 0 8px 0', fontSize: '12px', color: 'var(--text-light)' }}>
                {t.label.toUpperCase()}
              </h4>
              <div style={{ fontSize: '24px', fontWeight: 'bold', color: 'var(--text-dark)', marginBottom: '4px' }}>
                {actividad[t.key] || 0}
              </div>
              {renderDelta(t.key, t.goodUp)}
            </div>
          ))}
        </div>
      )}

      <Card titulo="Últimos Movimientos (Bitácora Inmutable)">
        {cargandoHist ? (
          <Spinner />
        ) : (
          <>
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
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px', flexWrap: 'wrap', gap: '10px' }}>
              <p style={{ fontSize: '12px', color: GRIS, margin: 0 }}>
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
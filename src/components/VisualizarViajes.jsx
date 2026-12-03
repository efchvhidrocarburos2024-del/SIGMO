import { useState, useEffect, useRef } from 'react'
import { supabase } from '../supabase'
import toast from 'react-hot-toast'
import { PageHeader, Card, Input, Select, Boton, Tabla, Badge, Spinner } from './ui'

const AZUL = '#0033A0'
const ROJO = '#DC2626'
const GRIS = '#6B7280'

// Roles que ven TODAS las plantas en esta pantalla (lectura global)
const ROLES_GLOBALES_VISTA = ['admin_sistema', 'analista_operaciones', 'jefe_operaciones', 'jefe_proyecto', 'auditor']

// ✅ Formato 24h sin segundos → "03/12/2026, 10:29"
const formatearFecha = (iso) =>
  new Date(iso).toLocaleString('es-PE', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false
  })

// ✅ Helper de fecha local → "YYYY-MM-DD" (para inputs type=date)
const aFechaLocal = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export default function VisualizarViajes() {
  // ═══════════ ESTADOS: Datos ═══════════
  const [viajes, setViajes] = useState([])
  const [totalRegistros, setTotalRegistros] = useState(0)
  const [cargando, setCargando] = useState(true)

  // ═══════════ ESTADOS: Perfil y restricción por rol ═══════════
  const [cargandoPerfil, setCargandoPerfil] = useState(true)
  const [rolUsuario, setRolUsuario] = useState('')
  const [plantaBloqueada, setPlantaBloqueada] = useState(null) // { id, nombre } si el usuario es de planta

  // ═══════════ ESTADOS: Filtros (en vivo) ═══════════
  const [plantas, setPlantas] = useState([])
  const [filtroPlanta, setFiltroPlanta] = useState('')
  const [filtroEstado, setFiltroEstado] = useState('TODOS')
  const [filtroTipoVenta, setFiltroTipoVenta] = useState('TODOS')
  const [filtroUsuario, setFiltroUsuario] = useState('TODOS')
  const [usuarios, setUsuarios] = useState([])
  const [filtroSCOP, setFiltroSCOP] = useState('')
  const [scopAplicado, setScopAplicado] = useState('')
  const [filtroFechaDesde, setFiltroFechaDesde] = useState('')
  const [filtroFechaHasta, setFiltroFechaHasta] = useState('')
  const [atajoActivo, setAtajoActivo] = useState(null)
  const [mostrarFiltros, setMostrarFiltros] = useState(true)

  // ═══════════ ESTADOS: Autocompletado SCOP ═══════════
  const [sugerenciasScop, setSugerenciasScop] = useState([])
  const [mostrarDropdownScop, setMostrarDropdownScop] = useState(false)
  const [buscandoScop, setBuscandoScop] = useState(false)
  const dropdownScopRef = useRef(null)
  const inputScopRef = useRef(null)

  // ═══════════ ESTADOS: Paginación ═══════════
  const [paginaActual, setPaginaActual] = useState(0)
  const [itemsPorPagina] = useState(20)

  // ═══════════ ESTADOS: Drawer ═══════════
  const [viajeSeleccionado, setViajeSeleccionado] = useState(null)
  const [mostrarDrawer, setMostrarDrawer] = useState(false)

  // ═══════════════════════════════════════════════════════════════
  //  CARGA INICIAL: perfil del usuario (restricción por rol)
  // ═══════════════════════════════════════════════════════════════
  useEffect(() => {
    async function cargarPerfil() {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (user) {
          const { data } = await supabase
            .from('usuarios')
            .select('id_planta, roles ( codigo ), plantas ( nombre )')
            .eq('id_usuario', user.id)
            .single()

          if (data) {
            const rolUser = data.roles?.codigo?.toLowerCase() || ''
            setRolUsuario(rolUser)

            // Usuario de planta (no global): se bloquea el selector a su planta
            if (!ROLES_GLOBALES_VISTA.includes(rolUser) && data.id_planta) {
              setPlantaBloqueada({ id: data.id_planta, nombre: data.plantas?.nombre || 'Mi planta' })
              setFiltroPlanta(data.id_planta)
            }
          }
        }
      } catch (err) {
        console.error('Error cargando perfil:', err)
      } finally {
        setCargandoPerfil(false)
      }
    }
    cargarPerfil()
  }, [])

  // ═══════════ CARGA INICIAL: plantas ═══════════
  useEffect(() => {
    async function cargarPlantas() {
      const { data } = await supabase.from('plantas').select('id_planta, nombre').order('nombre')
      if (data) setPlantas(data)
    }
    cargarPlantas()
  }, [])

  // ═══════════ CARGA INICIAL: usuarios que registraron viajes ═══════════
  useEffect(() => {
    async function cargarUsuarios() {
      const { data } = await supabase
        .from('vista_viajes_completa')
        .select('usuario_email')
        .not('usuario_email', 'is', null)
        .order('usuario_email', { ascending: true })
        .limit(2000)
      if (data) setUsuarios([...new Set(data.map(d => d.usuario_email))])
    }
    cargarUsuarios()
  }, [])

  // ═══════════════════════════════════════════════════════════════
  //  AUTOCOMPLETADO SCOP: sugerencias con debounce (≥4 dígitos)
  // ═══════════════════════════════════════════════════════════════
  useEffect(() => {
    const valor = filtroSCOP.trim()
    if (valor.length < 4) {
      setSugerenciasScop([])
      setMostrarDropdownScop(false)
      return
    }

    const timer = setTimeout(async () => {
      setBuscandoScop(true)
      try {
        const { data, error } = await supabase
          .from('vista_viajes_completa')
          .select('scop, planta_nombre, fecha_asignacion, estado')
          .ilike('scop', `${valor}%`)
          .order('fecha_asignacion', { ascending: false })
          .limit(10)

        if (error) throw error
        const lista = data || []
        setSugerenciasScop(lista)

        if (lista.length === 1 && lista[0].scop !== valor) {
          // Coincidencia única → autoselección sin clic
          setMostrarDropdownScop(false)
          setFiltroSCOP(lista[0].scop)
          setScopAplicado(lista[0].scop)
          setPaginaActual(0)
        } else {
          setMostrarDropdownScop(lista.length > 1)
        }
      } catch (err) {
        console.error('Error buscando SCOP:', err)
        setSugerenciasScop([])
        setMostrarDropdownScop(false)
      } finally {
        setBuscandoScop(false)
      }
    }, 300)

    return () => clearTimeout(timer)
  }, [filtroSCOP])

  // Cerrar dropdown SCOP al hacer clic fuera
  useEffect(() => {
    function handleClickOutside(event) {
      if (
        dropdownScopRef.current && !dropdownScopRef.current.contains(event.target) &&
        inputScopRef.current && !inputScopRef.current.contains(event.target)
      ) {
        setMostrarDropdownScop(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const seleccionarSugerenciaScop = (scop) => {
    setFiltroSCOP(scop)
    setScopAplicado(scop)
    setMostrarDropdownScop(false)
    setPaginaActual(0)
  }

  // ═══════════ DEBOUNCE del SCOP escrito a mano (400 ms) ═══════════
  useEffect(() => {
    const timer = setTimeout(() => {
      if (scopAplicado !== filtroSCOP.trim()) {
        setScopAplicado(filtroSCOP.trim())
        setPaginaActual(0)
      }
    }, 400)
    return () => clearTimeout(timer)
  }, [filtroSCOP, scopAplicado])

  // ═══════════════════════════════════════════════════════════════
  //  CARGA DE VIAJES (conteo exacto + página actual)
  // ═══════════════════════════════════════════════════════════════
  useEffect(() => {
    if (cargandoPerfil) return // espera el perfil para no filtrar mal

    async function cargarViajes() {
      setCargando(true)
      try {
        const { data: total, error: errCount } = await supabase.rpc('fn_contar_viajes_filtrados', {
          p_planta_id: filtroPlanta || null,
          p_estado: filtroEstado,
          p_tipo_venta: filtroTipoVenta,
          p_scop: scopAplicado || null,
          p_usuario_email: filtroUsuario === 'TODOS' ? null : filtroUsuario,
          p_fecha_desde: filtroFechaDesde ? new Date(filtroFechaDesde + 'T00:00:00').toISOString() : null,
          p_fecha_hasta: filtroFechaHasta ? new Date(filtroFechaHasta + 'T23:59:59').toISOString() : null
        })
        if (errCount) throw errCount
        setTotalRegistros(total || 0)

        const from = paginaActual * itemsPorPagina
        const to = from + itemsPorPagina - 1

        let query = supabase.from('vista_viajes_completa').select('*')
        if (filtroPlanta) query = query.eq('id_planta', filtroPlanta)
        if (filtroEstado !== 'TODOS') query = query.eq('estado', filtroEstado)
        if (filtroTipoVenta !== 'TODOS') query = query.eq('tipo_venta', filtroTipoVenta)
        if (filtroUsuario !== 'TODOS') query = query.eq('usuario_email', filtroUsuario)
        if (scopAplicado) query = query.ilike('scop', `%${scopAplicado}%`)
        if (filtroFechaDesde) query = query.gte('fecha_asignacion', new Date(filtroFechaDesde + 'T00:00:00').toISOString())
        if (filtroFechaHasta) query = query.lte('fecha_asignacion', new Date(filtroFechaHasta + 'T23:59:59').toISOString())

        const { data, error } = await query
          .order('fecha_asignacion', { ascending: false })
          .range(from, to)

        if (error) throw error
        setViajes(data || [])
      } catch (error) {
        console.error('Error cargando viajes:', error)
        toast.error('Error al cargar los viajes: ' + error.message)
        setViajes([])
        setTotalRegistros(0)
      } finally {
        setCargando(false)
      }
    }
    cargarViajes()
  }, [paginaActual, cargandoPerfil, filtroPlanta, filtroEstado, filtroTipoVenta, filtroUsuario, scopAplicado, filtroFechaDesde, filtroFechaHasta])

  // ═══════════ DRAWER: Escape + bloqueo de scroll ═══════════
  useEffect(() => {
    if (!mostrarDrawer) return
    const manejarTecla = (e) => { if (e.key === 'Escape') cerrarDetalle() }
    document.addEventListener('keydown', manejarTecla)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', manejarTecla)
      document.body.style.overflow = ''
    }
  }, [mostrarDrawer])

  // ═══════════════════════════════════════════════════════════════
  //  HELPERS
  // ═══════════════════════════════════════════════════════════════
  const cambiarFiltro = (setter) => (e) => {
    setter(e.target.value)
    setPaginaActual(0)
  }

  const cambiarFecha = (setter) => (e) => {
    setter(e.target.value)
    setAtajoActivo(null) // edición manual desactiva el chip
    setPaginaActual(0)
  }

  // ✅ Atajos rápidos de fecha
  const aplicarAtajo = (tipo) => {
    const hoy = new Date()
    let desde = '', hasta = ''

    if (tipo === 'hoy') {
      desde = aFechaLocal(hoy); hasta = aFechaLocal(hoy)
    } else if (tipo === '7d') {
      const d = new Date(); d.setDate(d.getDate() - 6)
      desde = aFechaLocal(d); hasta = aFechaLocal(hoy)
    } else if (tipo === 'mes') {
      desde = aFechaLocal(new Date(hoy.getFullYear(), hoy.getMonth(), 1)); hasta = aFechaLocal(hoy)
    } else if (tipo === 'mes_pasado') {
      desde = aFechaLocal(new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1))
      hasta = aFechaLocal(new Date(hoy.getFullYear(), hoy.getMonth(), 0))
    } else if (tipo === 'anio') {
      desde = aFechaLocal(new Date(hoy.getFullYear(), 0, 1)); hasta = aFechaLocal(hoy)
    }

    setFiltroFechaDesde(desde)
    setFiltroFechaHasta(hasta)
    setAtajoActivo(tipo)
    setPaginaActual(0)
  }

  const limpiarFiltros = () => {
    setFiltroPlanta(plantaBloqueada ? plantaBloqueada.id : '') // la planta bloqueada NO se limpia
    setFiltroEstado('TODOS')
    setFiltroTipoVenta('TODOS')
    setFiltroUsuario('TODOS')
    setFiltroSCOP(''); setScopAplicado('')
    setSugerenciasScop([]); setMostrarDropdownScop(false)
    setFiltroFechaDesde(''); setFiltroFechaHasta('')
    setAtajoActivo(null)
    setPaginaActual(0)
  }

  const totalPaginas = Math.ceil(totalRegistros / itemsPorPagina)
  const irAPagina = (p) => { if (p >= 0 && p < totalPaginas) setPaginaActual(p) }

  const abrirDetalle = (viaje) => { setViajeSeleccionado(viaje); setMostrarDrawer(true) }
  const cerrarDetalle = () => { setMostrarDrawer(false); setViajeSeleccionado(null) }

  const productos = Array.isArray(viajeSeleccionado?.productos_json) ? viajeSeleccionado.productos_json : []

  const ATAJOS = [
    { tipo: 'hoy', label: 'Hoy' },
    { tipo: '7d', label: 'Últimos 7 días' },
    { tipo: 'mes', label: 'Este mes' },
    { tipo: 'mes_pasado', label: 'Mes pasado' },
    { tipo: 'anio', label: 'Este año' },
  ]

  // ═══════════ RENDER ═══════════
  if (cargandoPerfil) return <Spinner />

  return (
    <div className="page-container" style={{ maxWidth: '1400px' }}>
      <PageHeader titulo="Visualizar Registro de Viajes">
        <Boton variante="secondary" onClick={() => setMostrarFiltros(!mostrarFiltros)}>
          {mostrarFiltros ? '🔼 Ocultar Filtros' : '🔽 Mostrar Filtros'}
        </Boton>
      </PageHeader>

      {/* ✅ Aviso de restricción por rol */}
      {plantaBloqueada && (
        <div style={{
          marginBottom: '16px', padding: '10px 14px', borderRadius: '8px',
          backgroundColor: '#eef6ff', border: '1px solid #bae6fd',
          color: AZUL, fontSize: '13px', fontWeight: 'bold', textAlign: 'center'
        }}>
          🔒 Estás viendo únicamente los viajes de tu planta: {plantaBloqueada.nombre}
        </div>
      )}

      {/* ══════════ PANEL DE FILTROS ══════════ */}
      {mostrarFiltros && (
        <Card>
          <div className="form-row">
            <Select
              label="Planta"
              value={filtroPlanta}
              onChange={cambiarFiltro(setFiltroPlanta)}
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
              label="Estado"
              value={filtroEstado}
              onChange={cambiarFiltro(setFiltroEstado)}
              placeholder={null}
              options={[
                { value: 'TODOS', label: 'Todos los estados' },
                { value: 'ASIGNADA', label: 'Asignada' },
                { value: 'ANULADA', label: 'Anulada' }
              ]}
            />
            <Select
              label="Tipo de Venta"
              value={filtroTipoVenta}
              onChange={cambiarFiltro(setFiltroTipoVenta)}
              placeholder={null}
              options={[
                { value: 'TODOS', label: 'Todos los tipos' },
                { value: 'TERCEROS', label: 'Venta a Terceros' },
                { value: 'MAYORISTA', label: 'Venta entre Mayoristas' }
              ]}
            />
          </div>

          <div className="form-row">
            {/* ✅ SCOP con autocompletado */}
            <div className="form-group" style={{ position: 'relative' }}>
              <label className="form-label">Buscar por SCOP</label>
              <input
                ref={inputScopRef}
                type="text"
                value={filtroSCOP}
                maxLength={11}
                onChange={(e) => setFiltroSCOP(e.target.value.replace(/\D/g, ''))}
                onKeyDown={(e) => { if (e.key === 'Escape') setMostrarDropdownScop(false) }}
                placeholder="Escribe al menos 4 dígitos..."
                style={{
                  width: '100%', padding: '10px', borderRadius: '8px',
                  border: '1px solid #d1d5db', fontSize: '14px', boxSizing: 'border-box'
                }}
              />
              {buscandoScop && (
                <div style={{ position: 'absolute', right: '12px', top: '38px', fontSize: '12px', color: GRIS }}>
                  🔍
                </div>
              )}

              {mostrarDropdownScop && sugerenciasScop.length > 0 && (
                <div
                  ref={dropdownScopRef}
                  style={{
                    position: 'absolute', top: '100%', left: 0, right: 0,
                    backgroundColor: 'white', border: '1px solid #d1d5db',
                    borderRadius: '8px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                    zIndex: 100, maxHeight: '220px', overflowY: 'auto', marginTop: '4px'
                  }}
                >
                  {sugerenciasScop.map((s, idx) => (
                    <div
                      key={idx}
                      onClick={() => seleccionarSugerenciaScop(s.scop)}
                      style={{
                        padding: '10px 12px', cursor: 'pointer', fontSize: '13px',
                        borderBottom: idx < sugerenciasScop.length - 1 ? '1px solid #f3f4f6' : 'none'
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#f0f9ff' }}
                      onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'white' }}
                    >
                      <div style={{ fontWeight: 'bold', color: AZUL }}>
                        {s.scop}
                        <span style={{
                          marginLeft: '8px', fontSize: '11px', fontWeight: 'normal',
                          color: s.estado === 'ASIGNADA' ? '#16A34A' : ROJO
                        }}>
                          {s.estado}
                        </span>
                      </div>
                      <div style={{ color: GRIS, fontSize: '12px' }}>
                        {s.planta_nombre || 'Sin planta'} · {formatearFecha(s.fecha_asignacion)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* ✅ Filtro por usuario */}
            <Select
              label="Usuario que registró"
              value={filtroUsuario}
              onChange={cambiarFiltro(setFiltroUsuario)}
              placeholder={null}
              options={[
                { value: 'TODOS', label: 'Todos los usuarios' },
                ...usuarios.map(u => ({ value: u, label: u }))
              ]}
            />

            <Input
              label="Fecha Desde"
              type="date"
              value={filtroFechaDesde}
              onChange={cambiarFecha(setFiltroFechaDesde)}
            />
            <Input
              label="Fecha Hasta"
              type="date"
              value={filtroFechaHasta}
              onChange={cambiarFecha(setFiltroFechaHasta)}
            />
            <div className="form-group" style={{ justifyContent: 'flex-end' }}>
              <Boton variante="secondary" onClick={limpiarFiltros}>🗑️ Limpiar</Boton>
            </div>
          </div>

          {/* ✅ Atajos rápidos de fecha */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
            {ATAJOS.map(a => (
              <button
                key={a.tipo}
                onClick={() => aplicarAtajo(a.tipo)}
                style={{
                  padding: '6px 12px', borderRadius: '16px', fontSize: '12px', fontWeight: 'bold',
                  cursor: 'pointer', transition: 'all 0.15s',
                  backgroundColor: atajoActivo === a.tipo ? AZUL : '#f3f4f6',
                  color: atajoActivo === a.tipo ? 'white' : '#374151',
                  border: atajoActivo === a.tipo ? `1px solid ${AZUL}` : '1px solid #e5e7eb'
                }}
              >
                {a.label}
              </button>
            ))}
            {atajoActivo && (
              <button
                onClick={() => { setFiltroFechaDesde(''); setFiltroFechaHasta(''); setAtajoActivo(null); setPaginaActual(0) }}
                style={{
                  padding: '6px 12px', borderRadius: '16px', fontSize: '12px', fontWeight: 'bold',
                  cursor: 'pointer', backgroundColor: '#fef2f2', color: ROJO, border: '1px solid #fecaca'
                }}
              >
                ✕ Quitar atajo
              </button>
            )}
          </div>

          {!cargando && (
            <div style={{
              marginTop: '12px', padding: '10px', backgroundColor: '#f0f9ff',
              borderRadius: '6px', textAlign: 'center', color: AZUL, fontWeight: 'bold', fontSize: '13px'
            }}>
              📊 {totalRegistros.toLocaleString()} {totalRegistros === 1 ? 'viaje encontrado' : 'viajes encontrados'}
            </div>
          )}
        </Card>
      )}

      {/* ══════════ TABLA ══════════ */}
      <Card>
        {cargando ? (
          <Spinner />
        ) : (
          <>
            <Tabla
              columnas={['Rango', 'SCOP', 'Tipo', 'Cantidad', 'Planta', 'Estado', 'Fecha', 'Usuario', '']}
              hayDatos={viajes.length > 0}
              vacio="No hay viajes con los filtros aplicados."
            >
              {viajes.map((v) => (
                <tr
                  key={v.id_transaccion}
                  onClick={() => abrirDetalle(v)}
                  onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#f0f9ff' }}
                  onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '' }}
                  style={{ cursor: 'pointer' }}
                >
                  <td style={{ fontWeight: 'bold', color: AZUL, whiteSpace: 'nowrap' }}>
                    {v.correlativo_del || '-'} → {v.correlativo_al || '-'}
                  </td>
                  <td style={{ fontWeight: 'bold' }}>{v.scop}</td>
                  <td>
                    <Badge variante={v.tipo_venta === 'TERCEROS' ? 'info' : 'secondary'}>
                      {v.tipo_venta === 'TERCEROS' ? 'Terceros' : 'Mayorista'}
                    </Badge>
                  </td>
                  <td style={{ textAlign: 'right' }}>{v.cantidad_precintos}</td>
                  <td>{v.planta_nombre || 'Sin Planta'}</td>
                  <td>
                    <Badge variante={v.estado === 'ASIGNADA' ? 'success' : 'danger'}>
                      {v.estado === 'ASIGNADA' ? 'Asignada' : 'Anulada'}
                    </Badge>
                  </td>
                  <td style={{ whiteSpace: 'nowrap', color: GRIS }}>{formatearFecha(v.fecha_asignacion)}</td>
                  <td
                    title={v.usuario_email || 'Sistema'}
                    style={{ maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  >
                    {v.usuario_email || 'Sistema'}
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <Boton variante="primary" tamano="sm" title="Ver detalle" onClick={() => abrirDetalle(v)}>
                      👁️
                    </Boton>
                  </td>
                </tr>
              ))}
            </Tabla>

            {/* ══════════ PAGINACIÓN ══════════ */}
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              flexWrap: 'wrap', gap: '10px', marginTop: '20px', paddingTop: '20px', borderTop: '1px solid #e5e7eb'
            }}>
              <span style={{ color: GRIS, fontSize: '14px' }}>
                Mostrando <strong>{viajes.length}</strong> de <strong>{totalRegistros.toLocaleString()}</strong> viajes
              </span>
              <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
                <Boton variante="secondary" tamano="sm" onClick={() => irAPagina(0)} disabled={paginaActual === 0 || cargando}>« Primera</Boton>
                <Boton variante="secondary" tamano="sm" onClick={() => irAPagina(paginaActual - 1)} disabled={paginaActual === 0 || cargando}>‹ Anterior</Boton>
                <span style={{
                  padding: '6px 12px', backgroundColor: AZUL, color: 'white',
                  borderRadius: '6px', fontWeight: 'bold', fontSize: '12px', whiteSpace: 'nowrap'
                }}>
                  Página {paginaActual + 1} de {totalPaginas || 1}
                </span>
                <Boton variante="secondary" tamano="sm" onClick={() => irAPagina(paginaActual + 1)} disabled={paginaActual >= totalPaginas - 1 || cargando}>Siguiente ›</Boton>
                <Boton variante="secondary" tamano="sm" onClick={() => irAPagina(totalPaginas - 1)} disabled={paginaActual >= totalPaginas - 1 || cargando}>Última »</Boton>
              </div>
            </div>
          </>
        )}
      </Card>

      {/* ══════════ DRAWER DE DETALLE ══════════ */}
      {mostrarDrawer && viajeSeleccionado && (
        <div
          style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'flex-end', zIndex: 1000 }}
          onClick={cerrarDetalle}
        >
          <div
            style={{
              backgroundColor: 'white', width: '100%', maxWidth: '450px', height: '100%',
              overflowY: 'auto', padding: '24px', boxShadow: '-4px 0 12px rgba(0,0,0,0.15)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <h2 style={{ margin: 0, color: AZUL, fontSize: '20px' }}>Detalle del Viaje</h2>
              <button
                onClick={cerrarDetalle}
                style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: GRIS, padding: '0 8px' }}
              >
                ✕
              </button>
            </div>

            <div style={{
              textAlign: 'center', padding: '16px', borderRadius: '8px', marginBottom: '24px',
              backgroundColor: viajeSeleccionado.estado === 'ASIGNADA' ? '#dcfce7' : '#fee2e2'
            }}>
              <Badge variante={viajeSeleccionado.estado === 'ASIGNADA' ? 'success' : 'danger'}>
                {viajeSeleccionado.estado === 'ASIGNADA' ? '✅ ASIGNADA' : '❌ ANULADA'}
              </Badge>
            </div>

            <h3 style={{ color: AZUL, fontSize: '14px', marginBottom: '12px', borderBottom: '2px solid #e5e7eb', paddingBottom: '8px' }}>
              Información General
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '24px' }}>
              <div><div style={{ fontSize: '12px', color: GRIS }}>SCOP</div><div style={{ fontWeight: 'bold' }}>{viajeSeleccionado.scop}</div></div>
              <div><div style={{ fontSize: '12px', color: GRIS }}>Tipo de Venta</div><div style={{ fontWeight: 'bold' }}>{viajeSeleccionado.tipo_venta === 'TERCEROS' ? 'Terceros' : 'Mayorista'}</div></div>
              <div><div style={{ fontSize: '12px', color: GRIS }}>Planta</div><div style={{ fontWeight: 'bold' }}>{viajeSeleccionado.planta_nombre || 'Sin Planta'}</div></div>
              <div><div style={{ fontSize: '12px', color: GRIS }}>Usuario</div><div style={{ fontWeight: 'bold' }}>{viajeSeleccionado.usuario_email || 'Sistema'}</div></div>
              <div><div style={{ fontSize: '12px', color: GRIS }}>Fecha de Registro</div><div style={{ fontWeight: 'bold' }}>{formatearFecha(viajeSeleccionado.fecha_asignacion)}</div></div>
              <div><div style={{ fontSize: '12px', color: GRIS }}>Cantidad de Precintos</div><div style={{ fontWeight: 'bold' }}>{viajeSeleccionado.cantidad_precintos}</div></div>
              <div style={{ gridColumn: '1 / -1' }}>
                <div style={{ fontSize: '12px', color: GRIS }}>Rango de Correlativos</div>
                <div style={{ fontWeight: 'bold', color: AZUL }}>{viajeSeleccionado.correlativo_del || '-'} → {viajeSeleccionado.correlativo_al || '-'}</div>
              </div>
            </div>

            {viajeSeleccionado.tipo_venta === 'TERCEROS' && productos.length > 0 && (
              <>
                <h3 style={{ color: AZUL, fontSize: '14px', marginBottom: '12px', borderBottom: '2px solid #e5e7eb', paddingBottom: '8px' }}>
                  Productos Asociados
                </h3>
                <div style={{ backgroundColor: '#f9fafb', padding: '12px', borderRadius: '6px', marginBottom: '24px' }}>
                  {productos.map((prod, idx) => (
                    <div key={idx} style={{
                      display: 'flex', justifyContent: 'space-between', padding: '8px 0',
                      borderBottom: idx < productos.length - 1 ? '1px solid #e5e7eb' : 'none'
                    }}>
                      <span style={{ fontSize: '14px' }}>{prod.producto}</span>
                      <span style={{ fontWeight: 'bold', color: AZUL }}>{Number(prod.galonaje).toLocaleString()} gls</span>
                    </div>
                  ))}
                  {viajeSeleccionado.galonaje_total != null && (
                    <div style={{
                      marginTop: '12px', paddingTop: '12px', borderTop: '2px solid #e5e7eb',
                      display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', color: AZUL
                    }}>
                      <span>Total Galonaje:</span>
                      <span>{Number(viajeSeleccionado.galonaje_total).toLocaleString()} gls</span>
                    </div>
                  )}
                </div>
              </>
            )}

            {viajeSeleccionado.observaciones && (
              <>
                <h3 style={{ color: AZUL, fontSize: '14px', marginBottom: '12px', borderBottom: '2px solid #e5e7eb', paddingBottom: '8px' }}>
                  Observaciones
                </h3>
                <div style={{ backgroundColor: '#f9fafb', padding: '12px', borderRadius: '6px', fontSize: '14px', lineHeight: '1.6', marginBottom: '24px' }}>
                  {viajeSeleccionado.observaciones}
                </div>
              </>
            )}

            {viajeSeleccionado.estado === 'ANULADA' && viajeSeleccionado.motivo_anulacion && (
              <>
                <h3 style={{ color: ROJO, fontSize: '14px', marginBottom: '12px', borderBottom: '2px solid #fecaca', paddingBottom: '8px' }}>
                  Motivo de Anulación
                </h3>
                <div style={{ backgroundColor: '#fee2e2', padding: '12px', borderRadius: '6px', fontSize: '14px', color: ROJO, fontWeight: 'bold' }}>
                  {viajeSeleccionado.motivo_anulacion}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
import { useState, useEffect } from 'react'
import { supabase } from '../supabase'
import toast from 'react-hot-toast'
import { PageHeader, Card, Input, Select, Boton, Tabla, Badge, Spinner } from './ui'

const AZUL = '#0033A0'
const ROJO = '#DC2626'
const GRIS = '#6B7280'

// ✅ QA #2: formato 24h sin segundos → "03/12/2026, 10:29"
const formatearFecha = (iso) =>
  new Date(iso).toLocaleString('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })

export default function VisualizarViajes() {
  // ═══════════════════════════════════════════════════════════════
  //  ESTADOS: Datos
  // ═══════════════════════════════════════════════════════════════
  const [viajes, setViajes] = useState([])
  const [totalRegistros, setTotalRegistros] = useState(0)
  const [cargando, setCargando] = useState(true)

  // ═══════════════════════════════════════════════════════════════
  //  ESTADOS: Filtros (en vivo)
  // ═══════════════════════════════════════════════════════════════
  const [plantas, setPlantas] = useState([])
  const [filtroPlanta, setFiltroPlanta] = useState('')
  const [filtroEstado, setFiltroEstado] = useState('TODOS')
  const [filtroTipoVenta, setFiltroTipoVenta] = useState('TODOS')
  const [filtroSCOP, setFiltroSCOP] = useState('')         // lo que escribe el usuario
  const [scopAplicado, setScopAplicado] = useState('')     // lo que realmente filtra (debounce)
  const [filtroFechaDesde, setFiltroFechaDesde] = useState('')
  const [filtroFechaHasta, setFiltroFechaHasta] = useState('')
  const [mostrarFiltros, setMostrarFiltros] = useState(true)

  // ═══════════════════════════════════════════════════════════════
  //  ESTADOS: Paginación
  // ═══════════════════════════════════════════════════════════════
  const [paginaActual, setPaginaActual] = useState(0)
  const [itemsPorPagina] = useState(20)

  // ═══════════════════════════════════════════════════════════════
  //  ESTADOS: Drawer de detalle
  // ═══════════════════════════════════════════════════════════════
  const [viajeSeleccionado, setViajeSeleccionado] = useState(null)
  const [mostrarDrawer, setMostrarDrawer] = useState(false)

  // ═══════════════════════════════════════════════════════════════
  //  CARGA INICIAL: plantas
  // ═══════════════════════════════════════════════════════════════
  useEffect(() => {
    async function cargarPlantas() {
      const { data } = await supabase.from('plantas').select('id_planta, nombre').order('nombre')
      if (data) setPlantas(data)
    }
    cargarPlantas()
  }, [])

  // ═══════════════════════════════════════════════════════════════
  //  DEBOUNCE del SCOP (400 ms)
  // ═══════════════════════════════════════════════════════════════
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
    async function cargarViajes() {
      setCargando(true)
      try {
        // 1) Conteo exacto con los mismos filtros (paginación real, sin truncamiento)
        const { data: total, error: errCount } = await supabase.rpc('fn_contar_viajes_filtrados', {
          p_planta_id: filtroPlanta || null,
          p_estado: filtroEstado,
          p_tipo_venta: filtroTipoVenta,
          p_scop: scopAplicado || null,
          p_fecha_desde: filtroFechaDesde ? new Date(filtroFechaDesde + 'T00:00:00').toISOString() : null,
          p_fecha_hasta: filtroFechaHasta ? new Date(filtroFechaHasta + 'T23:59:59').toISOString() : null
        })
        if (errCount) throw errCount
        setTotalRegistros(total || 0)

        // 2) Página actual desde la vista
        const from = paginaActual * itemsPorPagina
        const to = from + itemsPorPagina - 1

        let query = supabase.from('vista_viajes_completa').select('*')
        if (filtroPlanta) query = query.eq('id_planta', filtroPlanta)
        if (filtroEstado !== 'TODOS') query = query.eq('estado', filtroEstado)
        if (filtroTipoVenta !== 'TODOS') query = query.eq('tipo_venta', filtroTipoVenta)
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
  }, [paginaActual, filtroPlanta, filtroEstado, filtroTipoVenta, scopAplicado, filtroFechaDesde, filtroFechaHasta])

  // ═══════════════════════════════════════════════════════════════
  //  DRAWER: cierre con Escape + bloqueo de scroll del fondo
  // ═══════════════════════════════════════════════════════════════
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
    setPaginaActual(0) // todo cambio de filtro vuelve a la página 1
  }

  const limpiarFiltros = () => {
    setFiltroPlanta(''); setFiltroEstado('TODOS'); setFiltroTipoVenta('TODOS')
    setFiltroSCOP(''); setScopAplicado('')
    setFiltroFechaDesde(''); setFiltroFechaHasta('')
    setPaginaActual(0)
  }

  const totalPaginas = Math.ceil(totalRegistros / itemsPorPagina)
  const irAPagina = (p) => { if (p >= 0 && p < totalPaginas) setPaginaActual(p) }

  const abrirDetalle = (viaje) => { setViajeSeleccionado(viaje); setMostrarDrawer(true) }
  const cerrarDetalle = () => { setMostrarDrawer(false); setViajeSeleccionado(null) }

  const productos = Array.isArray(viajeSeleccionado?.productos_json) ? viajeSeleccionado.productos_json : []

  // ═══════════════════════════════════════════════════════════════
  //  RENDER
  // ═══════════════════════════════════════════════════════════════
  return (
    <div className="page-container" style={{ maxWidth: '1400px' }}>
      <PageHeader titulo="Visualizar Registro de Viajes">
        <Boton variante="secondary" onClick={() => setMostrarFiltros(!mostrarFiltros)}>
          {mostrarFiltros ? '🔼 Ocultar Filtros' : '🔽 Mostrar Filtros'}
        </Boton>
      </PageHeader>

      {/* ══════════ PANEL DE FILTROS ══════════ */}
      {mostrarFiltros && (
        <Card>
          <div className="form-row">
            <Select
              label="Planta"
              value={filtroPlanta}
              onChange={cambiarFiltro(setFiltroPlanta)}
              placeholder={null}
              options={[
                { value: '', label: 'Todas las plantas' },
                ...plantas.map(p => ({ value: p.id_planta, label: p.nombre }))
              ]}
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
            <Input
              label="Buscar por SCOP"
              value={filtroSCOP}
              onChange={(e) => setFiltroSCOP(e.target.value.replace(/\D/g, ''))}
              placeholder="Escribe parte del SCOP..."
              maxLength={11}
            />
            <Input
              label="Fecha Desde"
              type="date"
              value={filtroFechaDesde}
              onChange={cambiarFiltro(setFiltroFechaDesde)}
            />
            <Input
              label="Fecha Hasta"
              type="date"
              value={filtroFechaHasta}
              onChange={cambiarFiltro(setFiltroFechaHasta)}
            />
            <div className="form-group" style={{ justifyContent: 'flex-end' }}>
              <Boton variante="secondary" onClick={limpiarFiltros}>🗑️ Limpiar</Boton>
            </div>
          </div>

          {!cargando && (
            <div style={{
              marginTop: '12px', padding: '10px', backgroundColor: '#f0f9ff',
              borderRadius: '6px', textAlign: 'center', color: AZUL, fontWeight: 'bold', fontSize: '13px'
            }}>
              {/* ✅ QA #3: pluralización correcta */}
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
                /* ✅ QA #1: fila completa clickeable abre el drawer */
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
                  {/* ✅ QA #2: fecha 24h */}
                  <td style={{ whiteSpace: 'nowrap', color: GRIS }}>
                    {formatearFecha(v.fecha_asignacion)}
                  </td>
                  <td
                    title={v.usuario_email || 'Sistema'}
                    style={{ maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  >
                    {v.usuario_email || 'Sistema'}
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    {/* ✅ QA #1b: botón compacto solo ícono */}
                    <Boton
                      variante="primary"
                      tamano="sm"
                      title="Ver detalle"
                      onClick={() => abrirDetalle(v)}
                    >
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
import { useState, useEffect, useRef } from 'react'
import { supabase } from '../supabase'
import { PageHeader, Card, Input, Select, Boton, Tabla } from './ui'

const AZUL = '#0033A0'
const ROJO = '#DC2626'
const VERDE = '#16A34A'
const GRIS = '#6B7280'

export default function Excepciones() {
  // ═══════════════════════════════════════════════════════════════
  //  VENTA CAÍDA — búsqueda inteligente de SCOP
  // ═══════════════════════════════════════════════════════════════
  const [scopBusqueda, setScopBusqueda] = useState('')
  const [resultadosSCOP, setResultadosSCOP] = useState([])
  const [viajeSeleccionado, setViajeSeleccionado] = useState(null)
  const [buscandoSCOP, setBuscandoSCOP] = useState(false)
  const [mostrarDropdown, setMostrarDropdown] = useState(false)
  const [errorScop, setErrorScop] = useState('')
  const [motivo, setMotivo] = useState('')
  const [mensajeVenta, setMensajeVenta] = useState('')
  const [cargandoVenta, setCargandoVenta] = useState(false)
  const dropdownRef = useRef(null)
  const inputSCOPRef = useRef(null)

  // ═══════════════════════════════════════════════════════════════
  //  ROTURA
  // ═══════════════════════════════════════════════════════════════
  const [correlativoRoto, setCorrelativoRoto] = useState('')
  const [causa, setCausa] = useState('Falla de fábrica')
  const [fotoRotura, setFotoRotura] = useState(null)
  const [mensajeRotura, setMensajeRotura] = useState('')
  const [cargandoRotura, setCargandoRotura] = useState(false)

  // ═══════════════════════════════════════════════════════════════
  //  DEVOLUCIONES
  // ═══════════════════════════════════════════════════════════════
  const [devueltos, setDevueltos] = useState([])
  const [mensajeVerificacion, setMensajeVerificacion] = useState('')

  const cargarDevueltos = async () => {
    const { data } = await supabase
      .from('precintos')
      .select('id_precinto, correlativo, plantas(nombre)')
      .eq('estado', 'DEVUELTO')
    if (data) setDevueltos(data)
  }

  useEffect(() => { cargarDevueltos() }, [])

  // ═══════════════════════════════════════════════════════════════
  //  CARGAR PRODUCTOS + DATOS DEL VIAJE de un SCOP
  // ═══════════════════════════════════════════════════════════════
  const cargarDetalleSCOP = async (scopValor) => {
    setErrorScop('')
    setViajeSeleccionado(null)

    // 1. Verificar que exista un viaje ASIGNADA con ese SCOP
    const { data: viaje } = await supabase
      .from('transacciones')
      .select(`id_transaccion, id_planta, scop, cantidad_precintos, estado,
               fecha_asignacion, plantas(nombre, codigo)`)
      .eq('scop', scopValor)
      .eq('estado', 'ASIGNADA')
      .maybeSingle()

    if (!viaje) {
      setErrorScop(`⛔ El SCOP ${scopValor} no tiene un viaje activo (ASIGNADA) para anular.`)
      return
    }

    // 2. Productos del SCOP (tabla_pvo)
    const { data: productos } = await supabase
      .from('tabla_pvo')
      .select('"PRODUCTO", "GALONAJE", "GUIA"')
      .eq('"SCOP"', scopValor)

    // 3. Correlativos del/al del viaje
    const { data: links } = await supabase
      .from('transacciones_precintos')
      .select('precintos(correlativo)')
      .eq('id_transaccion', viaje.id_transaccion)

    const correlativos = (links || [])
      .map(l => l.precintos?.correlativo)
      .filter(Boolean)
      .sort()

    setViajeSeleccionado({
      id_transaccion: viaje.id_transaccion,
      scop: viaje.scop,
      planta: viaje.plantas?.nombre || viaje.plantas?.codigo || '—',
      fecha: viaje.fecha_asignacion,
      cantidad: viaje.cantidad_precintos,
      del: correlativos[0] || '—',
      al: correlativos[correlativos.length - 1] || '—',
      productos: (productos || []).map(p => ({
        nombre: p.PRODUCTO,
        galonaje: parseFloat(p.GALONAJE) || 0
      })),
      galonajeTotal: (productos || []).reduce((s, p) => s + (parseFloat(p.GALONAJE) || 0), 0)
    })
  }

  // ═══════════════════════════════════════════════════════════════
  //  BÚSQUEDA DE SCOP CON DEBOUNCE (solo viajes ASIGNADA)
  //  Auto-selección si hay coincidencia única
  // ═══════════════════════════════════════════════════════════════
  useEffect(() => {
    if (scopBusqueda.length < 4) {
      setResultadosSCOP([])
      setMostrarDropdown(false)
      return
    }

    const timer = setTimeout(async () => {
      setBuscandoSCOP(true)
      try {
        const { data, error } = await supabase
          .from('transacciones')
          .select('id_transaccion, scop, cantidad_precintos, plantas(nombre)')
          .eq('estado', 'ASIGNADA')
          .ilike('scop', `${scopBusqueda}%`)
          .order('fecha_asignacion', { ascending: false })
          .limit(10)

        if (error) throw error

        // Agrupar por SCOP (evita duplicados)
        const scopsUnicos = []
        const seen = new Set()
        ;(data || []).forEach(r => {
          if (!seen.has(r.scop)) {
            seen.add(r.scop)
            scopsUnicos.push(r)
          }
        })

        setResultadosSCOP(scopsUnicos)

        // AUTO-SELECCIÓN: coincidencia exacta o única → sin clic
        const coincidenciaExacta = scopsUnicos.find(s => s.scop === scopBusqueda)
        if (coincidenciaExacta) {
          setMostrarDropdown(false)
          await cargarDetalleSCOP(coincidenciaExacta.scop)
        } else if (scopsUnicos.length === 1) {
          setMostrarDropdown(false)
          setScopBusqueda(scopsUnicos[0].scop)
          await cargarDetalleSCOP(scopsUnicos[0].scop)
        } else {
          setMostrarDropdown(scopsUnicos.length > 0)
          if (scopsUnicos.length === 0) {
            setErrorScop('No se encontraron viajes activos con ese SCOP.')
          }
        }
      } catch (err) {
        console.error('Error buscando SCOP:', err)
        setResultadosSCOP([])
      } finally {
        setBuscandoSCOP(false)
      }
    }, 300)

    return () => clearTimeout(timer)
  }, [scopBusqueda])

  // Cerrar dropdown al hacer clic fuera
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target) &&
          inputSCOPRef.current && !inputSCOPRef.current.contains(event.target)) {
        setMostrarDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const seleccionarSCOP = async (scopValor) => {
    setScopBusqueda(scopValor)
    setMostrarDropdown(false)
    await cargarDetalleSCOP(scopValor)
  }

  // ═══════════════════════════════════════════════════════════════
  //  ANULAR VENTA
  // ═══════════════════════════════════════════════════════════════
  const anularVenta = async (e) => {
    e.preventDefault()
    if (!viajeSeleccionado) {
      setMensajeVenta('❌ Debes seleccionar un SCOP con viaje activo.')
      return
    }
    if (!motivo.trim()) {
      setMensajeVenta('❌ El motivo de anulación es obligatorio.')
      return
    }

    setCargandoVenta(true)
    setMensajeVenta('')

    const { data, error } = await supabase.rpc('fn_anular_venta_caida', {
      p_id_transaccion: viajeSeleccionado.id_transaccion,
      p_motivo: motivo.trim()
    })

    if (error) {
      setMensajeVenta('❌ Error: ' + error.message)
    } else {
      const res = typeof data === 'string' ? JSON.parse(data) : data
      if (res.success) {
        setMensajeVenta(`✅ ${res.mensaje}`)
        setScopBusqueda('')
        setViajeSeleccionado(null)
        setResultadosSCOP([])
        setMotivo('')
        cargarDevueltos()
      } else {
        setMensajeVenta('❌ ' + res.error)
      }
    }
    setCargandoVenta(false)
  }

  // ═══════════════════════════════════════════════════════════════
  //  REPORTAR ROTURA (igual que antes)
  // ═══════════════════════════════════════════════════════════════
  const reportarRotura = async (e) => {
    e.preventDefault()
    setCargandoRotura(true)
    setMensajeRotura('')

    if (!fotoRotura) {
      setMensajeRotura('❌ La foto de evidencia es OBLIGATORIA.')
      setCargandoRotura(false)
      return
    }

    const { data: precinto, error: errBusqueda } = await supabase
      .from('precintos').select('id_precinto, estado')
      .eq('correlativo', correlativoRoto).limit(1).maybeSingle()

    if (errBusqueda || !precinto) {
      setMensajeRotura('❌ No se encontró el precinto.')
      setCargandoRotura(false)
      return
    }
    if (precinto.estado !== 'ASIGNADO') {
      setMensajeRotura(`❌ El precinto está ${precinto.estado}. Solo se reportan roturas de ASIGNADOS.`)
      setCargandoRotura(false)
      return
    }

    try {
      const fileExt = fotoRotura.name.split('.').pop()
      const fileName = `${correlativoRoto}_${Date.now()}.${fileExt}`
      const { error: uploadError } = await supabase.storage
        .from('evidencias').upload(fileName, fotoRotura)
      if (uploadError) throw new Error('Error al subir la foto: ' + uploadError.message)

      const { data: urlData } = supabase.storage.from('evidencias').getPublicUrl(fileName)
      const fotoUrl = urlData.publicUrl

      const { data, error } = await supabase.rpc('fn_reportar_rotura', {
        p_id_precinto: precinto.id_precinto,
        p_causa: causa,
        p_observacion: `Foto: ${fotoUrl}`
      })
      if (error) throw new Error(error.message)

      if (causa === 'Falla de fábrica') {
        const { error: ncError } = await supabase.from('no_conformidades').insert([{
          precinto_id: correlativoRoto,
          motivo: 'Falla de fábrica detectada en uso',
          descripcion: 'Reportado automáticamente desde el módulo de excepciones.',
          foto_url: fotoUrl
        }])
        if (ncError) console.error('Error al crear no conformidad:', ncError)
      }

      setMensajeRotura(`✅ ${data}`)
      setCorrelativoRoto('')
      setFotoRotura(null)
      const fileInput = document.getElementById('input-foto-rotura')
      if (fileInput) fileInput.value = ''
    } catch (error) {
      setMensajeRotura('❌ Error: ' + error.message)
    } finally {
      setCargandoRotura(false)
    }
  }

  const verificarIntegridad = async (id_precinto, estado_fisico) => {
    setMensajeVerificacion('')
    const { data, error } = await supabase.rpc('fn_verificar_devolucion', {
      p_id_precinto: id_precinto, p_estado_fisico: estado_fisico
    })
    if (error) setMensajeVerificacion('❌ Error: ' + error.message)
    else { setMensajeVerificacion(`✅ ${data}`); cargarDevueltos() }
  }

  const claseMensaje = (msg) => {
    if (!msg) return ''
    return (msg.includes('❌') || msg.includes('⚠️')) ? 'alert alert-error' : 'alert alert-success'
  }

  return (
    <div className="page-container" style={{ maxWidth: '1000px' }}>
      <PageHeader titulo="Gestión de Excepciones" />

      <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', marginBottom: '20px' }}>

        {/* ══════════ TARJETA 1: VENTA CAÍDA (con buscador SCOP) ══════════ */}
        <div style={{ flex: '1 1 420px', minWidth: '340px' }}>
          <Card titulo="Anular Venta Caída">
            <form onSubmit={anularVenta}>

              {/* Buscador SCOP */}
              <div style={{ position: 'relative', marginBottom: '12px' }}>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: 700, fontSize: '13px', color: '#374151' }}>
                  SCOP del viaje *
                </label>
                <input
                  ref={inputSCOPRef}
                  type="text"
                  maxLength={11}
                  value={scopBusqueda}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '')
                    setScopBusqueda(val)
                    setErrorScop('')
                    if (viajeSeleccionado && val !== viajeSeleccionado.scop) {
                      setViajeSeleccionado(null)
                    }
                  }}
                  placeholder="Escribe al menos 4 dígitos..."
                  style={{
                    width: '100%', padding: '10px', borderRadius: '8px',
                    border: '1px solid #d1d5db', fontSize: '14px', boxSizing: 'border-box'
                  }}
                  required
                />
                {buscandoSCOP && (
                  <div style={{ position: 'absolute', right: '12px', top: '40px', fontSize: '12px', color: GRIS }}>
                    🔍 Buscando...
                  </div>
                )}

                {/* Dropdown de resultados */}
                {mostrarDropdown && resultadosSCOP.length > 0 && (
                  <div
                    ref={dropdownRef}
                    style={{
                      position: 'absolute', top: '100%', left: 0, right: 0,
                      backgroundColor: 'white', border: '1px solid #d1d5db',
                      borderRadius: '8px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                      zIndex: 100, maxHeight: '220px', overflowY: 'auto', marginTop: '4px'
                    }}
                  >
                    {resultadosSCOP.map((r, idx) => (
                      <div
                        key={idx}
                        onClick={() => seleccionarSCOP(r.scop)}
                        style={{
                          padding: '10px 12px', cursor: 'pointer',
                          borderBottom: idx < resultadosSCOP.length - 1 ? '1px solid #f3f4f6' : 'none',
                          fontSize: '13px'
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f0f9ff'}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'white'}
                      >
                        <div style={{ fontWeight: 'bold', color: AZUL }}>{r.scop}</div>
                        <div style={{ color: GRIS, fontSize: '12px' }}>
                          {r.plantas?.nombre} · {r.cantidad_precintos} precintos · 🟢 ASIGNADA
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Error de SCOP */}
              {errorScop && (
                <div style={{
                  marginBottom: '12px', padding: '10px 12px', borderRadius: '8px',
                  backgroundColor: '#fef2f2', border: '1px solid #fecaca',
                  color: ROJO, fontSize: '13px', fontWeight: 'bold'
                }}>
                  {errorScop}
                </div>
              )}

              {/* Panel del viaje + productos (aparece sin clic si hay coincidencia única) */}
              {viajeSeleccionado && !errorScop && (
                <div style={{
                  marginBottom: '14px', padding: '14px', borderRadius: '8px',
                  backgroundColor: '#f0f9ff', border: '1px solid #bae6fd'
                }}>
                  <div style={{ fontSize: '13px', fontWeight: 'bold', color: AZUL, marginBottom: '8px', textAlign: 'center' }}>
                    📦 SCOP: {viajeSeleccionado.scop}
                    <span style={{ marginLeft: '8px', color: VERDE, fontWeight: 'normal' }}>
                      ✓ Viaje activo para anular
                    </span>
                  </div>

                  <div style={{
                    fontSize: '12px', color: GRIS, marginBottom: '10px', textAlign: 'center',
                    lineHeight: '1.6'
                  }}>
                    🏭 {viajeSeleccionado.planta} · 📅 {new Date(viajeSeleccionado.fecha).toLocaleDateString('es-PE')}<br />
                    🔒 {viajeSeleccionado.cantidad} precintos ({viajeSeleccionado.del} → {viajeSeleccionado.al})
                  </div>

                  <div style={{ fontSize: '12px', color: GRIS, marginBottom: '8px', textAlign: 'center' }}>
                    Productos asociados ({viajeSeleccionado.productos.length}):
                  </div>

                  <div style={{ backgroundColor: 'white', borderRadius: '6px', padding: '10px', marginBottom: '10px' }}>
                    {viajeSeleccionado.productos.map((prod, idx) => (
                      <div key={idx} style={{
                        display: 'flex', alignItems: 'center', padding: '6px 0',
                        borderBottom: idx < viajeSeleccionado.productos.length - 1 ? '1px solid #f3f4f6' : 'none'
                      }}>
                        <input type="checkbox" checked disabled style={{ marginRight: '10px', width: '16px', height: '16px' }} />
                        <span style={{ flex: 1, fontSize: '13px', color: '#374151' }}>{prod.nombre}</span>
                        <span style={{ fontSize: '13px', fontWeight: 'bold', color: AZUL }}>
                          {prod.galonaje.toLocaleString()} gls
                        </span>
                      </div>
                    ))}
                  </div>

                  <div style={{ fontSize: '14px', fontWeight: 'bold', color: AZUL, textAlign: 'right' }}>
                    Galonaje total: {viajeSeleccionado.galonajeTotal.toLocaleString()} gls
                  </div>
                </div>
              )}

              {/* Motivo */}
              <Input
                label="Motivo de anulación *"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Ej. Venta no concretada, cliente canceló..."
                required
              />

              <div className="form-actions">
                <Boton
                  tipo="submit"
                  variante="warning"
                  disabled={cargandoVenta || !viajeSeleccionado}
                  style={{ width: '100%', opacity: (cargandoVenta || !viajeSeleccionado) ? 0.6 : 1 }}
                >
                  {cargandoVenta ? 'Anulando...' : '🚫 Anular Viaje y Liberar Precintos'}
                </Boton>
              </div>
            </form>

            {mensajeVenta && (
              <div className={claseMensaje(mensajeVenta)} style={{ marginTop: '15px', marginBottom: 0 }}>
                {mensajeVenta}
              </div>
            )}
          </Card>
        </div>

        {/* ══════════ TARJETA 2: ROTURA (igual que antes) ══════════ */}
        <div style={{ flex: '1 1 350px', minWidth: '300px' }}>
          <Card titulo="Reportar Rotura">
            <form onSubmit={reportarRotura}>
              <Input
                label="Número de precinto *"
                value={correlativoRoto}
                onChange={(e) => setCorrelativoRoto(e.target.value)}
                placeholder="Ej. PA-000123"
                required
              />
              <Select
                label="Causa *"
                value={causa}
                onChange={(e) => setCausa(e.target.value)}
                placeholder={null}
                options={[
                  { value: 'Falla de fábrica', label: 'Falla de fábrica' },
                  { value: 'Mal manipuleo', label: 'Mal manipuleo' }
                ]}
              />
              <div className="form-group">
                <label className="form-label" style={{ color: 'var(--danger-red)' }}>
                  📷 Foto de Evidencia <span className="required">*</span>
                </label>
                <div style={{
                  backgroundColor: '#f8f9fa', padding: '10px',
                  borderRadius: '6px', border: '1px dashed var(--danger-red)'
                }}>
                  <input
                    id="input-foto-rotura"
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => setFotoRotura(e.target.files[0])}
                    style={{ fontSize: '12px', width: '100%' }}
                  />
                </div>
              </div>
              <div className="form-actions">
                <Boton tipo="submit" variante="danger" disabled={cargandoRotura} style={{ width: '100%' }}>
                  {cargandoRotura ? 'Subiendo...' : '📸 Reportar'}
                </Boton>
              </div>
            </form>
            {mensajeRotura && (
              <div className={claseMensaje(mensajeRotura)} style={{ marginTop: '15px', marginBottom: 0 }}>
                {mensajeRotura}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* ══════════ SECCIÓN 3: DEVOLUCIONES (igual que antes) ══════════ */}
      <Card titulo="Verificación de Precintos Devueltos">
        <p style={{ fontSize: '13px', color: 'var(--text-light)', marginBottom: '15px' }}>
          Aquí aparecen los precintos de ventas caídas. Revisa su estado físico para reincorporarlos.
        </p>
        {mensajeVerificacion && (
          <div className={claseMensaje(mensajeVerificacion)} style={{ marginBottom: '15px' }}>
            {mensajeVerificacion}
          </div>
        )}
        <Tabla
          columnas={['Planta', 'Correlativo', 'Acción']}
          hayDatos={devueltos.length > 0}
          vacio="No hay precintos pendientes de verificación."
        >
          {devueltos.map((p) => (
            <tr key={p.id_precinto}>
              <td>{p.plantas?.nombre}</td>
              <td style={{ fontWeight: 'bold' }}>{p.correlativo}</td>
              <td>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <Boton variante="success" tamano="sm" onClick={() => verificarIntegridad(p.id_precinto, 'INTACTO')}>
                    ✅ Intacto
                  </Boton>
                  <Boton variante="danger" tamano="sm" onClick={() => verificarIntegridad(p.id_precinto, 'DAÑADO')}>
                    ❌ Dañado
                  </Boton>
                </div>
              </td>
            </tr>
          ))}
        </Tabla>
      </Card>
    </div>
  )
}
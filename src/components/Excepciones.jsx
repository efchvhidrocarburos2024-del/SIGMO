import { useState, useEffect, useRef } from 'react'
import { supabase } from '../supabase'
import { PageHeader, Card, Input, Select, Boton, Tabla } from './ui'

const AZUL = '#0033A0'
const ROJO = '#DC2626'
const VERDE = '#16A34A'
const GRIS = '#6B7280'

export default function Excepciones() {
  // ═══════════════════════════════════════════════════════════════════
  //  ESTADOS VENTA CAÍDA (con búsqueda inteligente de SCOP)
  // ═══════════════════════════════════════════════════════════════════
  const [scopBusqueda, setScopBusqueda] = useState('')
  const [scopSeleccionado, setScopSeleccionado] = useState(null)
  const [resultadosSCOP, setResultadosSCOP] = useState([])
  const [buscandoSCOP, setBuscandoSCOP] = useState(false)
  const [mostrarDropdown, setMostrarDropdown] = useState(false)
  const [errorPlanta, setErrorPlanta] = useState('')
  const [motivo, setMotivo] = useState('')
  const [mensajeVenta, setMensajeVenta] = useState('')
  const [cargandoVenta, setCargandoVenta] = useState(false)
  const dropdownRef = useRef(null)
  const inputSCOPRef = useRef(null)

  // ═══════════════════════════════════════════════════════════════════
  //  ESTADOS ROTURA
  // ═══════════════════════════════════════════════════════════════════
  const [correlativoRoto, setCorrelativoRoto] = useState('')
  const [causa, setCausa] = useState('Falla de fábrica')
  const [fotoRotura, setFotoRotura] = useState(null)
  const [mensajeRotura, setMensajeRotura] = useState('')
  const [cargandoRotura, setCargandoRotura] = useState(false)

  // ═══════════════════════════════════════════════════════════════════
  //  ESTADOS DEVOLUCIONES
  // ═══════════════════════════════════════════════════════════════════
  const [devueltos, setDevueltos] = useState([])
  const [mensajeVerificacion, setMensajeVerificacion] = useState('')

  // Cargar precintos en estado DEVUELTO
  const cargarDevueltos = async () => {
    const { data } = await supabase
      .from('precintos')
      .select('id_precinto, correlativo, plantas(nombre)')
      .eq('estado', 'DEVUELTO')
    if (data) setDevueltos(data)
  }

  useEffect(() => {
    cargarDevueltos()
  }, [])

  // ═══════════════════════════════════════════════════════════════════
  //  BÚSQUEDA DE SCOP CON DEBOUNCE (mín. 4 dígitos)
  // ═══════════════════════════════════════════════════════════════════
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
          .from('tabla_pvo')
          .select('"SCOP", "GUIA"')
          .ilike('"SCOP"', `${scopBusqueda}%`)
          .limit(10)

        if (error) throw error

        const scopsUnicos = []
        const seen = new Set()
        data.forEach(row => {
          if (!seen.has(row.SCOP)) {
            seen.add(row.SCOP)
            scopsUnicos.push({ scop: row.SCOP, guia: row.GUIA })
          }
        })

        setResultadosSCOP(scopsUnicos)
        setMostrarDropdown(scopsUnicos.length > 0)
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
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        if (inputSCOPRef.current && !inputSCOPRef.current.contains(event.target)) {
          setMostrarDropdown(false)
        }
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // ═══════════════════════════════════════════════════════════════════
  //  SELECCIÓN DE SCOP → CARGA PRODUCTOS
  // ═══════════════════════════════════════════════════════════════════
  const seleccionarSCOP = async (scopValor) => {
    setBuscandoSCOP(true)
    setErrorPlanta('')
    setScopBusqueda(scopValor)
    setMostrarDropdown(false)

    try {
      const { data: productos, error } = await supabase
        .from('tabla_pvo')
        .select('"PRODUCTO", "GALONAJE", "GUIA"')
        .eq('"SCOP"', scopValor)

      if (error) throw error

      if (!productos || productos.length === 0) {
        setScopSeleccionado(null)
        return
      }

      const guia = productos[0].GUIA
      const galonajeTotal = productos.reduce((sum, p) => sum + (parseFloat(p.GALONAJE) || 0), 0)

      setScopSeleccionado({
        scop: scopValor,
        guia,
        productos: productos.map(p => ({ nombre: p.PRODUCTO, galonaje: parseFloat(p.GALONAJE) || 0 })),
        galonajeTotal
      })
    } catch (err) {
      console.error('Error cargando productos:', err)
    } finally {
      setBuscandoSCOP(false)
    }
  }

  // ═══════════════════════════════════════════════════════════════════
  //  ANULAR VENTA CAÍDA
  // ═══════════════════════════════════════════════════════════════════
  const anularVenta = async (e) => {
    e.preventDefault()
    setCargandoVenta(true)
    setMensajeVenta('')

    if (!scopSeleccionado) {
      setMensajeVenta('❌ Debes seleccionar un SCOP válido de la lista.')
      setCargandoVenta(false)
      return
    }

    const { data: transaccion, error: errorBusqueda } = await supabase
      .from('transacciones')
      .select('id_transaccion, estado')
      .eq('scop', scopSeleccionado.scop)
      .single()

    if (errorBusqueda || !transaccion) {
      setMensajeVenta('❌ No se encontró ningún viaje con ese SCOP.')
      setCargandoVenta(false)
      return
    }
    if (transaccion.estado === 'ANULADA') {
      setMensajeVenta('⚠️ Este viaje ya fue anulado anteriormente.')
      setCargandoVenta(false)
      return
    }

    const { data, error } = await supabase.rpc('fn_anular_venta_caida', {
      p_id_transaccion: transaccion.id_transaccion,
      p_motivo: motivo
    })

    if (error) {
      setMensajeVenta('❌ Error: ' + error.message)
    } else {
      setMensajeVenta(`✅ ${data}`)
      setScopBusqueda('')
      setScopSeleccionado(null)
      setMotivo('')
      setResultadosSCOP([])
      setErrorPlanta('')
      cargarDevueltos()
    }
    setCargandoVenta(false)
  }

  // ═══════════════════════════════════════════════════════════════════
  //  REPORTAR ROTURA (con foto)
  // ═══════════════════════════════════════════════════════════════════
  const reportarRotura = async (e) => {
    e.preventDefault()
    setCargandoRotura(true)
    setMensajeRotura('')

    if (!fotoRotura) {
      setMensajeRotura('❌ La foto de evidencia es OBLIGATORIA.')
      setCargandoRotura(false)
      return
    }

    const { data: precinto, error: errorBusqueda } = await supabase
      .from('precintos')
      .select('id_precinto, estado')
      .eq('correlativo', correlativoRoto)
      .limit(1)
      .single()

    if (errorBusqueda || !precinto) {
      setMensajeRotura('❌ No se encontró el precinto.')
      setCargandoRotura(false)
      return
    }
    if (precinto.estado !== 'ASIGNADO') {
      setMensajeRotura(`❌ El precinto está ${precinto.estado}. Solo se rompen los ASIGNADOS.`)
      setCargandoRotura(false)
      return
    }

    try {
      const fileExt = fotoRotura.name.split('.').pop()
      const fileName = `${correlativoRoto}_${Date.now()}.${fileExt}`

      const { error: uploadError } = await supabase.storage
        .from('evidencias')
        .upload(fileName, fotoRotura)

      if (uploadError) throw new Error('Error al subir la foto: ' + uploadError.message)

      const { data: urlData } = supabase.storage
        .from('evidencias')
        .getPublicUrl(fileName)

      const fotoUrl = urlData.publicUrl

      const { data, error } = await supabase.rpc('fn_reportar_rotura', {
        p_id_precinto: precinto.id_precinto,
        p_causa: causa,
        p_observacion: `Foto: ${fotoUrl}`
      })

      if (error) throw new Error(error.message)

      if (causa === 'Falla de fábrica') {
        const { error: ncError } = await supabase
          .from('no_conformidades')
          .insert([{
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
      p_id_precinto: id_precinto,
      p_estado_fisico: estado_fisico
    })

    if (error) {
      setMensajeVerificacion('❌ Error: ' + error.message)
    } else {
      setMensajeVerificacion(`✅ ${data}`)
      cargarDevueltos()
    }
  }

  const claseMensaje = (msg) => {
    if (!msg) return ''
    return msg.includes('❌') || msg.includes('⚠️')
      ? 'alert alert-error'
      : 'alert alert-success'
  }

  return (
    <div className="page-container" style={{ maxWidth: '1000px' }}>
      <PageHeader titulo="Gestión de Excepciones" />

      {/* --- DOS TARJETAS LADO A LADO --- */}
      <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', marginBottom: '20px' }}>

        {/* ═══════════════════════════════════════════════════════════════
            TARJETA 1: VENTA CAÍDA (con búsqueda inteligente de SCOP)
        ═══════════════════════════════════════════════════════════════ */}
        <div style={{ flex: '1 1 450px', minWidth: '350px' }}>
          <Card titulo="Anular Venta Caída">
            <form onSubmit={anularVenta}>
              {/* Buscador de SCOP */}
              <div style={{ position: 'relative', marginBottom: '16px' }}>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: 700, fontSize: '13px', color: '#374151' }}>
                  SCOP del viaje *
                </label>
                <input
                  ref={inputSCOPRef}
                  type="text"
                  value={scopBusqueda}
                  onChange={(e) => {
                    const val = e.target.value
                    setScopBusqueda(val)
                    if (scopSeleccionado && val !== scopSeleccionado.scop) {
                      setScopSeleccionado(null)
                      setErrorPlanta('')
                    }
                  }}
                  placeholder="Escribe al menos 4 dígitos del SCOP..."
                  style={{
                    width: '100%', padding: '10px', borderRadius: '8px',
                    border: '1px solid #d1d5db', fontSize: '14px', boxSizing: 'border-box'
                  }}
                  required
                />
                {buscandoSCOP && (
                  <div style={{ position: 'absolute', right: '12px', top: '38px', fontSize: '12px', color: GRIS }}>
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
                      zIndex: 100, maxHeight: '200px', overflowY: 'auto', marginTop: '4px'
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
                        <div style={{ color: GRIS, fontSize: '12px' }}>Planta: {r.guia}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Error de planta (si aplica) */}
              {errorPlanta && (
                <div style={{
                  marginBottom: '16px', padding: '10px 12px', borderRadius: '8px',
                  backgroundColor: '#fef2f2', border: '1px solid #fecaca',
                  color: ROJO, fontSize: '13px', fontWeight: 'bold'
                }}>
                  {errorPlanta}
                </div>
              )}

              {/* Panel de productos (solo si hay SCOP seleccionado) */}
              {scopSeleccionado && !errorPlanta && (
                <div style={{
                  marginBottom: '16px', padding: '14px', borderRadius: '8px',
                  backgroundColor: '#f0f9ff', border: '1px solid #bae6fd'
                }}>
                  <div style={{ fontSize: '13px', fontWeight: 'bold', color: AZUL, marginBottom: '8px', textAlign: 'center' }}>
                    📦 SCOP: {scopSeleccionado.scop}
                  </div>

                  <div style={{ fontSize: '12px', color: GRIS, marginBottom: '10px', textAlign: 'center' }}>
                    Productos asociados ({scopSeleccionado.productos.length}):
                  </div>

                  <div style={{ backgroundColor: 'white', borderRadius: '6px', padding: '10px', marginBottom: '10px' }}>
                    {scopSeleccionado.productos.map((prod, idx) => (
                      <div key={idx} style={{
                        display: 'flex', alignItems: 'center', padding: '6px 0',
                        borderBottom: idx < scopSeleccionado.productos.length - 1 ? '1px solid #f3f4f6' : 'none'
                      }}>
                        <input
                          type="checkbox"
                          checked={true}
                          disabled={true}
                          style={{ marginRight: '10px', width: '16px', height: '16px' }}
                        />
                        <span style={{ flex: 1, fontSize: '13px', color: '#374151' }}>{prod.nombre}</span>
                        <span style={{ fontSize: '13px', fontWeight: 'bold', color: AZUL }}>
                          {prod.galonaje.toLocaleString()} gls
                        </span>
                      </div>
                    ))}
                  </div>

                  <div style={{ fontSize: '14px', fontWeight: 'bold', color: AZUL, textAlign: 'right' }}>
                    Galonaje total: {scopSeleccionado.galonajeTotal.toLocaleString()} gls
                  </div>
                </div>
              )}

              {/* Motivo de anulación */}
              <Input
                label="Motivo *"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Motivo de la anulación"
                required
              />

              <div className="form-actions">
                <Boton
                  tipo="submit"
                  variante="warning"
                  disabled={cargandoVenta || !scopSeleccionado}
                  style={{ width: '100%', opacity: (cargandoVenta || !scopSeleccionado) ? 0.6 : 1 }}
                >
                  {cargandoVenta ? 'Anulando...' : '🚫 Anular Viaje'}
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

        {/* ═══════════════════════════════════════════════════════════════
            TARJETA 2: ROTURA
        ═══════════════════════════════════════════════════════════════ */}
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
                  backgroundColor: '#f8f9fa',
                  padding: '10px',
                  borderRadius: '6px',
                  border: '1px dashed var(--danger-red)'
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
                <Boton
                  tipo="submit"
                  variante="danger"
                  disabled={cargandoRotura}
                  style={{ width: '100%' }}
                >
                  {cargandoRotura ? 'Subiendo...' : '📸 Reportar Rotura'}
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

      {/* ═══════════════════════════════════════════════════════════════
          SECCIÓN 3: DEVOLUCIONES
      ═══════════════════════════════════════════════════════════════ */}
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
                  <Boton
                    variante="success"
                    tamano="sm"
                    onClick={() => verificarIntegridad(p.id_precinto, 'INTACTO')}
                  >
                    ✅ Intacto
                  </Boton>
                  <Boton
                    variante="danger"
                    tamano="sm"
                    onClick={() => verificarIntegridad(p.id_precinto, 'DAÑADO')}
                  >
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
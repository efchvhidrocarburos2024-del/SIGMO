import { useState, useEffect, useRef } from 'react'
import { supabase } from '../supabase'
import toast from 'react-hot-toast'
import { PageHeader, Card, Input, Select, Boton, Spinner } from './ui'

const AZUL = '#0033A0'
const ROJO = '#DC2626'
const VERDE = '#16A34A'
const GRIS = '#6B7280'
const AMBAR = '#92400E'

const OPCIONES_VENTA = [
  { tipo: 'TERCEROS', icono: '🏪', titulo: 'Venta a Terceros' },
  { tipo: 'MAYORISTA', icono: '🤝', titulo: 'Venta entre Mayoristas' },
]

export default function RegistroViajes() {
  const [plantas, setPlantas] = useState([])
  const [idPlanta, setIdPlanta] = useState('')
  const [nombrePlanta, setNombrePlanta] = useState('')
  const [rol, setRol] = useState('')
  const [cargandoPerfil, setCargandoPerfil] = useState(true)

  const rolesGlobales = ['admin_sistema', 'analista_operaciones', 'jefe_operaciones', 'jefe_proyecto']

  const [tipoVenta, setTipoVenta] = useState('')

  const [scopBusqueda, setScopBusqueda] = useState('')
  const [scopSeleccionado, setScopSeleccionado] = useState(null)
  const [resultadosSCOP, setResultadosSCOP] = useState([])
  const [buscandoSCOP, setBuscandoSCOP] = useState(false)
  const [mostrarDropdown, setMostrarDropdown] = useState(false)
  const [errorPlanta, setErrorPlanta] = useState('')

  const [scopManual, setScopManual] = useState('')
  const [errorScopManual, setErrorScopManual] = useState('')
  const [avisoPVO, setAvisoPVO] = useState('')
  const [validandoScopManual, setValidandoScopManual] = useState(false)
  const [observaciones, setObservaciones] = useState('')

  const [cantidad, setCantidad] = useState('')
  const [stockDisponible, setStockDisponible] = useState(null)
  const [cargandoStock, setCargandoStock] = useState(false)
  const [errorStock, setErrorStock] = useState('')

  const [cargando, setCargando] = useState(false)
  const dropdownRef = useRef(null)
  const inputSCOPRef = useRef(null)

  useEffect(() => {
    async function cargarPlantas() {
      const { data } = await supabase.from('plantas').select('*').order('nombre')
      if (data) setPlantas(data)
    }
    cargarPlantas()
  }, [])

  useEffect(() => {
    async function obtenerPerfilUsuario() {
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        const { data: usuarioData } = await supabase
          .from('usuarios')
          .select(`id_planta, roles ( codigo ), plantas ( nombre )`)
          .eq('id_usuario', user.id)
          .single()

        if (usuarioData) {
          const rolUsuario = usuarioData.roles?.codigo?.toLowerCase() || ''
          setRol(rolUsuario)

          if (rolesGlobales.includes(rolUsuario)) {
            const { data: todasPlantas } = await supabase.from('plantas').select('id_planta, nombre').order('nombre')
            if (todasPlantas) {
              setPlantas(todasPlantas)
              setIdPlanta(usuarioData.id_planta || todasPlantas[0]?.id_planta || '')
              setNombrePlanta(usuarioData.plantas?.nombre || todasPlantas[0]?.nombre || '')
            }
          } else {
            if (usuarioData.id_planta) {
              setIdPlanta(usuarioData.id_planta)
              setNombrePlanta(usuarioData.plantas?.nombre || 'Planta Asignada')
            } else {
              const prefijoCorreo = user.email.split('@')[0].replace('planta.', '').toLowerCase()
              const { data: matchPlanta } = await supabase
                .from('plantas')
                .select('id_planta, nombre')
                .ilike('nombre', `%${prefijoCorreo}%`)
                .limit(1)
              if (matchPlanta && matchPlanta.length > 0) {
                setIdPlanta(matchPlanta[0].id_planta)
                setNombrePlanta(matchPlanta[0].nombre)
              }
            }
          }
        }
      }
      setCargandoPerfil(false)
    }
    obtenerPerfilUsuario()
  }, [])

  const handlePlantaChange = (e) => {
    const nuevaId = e.target.value
    setIdPlanta(nuevaId)
    const plantaSeleccionada = plantas.find(p => p.id_planta === nuevaId)
    if (plantaSeleccionada) setNombrePlanta(plantaSeleccionada.nombre)
    setScopSeleccionado(null)
    setScopBusqueda('')
    setErrorPlanta('')
    setResultadosSCOP([])
    setScopManual('')
    setErrorScopManual('')
    setAvisoPVO('')
  }

  const volverASeleccion = () => {
    setTipoVenta('')
    setScopBusqueda('')
    setScopSeleccionado(null)
    setResultadosSCOP([])
    setMostrarDropdown(false)
    setErrorPlanta('')
    setScopManual('')
    setErrorScopManual('')
    setAvisoPVO('')
    setObservaciones('')
    setCantidad('')
    setStockDisponible(null)
    setErrorStock('')
  }

  const cargarProductosSCOP = async (scopValor, guiaScop) => {
    setBuscandoSCOP(true)
    setErrorPlanta('')

    try {
      const { data: productos, error } = await supabase
        .from('tabla_pvo')
        .select('"PRODUCTO", "GALONAJE", "GUIA"')
        .eq('"SCOP"', scopValor)

      if (error) throw error

      if (!productos || productos.length === 0) {
        toast.error('SCOP sin productos registrados')
        setScopSeleccionado(null)
        return
      }

      const plantaSeleccionada = plantas.find(p => p.id_planta === idPlanta)
      const nombrePlantaSel = plantaSeleccionada?.nombre?.toUpperCase().trim() || ''
      const guiaUpper = guiaScop?.toUpperCase().trim() || ''

      if (nombrePlantaSel && guiaUpper && nombrePlantaSel !== guiaUpper) {
        setErrorPlanta(`⛔ El SCOP ${scopValor} corresponde a la planta ${guiaScop}, no a ${plantaSeleccionada?.nombre}`)
        setScopSeleccionado(null)
        return
      }

      setScopSeleccionado({
        scop: scopValor,
        guia: guiaScop,
        productos: productos.map(p => ({ nombre: p.PRODUCTO, galonaje: parseFloat(p.GALONAJE) || 0 })),
        galonajeTotal: productos.reduce((sum, p) => sum + (parseFloat(p.GALONAJE) || 0), 0)
      })
    } catch (err) {
      console.error('Error cargando productos:', err)
      toast.error('No se pudieron cargar los productos del SCOP')
    } finally {
      setBuscandoSCOP(false)
    }
  }

  useEffect(() => {
    if (tipoVenta !== 'TERCEROS') return

    if (scopBusqueda.length < 4) {
      setResultadosSCOP([])
      setMostrarDropdown(false)
      if (scopSeleccionado && scopSeleccionado.scop !== scopBusqueda) {
        setScopSeleccionado(null)
        setErrorPlanta('')
      }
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

        if (scopsUnicos.length === 1) {
          setMostrarDropdown(false)
          setScopBusqueda(scopsUnicos[0].scop)
          await cargarProductosSCOP(scopsUnicos[0].scop, scopsUnicos[0].guia)
        } else if (scopsUnicos.length > 1) {
          setMostrarDropdown(true)
        } else {
          setMostrarDropdown(false)
          setScopSeleccionado(null)
          setErrorPlanta('')
        }
      } catch (err) {
        console.error('Error buscando SCOP:', err)
        setResultadosSCOP([])
        setMostrarDropdown(false)
      } finally {
        setBuscandoSCOP(false)
      }
    }, 300)

    return () => clearTimeout(timer)
  }, [scopBusqueda, idPlanta, tipoVenta])

  useEffect(() => {
    if (tipoVenta !== 'MAYORISTA') return

    if (scopManual.length !== 11) {
      setErrorScopManual('')
      setAvisoPVO('')
      return
    }

    const timer = setTimeout(async () => {
      setValidandoScopManual(true)
      setErrorScopManual('')
      setAvisoPVO('')
      try {
        const { count: activos } = await supabase
          .from('transacciones')
          .select('*', { count: 'exact', head: true })
          .eq('scop', scopManual)
          .eq('estado', 'ASIGNADA')

        if ((activos || 0) > 0) {
          setErrorScopManual('⛔ Ya existe un viaje ACTIVO (ASIGNADA) con este SCOP. No se puede registrar dos veces.')
          return
        }

        const { count: enPVO } = await supabase
          .from('tabla_pvo')
          .select('*', { count: 'exact', head: true })
          .eq('"SCOP"', scopManual)

        if ((enPVO || 0) > 0) {
          setAvisoPVO('⚠️ Este SCOP figura en la tabla PVO: corresponde a una venta a terceros. Regístrala con la opción "Venta a Terceros".')
        }
      } catch (err) {
        console.error('Error validando SCOP manual:', err)
      } finally {
        setValidandoScopManual(false)
      }
    }, 300)

    return () => clearTimeout(timer)
  }, [scopManual, tipoVenta])

  const seleccionarSCOP = async (scopValor, guia) => {
    setScopBusqueda(scopValor)
    setMostrarDropdown(false)
    await cargarProductosSCOP(scopValor, guia)
  }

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

  useEffect(() => {
    if (!idPlanta || !cantidad || parseInt(cantidad) <= 0) {
      setStockDisponible(null)
      setErrorStock('')
      return
    }

    const timer = setTimeout(async () => {
      setCargandoStock(true)
      try {
        const { count, error } = await supabase
          .from('precintos')
          .select('*', { count: 'exact', head: true })
          .eq('id_planta', idPlanta)
          .eq('estado', 'DISPONIBLE')

        if (error) throw error

        setStockDisponible(count || 0)

        const cantNum = parseInt(cantidad)
        if (count < cantNum) {
          setErrorStock(`⛔ Stock insuficiente. Disponibles: ${count}, Requeridos: ${cantNum}`)
        } else {
          setErrorStock('')
        }
      } catch (err) {
        console.error('Error consultando stock:', err)
        setStockDisponible(null)
      } finally {
        setCargandoStock(false)
      }
    }, 300)

    return () => clearTimeout(timer)
  }, [idPlanta, cantidad])

  const registrarViaje = async (e) => {
    e.preventDefault()

    if (!idPlanta) return toast.error('Debe seleccionar una planta.')

    const esMayorista = tipoVenta === 'MAYORISTA'

    if (esMayorista) {
      if (scopManual.length !== 11) return toast.error('El SCOP debe tener exactamente 11 dígitos.')
      if (validandoScopManual) return toast.error('Validando el SCOP, espera un momento.')
      if (errorScopManual) return toast.error('Ya existe un viaje activo con este SCOP.')
      if (avisoPVO) return toast.error('Este SCOP figura en PVO: regístralo como Venta a Terceros.')
    } else {
      if (!scopSeleccionado) return toast.error('Debe seleccionar un SCOP válido.')
      if (errorPlanta) return toast.error('El SCOP no corresponde a la planta seleccionada.')
    }

    const cantNum = parseInt(cantidad)
    if (isNaN(cantNum) || cantNum <= 0) return toast.error('La cantidad debe ser mayor a 0.')
    if (stockDisponible !== null && stockDisponible < cantNum) {
      return toast.error(`Stock insuficiente. Disponibles: ${stockDisponible}`)
    }

    setCargando(true)
    try {
      const { data, error } = await supabase.rpc('fn_registrar_viaje_scop', {
        p_id_planta: idPlanta,
        p_scop: esMayorista ? scopManual : scopSeleccionado.scop,
        p_cantidad: cantNum,
        p_observaciones: esMayorista
          ? (observaciones.trim() || 'Venta entre mayoristas (SCOP manual)')
          : `Galonaje total: ${scopSeleccionado.galonajeTotal} gls`,
        p_tipo_venta: esMayorista ? 'MAYORISTA' : 'TERCEROS',
      })

      if (error) throw error

      const resultado = typeof data === 'string' ? JSON.parse(data) : data

      if (resultado.success) {
        toast.success(`✅ Viaje registrado: ${cantNum} precintos asignados (${resultado.del} a ${resultado.al})`)
        setScopBusqueda('')
        setScopSeleccionado(null)
        setScopManual('')
        setErrorScopManual('')
        setAvisoPVO('')
        setObservaciones('')
        setCantidad('')
        setStockDisponible(null)
        setErrorStock('')
        setErrorPlanta('')
        setResultadosSCOP([])
      } else {
        toast.error(resultado.error || 'Error al registrar el viaje')
      }
    } catch (err) {
      console.error('Error registrando viaje:', err)
      toast.error('Error al registrar el viaje: ' + err.message)
    } finally {
      setCargando(false)
    }
  }

  if (cargandoPerfil) return <Spinner />

  if (!idPlanta && !rolesGlobales.includes(rol)) {
    return (
      <div className="page-container" style={{ maxWidth: '500px' }}>
        <Card>
          <div className="alert alert-warning" style={{ marginBottom: '15px' }}>
            <strong>⚠️ Sin Planta Asignada</strong>
          </div>
          <p style={{ color: 'var(--text-light)', fontSize: '14px', lineHeight: '1.6' }}>
            Tu usuario no tiene una planta vinculada. Contacta al Administrador del Sistema.
          </p>
        </Card>
      </div>
    )
  }

  if (!tipoVenta) {
    return (
      <div className="page-container" style={{ maxWidth: '600px' }}>
        <PageHeader titulo="Registrar Viajes" />

        <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginTop: '24px' }}>
          {OPCIONES_VENTA.map((op) => (
            <div
              key={op.tipo}
              onClick={() => setTipoVenta(op.tipo)}
              style={{
                flex: 1,
                minWidth: '180px',
                backgroundColor: 'white',
                border: '2px solid #e5e7eb',
                borderRadius: '12px',
                padding: '30px 20px',
                textAlign: 'center',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '10px',
                minHeight: '160px',
                transition: 'all 0.2s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = AZUL
                e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,51,160,0.15)'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = '#e5e7eb'
                e.currentTarget.style.boxShadow = 'none'
              }}
            >
              <div style={{ fontSize: '34px' }}>{op.icono}</div>
              <div style={{ fontSize: '15px', fontWeight: 'bold', color: AZUL }}>{op.titulo}</div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  const esMayorista = tipoVenta === 'MAYORISTA'
  const scopListo = esMayorista
    ? scopManual.length === 11 && !errorScopManual && !avisoPVO
    : !!scopSeleccionado && !errorPlanta

  const puedeRegistrar =
    scopListo &&
    cantidad &&
    parseInt(cantidad) > 0 &&
    stockDisponible !== null &&
    stockDisponible >= parseInt(cantidad) &&
    !errorStock &&
    !cargando

  return (
    <div className="page-container" style={{ maxWidth: '600px' }}>
      <PageHeader titulo="Registrar Viajes" />

      <button
        onClick={volverASeleccion}
        style={{
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          padding: 0,
          display: 'block',
          color: AZUL,
          fontWeight: 700,
          fontSize: '13px',
          marginBottom: '10px',
        }}
      >
        ← Cambiar tipo de venta
      </button>

      <Card>
        <form onSubmit={registrarViaje}>
          {rolesGlobales.includes(rol) ? (
            <Select
              label="Seleccionar Planta *"
              value={idPlanta}
              onChange={handlePlantaChange}
              required
              placeholder={null}
              options={plantas.map(p => ({ value: p.id_planta, label: p.nombre }))}
            />
          ) : (
            <div style={{
              color: AZUL, fontSize: '15px', textAlign: 'center', fontWeight: 'bold',
              padding: '12px', backgroundColor: '#eef6ff', borderRadius: '6px', marginBottom: '16px'
            }}>
              Planta: {nombrePlanta}
            </div>
          )}

          {esMayorista ? (
            <>
              <div style={{ position: 'relative', marginBottom: '16px' }}>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: 700, fontSize: '13px', color: '#374151' }}>
                  Código SCOP (11 dígitos) *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={11}
                  value={scopManual}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '')
                    setScopManual(val)
                  }}
                  placeholder="Ingresa los 11 dígitos del SCOP"
                  style={{
                    width: '100%', padding: '10px', borderRadius: '8px',
                    border: '1px solid #d1d5db', fontSize: '14px', boxSizing: 'border-box'
                  }}
                  disabled={cargando}
                />
                {validandoScopManual && (
                  <div style={{ position: 'absolute', right: '12px', top: '38px', fontSize: '12px', color: GRIS }}>
                    🔍 Validando...
                  </div>
                )}
              </div>

              {scopManual.length > 0 && scopManual.length < 11 && !errorScopManual && !avisoPVO && (
                <div style={{ fontSize: '12px', color: GRIS, marginBottom: '16px' }}>
                  ⓘ Faltan {11 - scopManual.length} dígito(s) para completar el SCOP
                </div>
              )}

              {scopManual.length === 11 && scopListo && !validandoScopManual && (
                <div style={{
                  marginBottom: '16px', padding: '10px 12px', borderRadius: '8px',
                  backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0',
                  color: VERDE, fontSize: '13px', fontWeight: 'bold'
                }}>
                  ✓ SCOP completo, listo para registrar
                </div>
              )}

              {errorScopManual && (
                <div style={{
                  marginBottom: '16px', padding: '10px 12px', borderRadius: '8px',
                  backgroundColor: '#fef2f2', border: '1px solid #fecaca',
                  color: ROJO, fontSize: '13px', fontWeight: 'bold'
                }}>
                  {errorScopManual}
                </div>
              )}

              {avisoPVO && (
                <div style={{
                  marginBottom: '16px', padding: '10px 12px', borderRadius: '8px',
                  backgroundColor: '#fffbeb', border: '1px solid #fde68a',
                  color: AMBAR, fontSize: '13px', fontWeight: 'bold'
                }}>
                  {avisoPVO}
                </div>
              )}

              <Input
                label="Observaciones (opcional)"
                type="text"
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                placeholder="Ej. Guía o referencia del despacho"
                maxLength={200}
                disabled={cargando}
              />
            </>
          ) : (
            <>
              <div style={{ position: 'relative', marginBottom: '16px' }}>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: 700, fontSize: '13px', color: '#374151' }}>
                  Código SCOP (11 dígitos) *
                </label>
                <input
                  ref={inputSCOPRef}
                  type="text"
                  maxLength={11}
                  value={scopBusqueda}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, '')
                    setScopBusqueda(val)
                  }}
                  placeholder="Escribe al menos 4 dígitos..."
                  style={{
                    width: '100%', padding: '10px', borderRadius: '8px',
                    border: '1px solid #d1d5db', fontSize: '14px', boxSizing: 'border-box'
                  }}
                  disabled={cargando}
                />
                {buscandoSCOP && (
                  <div style={{ position: 'absolute', right: '12px', top: '38px', fontSize: '12px', color: GRIS }}>
                    🔍 Buscando...
                  </div>
                )}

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
                        onClick={() => seleccionarSCOP(r.scop, r.guia)}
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

              {errorPlanta && (
                <div style={{
                  marginBottom: '16px', padding: '10px 12px', borderRadius: '8px',
                  backgroundColor: '#fef2f2', border: '1px solid #fecaca',
                  color: ROJO, fontSize: '13px', fontWeight: 'bold'
                }}>
                  {errorPlanta}
                </div>
              )}

              {scopSeleccionado && !errorPlanta && (
                <div style={{
                  marginBottom: '16px', padding: '14px', borderRadius: '8px',
                  backgroundColor: '#f0f9ff', border: '1px solid #bae6fd'
                }}>
                  <div style={{ fontSize: '13px', fontWeight: 'bold', color: AZUL, marginBottom: '8px', textAlign: 'center' }}>
                    📦 SCOP: {scopSeleccionado.scop}
                    <span style={{ marginLeft: '8px', color: VERDE, fontWeight: 'normal' }}>✓ Válido para {nombrePlanta}</span>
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
            </>
          )}

          <Input
            label="Cantidad de precintos *"
            type="number"
            value={cantidad}
            onChange={(e) => setCantidad(e.target.value)}
            required
            min="1"
            placeholder="Ej. 10"
            disabled={cargando || !scopListo}
          />

          {scopListo && cantidad && parseInt(cantidad) > 0 && (
            <div style={{ fontSize: '12px', color: GRIS, marginTop: '4px', marginBottom: '16px' }}>
              Se asignarán los próximos {cantidad} correlativos DISPONIBLES de {nombrePlanta}
              {cargandoStock && ' (consultando stock...)'}
            </div>
          )}

          {errorStock && (
            <div style={{
              marginBottom: '16px', padding: '10px 12px', borderRadius: '8px',
              backgroundColor: '#fef2f2', border: '1px solid #fecaca',
              color: ROJO, fontSize: '13px', fontWeight: 'bold'
            }}>
              {errorStock}
            </div>
          )}

          {stockDisponible !== null && !errorStock && cantidad && parseInt(cantidad) > 0 && (
            <div style={{
              marginBottom: '16px', padding: '10px 12px', borderRadius: '8px',
              backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0',
              color: VERDE, fontSize: '13px', fontWeight: 'bold'
            }}>
              ✅ Stock disponible: {stockDisponible} precintos
            </div>
          )}

          <div className="form-actions">
            <Boton
              tipo="submit"
              variante="primary"
              disabled={!puedeRegistrar}
              style={{ width: '100%', opacity: puedeRegistrar ? 1 : 0.6 }}
            >
              {cargando ? '⏳ Registrando...' : '📝 Registrar Viaje y Asignar Precintos'}
            </Boton>
          </div>
        </form>
      </Card>
    </div>
  )
}

import { useState, useEffect } from 'react'
import { supabase } from '../../supabase'
import toast from 'react-hot-toast'
import { Card, Boton } from '../ui'
import { calcularDisponible, fmtGLS } from '../../utils/stock'

export default function ReasignarCuota({ onVolver, rol }) {
  const [plantas, setPlantas] = useState([])
  const [productos, setProductos] = useState([])
  const [plantaSeleccionada, setPlantaSeleccionada] = useState('')
  const [productoSeleccionado, setProductoSeleccionado] = useState('')
  const [cuotasAsesores, setCuotasAsesores] = useState([])
  const [cuotaOrigen, setCuotaOrigen] = useState(null)
  const [cuotaDestino, setCuotaDestino] = useState(null)
  const [cantidad, setCantidad] = useState('')
  const [motivo, setMotivo] = useState('')
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    const cargarCatalogos = async () => {
      const [p, prod] = await Promise.all([
        supabase.from('plantas').select('id_planta, nombre, codigo').eq('activo', true).order('nombre'),
        supabase.from('productos').select('id, nombre, codigo').eq('activo', true).order('nombre'),
      ])
      setPlantas(p.data || [])
      setProductos(prod.data || [])
    }
    cargarCatalogos()
  }, [])

  useEffect(() => {
    if (!plantaSeleccionada || !productoSeleccionado) { setCuotasAsesores([]); return }
    const cargarCuotas = async () => {
      const { data, error } = await supabase
        .from('vw_cuotas_asesor')
        .select('*')
        .eq('id_planta', plantaSeleccionada)
        .eq('id_producto', productoSeleccionado)
        .eq('estado', 'activa')
        .order('fecha_inicio', { ascending: false })
      if (error) { toast.error('Error al cargar cuotas'); return }
      setCuotasAsesores(data || [])
    }
    cargarCuotas()
  }, [plantaSeleccionada, productoSeleccionado])

  const handlePlantaChange = (e) => { setPlantaSeleccionada(e.target.value); setCuotaOrigen(null); setCuotaDestino(null) }
  const handleProductoChange = (e) => { setProductoSeleccionado(e.target.value); setCuotaOrigen(null); setCuotaDestino(null) }

  const handleReasignar = async () => {
    if (!cuotaOrigen || !cuotaDestino) return toast.error('Selecciona cuota origen y destino')
    if (cuotaOrigen.id === cuotaDestino.id) return toast.error('La cuota origen y destino deben ser diferentes')
    if (!cantidad || Number(cantidad) <= 0) return toast.error('Ingresa una cantidad válida')
    if (!motivo.trim()) return toast.error('Ingresa el motivo de la reasignación')

    const disponibleOrigen = calcularDisponible(cuotaOrigen)
    if (Number(cantidad) > disponibleOrigen) {
      return toast.error(`La cantidad excede el disponible en origen (${fmtGLS(disponibleOrigen)} GLS)`)
    }

    setGuardando(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()

      const { error: errOrigen } = await supabase
        .from('cuotas')
        .update({ cantidad_reasignada: Number(cuotaOrigen.cantidad_reasignada || 0) - Number(cantidad) })
        .eq('id', cuotaOrigen.id)
      if (errOrigen) throw errOrigen

      const { error: errDestino } = await supabase
        .from('cuotas')
        .update({ cantidad_reasignada: Number(cuotaDestino.cantidad_reasignada || 0) + Number(cantidad) })
        .eq('id', cuotaDestino.id)
      if (errDestino) throw errDestino

      const { error: errReasig } = await supabase.from('cuotas_reasignaciones').insert({
        id_cuota_origen: cuotaOrigen.id,
        id_cuota_destino: cuotaDestino.id,
        id_asesor_origen: cuotaOrigen.id_asesor,
        id_asesor_destino: cuotaDestino.id_asesor,
        cantidad_reasignada: Number(cantidad),
        motivo: motivo.trim(),
        usuario_admin: user?.id,
      })
      if (errReasig) throw errReasig

      await supabase.from('cuotas_historial').insert([
        { id_cuota: cuotaOrigen.id, accion: 'REASIGNACION', detalle: `Cede ${fmtGLS(cantidad)} GLS a ${cuotaDestino.asesor_nombre}. Motivo: ${motivo}`, usuario_id: user?.id },
        { id_cuota: cuotaDestino.id, accion: 'REASIGNACION', detalle: `Recibe ${fmtGLS(cantidad)} GLS de ${cuotaOrigen.asesor_nombre}. Motivo: ${motivo}`, usuario_id: user?.id },
      ])

      toast.success('Reasignación ejecutada exitosamente')
      setCuotaOrigen(null); setCuotaDestino(null); setCantidad(''); setMotivo('')
      const { data } = await supabase.from('vw_cuotas_asesor').select('*')
        .eq('id_planta', plantaSeleccionada).eq('id_producto', productoSeleccionado).eq('estado', 'activa')
      setCuotasAsesores(data || [])
    } catch (error) {
      toast.error('Error al reasignar: ' + error.message)
    } finally {
      setGuardando(false)
    }
  }

  const opcionCuota = (c) =>
    `${c.asesor_nombre} · ${c.fecha_inicio} · ${fmtGLS(calcularDisponible(c))} GLS disp.`

  return (
    <Card style={{ padding: '30px', maxWidth: '1000px', margin: '0 auto' }}>
      <h2 style={{ color: '#0033A0', marginBottom: '20px', textAlign: 'center' }}>Reasignar Cuota entre Asesores</h2>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
        <div>
          <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', fontSize: '14px' }}>Planta *</label>
          <select value={plantaSeleccionada} onChange={handlePlantaChange}
            style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', backgroundColor: 'white', color: 'black' }}>
            <option value="">-- Seleccionar planta --</option>
            {plantas.map((p) => <option key={p.id_planta} value={p.id_planta}>{p.nombre}</option>)}
          </select>
        </div>
        <div>
          <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', fontSize: '14px' }}>Producto *</label>
          <select value={productoSeleccionado} onChange={handleProductoChange}
            style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', backgroundColor: 'white', color: 'black' }}>
            <option value="">-- Seleccionar producto --</option>
            {productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </div>
      </div>

      {plantaSeleccionada && productoSeleccionado && (
        <>
          <hr style={{ margin: '30px 0', border: 'none', borderTop: '2px solid #e5e7eb' }} />
          {cuotasAsesores.length === 0 ? (
            <p style={{ textAlign: 'center', padding: '40px', color: '#6b7280' }}>⚠️ No hay cuotas de asesores para esta planta y producto.</p>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', fontSize: '14px', color: '#dc2626' }}>📤 Cuota Origen (de donde se resta) *</label>
                  <select value={cuotaOrigen?.id || ''} onChange={(e) => setCuotaOrigen(cuotasAsesores.find((c) => c.id === e.target.value))}
                    style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', backgroundColor: 'white', color: 'black' }}>
                    <option value="">-- Seleccionar --</option>
                    {cuotasAsesores.map((c) => <option key={c.id} value={c.id}>{opcionCuota(c)}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', fontSize: '14px', color: '#059669' }}>📥 Cuota Destino (a donde se suma) *</label>
                  <select value={cuotaDestino?.id || ''} onChange={(e) => setCuotaDestino(cuotasAsesores.find((c) => c.id === e.target.value))}
                    style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', backgroundColor: 'white', color: 'black' }}>
                    <option value="">-- Seleccionar --</option>
                    {cuotasAsesores.map((c) => <option key={c.id} value={c.id}>{opcionCuota(c)}</option>)}
                  </select>
                </div>
              </div>

              {cuotaOrigen && cuotaDestino && cuotaOrigen.id !== cuotaDestino.id && (
                <div style={{ background: '#f0f9ff', padding: '15px', borderRadius: '8px', marginBottom: '20px', border: '1px solid #bae6fd' }}>
                  <h4 style={{ margin: '0 0 10px 0', color: '#0033A0' }}>📋 Resumen de la reasignación</h4>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', fontSize: '13px' }}>
                    <p style={{ margin: 0 }}><strong>De:</strong> {cuotaOrigen.asesor_nombre}</p>
                    <p style={{ margin: 0 }}><strong>Para:</strong> {cuotaDestino.asesor_nombre}</p>
                    <p style={{ margin: 0, color: '#dc2626' }}><strong>Disponible origen:</strong> {fmtGLS(calcularDisponible(cuotaOrigen))} GLS</p>
                    <p style={{ margin: 0, color: '#059669' }}><strong>Disponible destino:</strong> {fmtGLS(calcularDisponible(cuotaDestino))} GLS</p>
                  </div>
                </div>
              )}

              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', fontSize: '14px' }}>Cantidad a reasignar (GLS) *</label>
                <input type="number" step="0.01" value={cantidad} onChange={(e) => setCantidad(e.target.value)} placeholder="0.00"
                  style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', backgroundColor: 'white', color: 'black', boxSizing: 'border-box' }} />
              </div>

              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', fontSize: '14px' }}>Motivo de la reasignación *</label>
                <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} placeholder="Ej: Ajuste por demanda, redistribución de zona…"
                  style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', backgroundColor: 'white', color: 'black', resize: 'vertical', boxSizing: 'border-box' }} />
              </div>

              <div style={{ display: 'flex', gap: '15px', marginTop: '20px' }}>
                <Boton variante="outline" onClick={onVolver}>Cancelar</Boton>
                <Boton variante="danger" onClick={handleReasignar} disabled={guardando} style={{ marginLeft: 'auto' }}>
                  {guardando ? 'Procesando…' : '🔄 Ejecutar Reasignación'}
                </Boton>
              </div>
            </>
          )}
        </>
      )}

      {!plantaSeleccionada && !productoSeleccionado && (
        <div style={{ textAlign: 'center', padding: '40px', color: '#6b7280' }}>
          <p style={{ fontSize: '16px', marginBottom: '10px' }}>⚠️ Completa los campos obligatorios para continuar</p>
          <p style={{ fontSize: '14px' }}>Selecciona Planta y Producto</p>
        </div>
      )}
    </Card>
  )
}
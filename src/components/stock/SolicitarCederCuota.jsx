import { useState, useEffect } from 'react'
import { supabase } from '../../supabase'
import toast from 'react-hot-toast'
import { Card, Boton } from '../ui'
import { calcularDisponible, fmtGLS } from '../../utils/stock'

export default function SolicitarCederCuota({ onVolver, rol, sesion }) {
  const [modo, setModo] = useState('solicitar') // 'solicitar' | 'ceder'
  const [todasCuotas, setTodasCuotas] = useState([])
  const [cuotaOrigen, setCuotaOrigen] = useState(null)
  const [asesorReceptor, setAsesorReceptor] = useState('')
  const [cuotaDestino, setCuotaDestino] = useState(null)
  const [cantidad, setCantidad] = useState('')
  const [motivo, setMotivo] = useState('')
  const [guardando, setGuardando] = useState(false)

  const yo = sesion?.user?.id

  useEffect(() => {
    const cargar = async () => {
      const { data, error } = await supabase
        .from('vw_cuotas_asesor')
        .select('*')
        .eq('estado', 'activa')
        .order('fecha_inicio', { ascending: false })
      if (error) { toast.error('Error al cargar cuotas'); return }
      setTodasCuotas(data || [])
    }
    cargar()
  }, [])

  const misCuotas = todasCuotas.filter((c) => c.id_asesor === yo)
  const origenOptions = modo === 'solicitar'
    ? todasCuotas.filter((c) => c.id_asesor !== yo)
    : misCuotas

  const receptores = [...new Map(
    todasCuotas.filter((c) => c.id_asesor !== yo).map((c) => [c.id_asesor, c.asesor_nombre])
  ).entries()].map(([id, nombre]) => ({ id, nombre }))

  const destinoOptions = !cuotaOrigen ? [] : modo === 'solicitar'
    ? misCuotas.filter((c) => c.id_producto === cuotaOrigen.id_producto && c.id_planta === cuotaOrigen.id_planta)
    : todasCuotas.filter((c) =>
        c.id_asesor === asesorReceptor &&
        c.id_producto === cuotaOrigen.id_producto &&
        c.id_planta === cuotaOrigen.id_planta)

  const cambiarModo = (m) => {
    setModo(m); setCuotaOrigen(null); setCuotaDestino(null); setAsesorReceptor(''); setCantidad(''); setMotivo('')
  }

  const opcionCuota = (c) =>
    `${c.asesor_nombre} · ${c.producto_nombre} · ${c.fecha_inicio} · ${fmtGLS(calcularDisponible(c))} GLS disp.`

  const guardar = async () => {
    if (!yo) return toast.error('No se pudo identificar tu sesión. Vuelve a iniciar sesión.')
    if (!cuotaOrigen || !cuotaDestino) return toast.error('Selecciona cuota origen y destino')
    if (cuotaOrigen.id === cuotaDestino.id) return toast.error('Origen y destino deben ser cuotas diferentes')
    if (!cantidad || Number(cantidad) <= 0) return toast.error('Ingresa una cantidad válida')
    if (!motivo.trim()) return toast.error('Ingresa el motivo')
    const disponible = calcularDisponible(cuotaOrigen)
    if (Number(cantidad) > disponible) return toast.error(`Excede el disponible del origen (${fmtGLS(disponible)} GLS)`)

    setGuardando(true)
    try {
      const { error } = await supabase.from('cuotas_solicitudes').insert({
        id_cuota_origen: cuotaOrigen.id,
        id_cuota_destino: cuotaDestino.id,
        id_asesor_solicitante: yo,
        id_asesor_cedente: cuotaOrigen.id_asesor,
        cantidad_solicitada: Number(cantidad),
        motivo: motivo.trim(),
        estado: 'pendiente',
      })
      if (error) throw error

      await supabase.from('cuotas_historial').insert({
        id_cuota: cuotaOrigen.id,
        accion: 'SOLICITUD',
        detalle: `${modo === 'solicitar' ? 'Solicitud recibida' : 'Cesión ofrecida'} de ${fmtGLS(cantidad)} GLS hacia ${cuotaDestino.asesor_nombre}. Motivo: ${motivo}`,
        usuario_id: yo,
      })

      toast.success(modo === 'solicitar'
        ? 'Solicitud enviada. Queda pendiente de aprobación.'
        : 'Cesión enviada. Queda pendiente de aprobación.')
      setCuotaOrigen(null); setCuotaDestino(null); setAsesorReceptor(''); setCantidad(''); setMotivo('')
    } catch (e) {
      toast.error('Error: ' + e.message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Card style={{ padding: '30px', maxWidth: '900px', margin: '0 auto' }}>
      <h2 style={{ color: '#0033A0', marginBottom: '20px', textAlign: 'center' }}>Solicitar / Ceder Cuota</h2>

      <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', justifyContent: 'center' }}>
        <Boton variante={modo === 'solicitar' ? 'primary' : 'outline'} onClick={() => cambiarModo('solicitar')}>📥 Solicitar más cuota</Boton>
        <Boton variante={modo === 'ceder' ? 'primary' : 'outline'} onClick={() => cambiarModo('ceder')}>📤 Ceder parte de mi cuota</Boton>
      </div>

      <div style={{ background: '#f0f9ff', padding: '12px 15px', borderRadius: '8px', marginBottom: '20px', fontSize: '13px', color: '#0033A0' }}>
        {modo === 'solicitar'
          ? '📥 Estás pidiendo galones de la cuota de OTRO asesor hacia una cuota tuya del mismo producto y planta.'
          : '📤 Estás ofreciendo galones de una cuota tuya hacia la cuota de OTRO asesor del mismo producto y planta.'}
      </div>

      <div style={{ display: 'grid', gap: '16px' }}>
        <div>
          <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', fontSize: '14px' }}>
            {modo === 'solicitar' ? 'Cuota de origen (de quién pido) *' : 'Mi cuota de origen (de dónde sale) *'}
          </label>
          <select value={cuotaOrigen?.id || ''} onChange={(e) => { setCuotaOrigen(todasCuotas.find((c) => c.id === e.target.value)); setCuotaDestino(null) }}
            style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', backgroundColor: 'white', color: 'black' }}>
            <option value="">-- Seleccionar --</option>
            {origenOptions.map((c) => <option key={c.id} value={c.id}>{opcionCuota(c)}</option>)}
          </select>
        </div>

        {modo === 'ceder' && (
          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', fontSize: '14px' }}>Asesor receptor *</label>
            <select value={asesorReceptor} onChange={(e) => { setAsesorReceptor(e.target.value); setCuotaDestino(null) }}
              style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', backgroundColor: 'white', color: 'black' }}>
              <option value="">-- Seleccionar asesor --</option>
              {receptores.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
            </select>
          </div>
        )}

        <div>
          <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', fontSize: '14px' }}>
            {modo === 'solicitar' ? 'Mi cuota destino (a dónde entra) *' : 'Cuota destino del receptor *'}
          </label>
          <select value={cuotaDestino?.id || ''} onChange={(e) => setCuotaDestino(todasCuotas.find((c) => c.id === e.target.value))}
            disabled={!cuotaOrigen || (modo === 'ceder' && !asesorReceptor)}
            style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', backgroundColor: (!cuotaOrigen || (modo === 'ceder' && !asesorReceptor)) ? '#f3f4f6' : 'white', color: 'black' }}>
            <option value="">-- Seleccionar --</option>
            {destinoOptions.map((c) => <option key={c.id} value={c.id}>{opcionCuota(c)}</option>)}
          </select>
          {cuotaOrigen && destinoOptions.length === 0 && (
            <small style={{ color: '#b91c1c', fontSize: '12px' }}>
              {modo === 'solicitar'
                ? 'No tienes una cuota tuya del mismo producto y planta para recibir estos galones.'
                : 'El receptor no tiene una cuota del mismo producto y planta.'}
            </small>
          )}
        </div>

        {cuotaOrigen && (
          <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '12px 15px', fontSize: '13px' }}>
            <strong>Origen:</strong> {cuotaOrigen.asesor_nombre} · {cuotaOrigen.planta_nombre} · {cuotaOrigen.producto_nombre}<br />
            <span style={{ color: '#dc2626', fontWeight: 700 }}>Disponible: {fmtGLS(calcularDisponible(cuotaOrigen))} GLS</span>
          </div>
        )}

        <div>
          <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', fontSize: '14px' }}>Cantidad (GLS) *</label>
          <input type="number" step="0.01" value={cantidad} onChange={(e) => setCantidad(e.target.value)} placeholder="0.00"
            style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', backgroundColor: 'white', color: 'black', boxSizing: 'border-box' }} />
        </div>

        <div>
          <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', fontSize: '14px' }}>Motivo *</label>
          <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3}
            placeholder="Ej: Aumento de demanda en mi zona / exceso de cuota asignada…"
            style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', backgroundColor: 'white', color: 'black', resize: 'vertical', boxSizing: 'border-box' }} />
        </div>
      </div>

      <div style={{ display: 'flex', gap: '15px', marginTop: '24px' }}>
        <Boton variante="outline" onClick={onVolver}>Cancelar</Boton>
        <Boton variante="primary" onClick={guardar} disabled={guardando} style={{ marginLeft: 'auto' }}>
          {guardando ? 'Enviando…' : modo === 'solicitar' ? '📥 Enviar Solicitud' : '📤 Enviar Cesión'}
        </Boton>
      </div>
    </Card>
  )
}
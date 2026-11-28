import { useState } from 'react'
import { supabase } from '../../../supabase'
import toast from 'react-hot-toast'
import { Boton } from '../../ui'
import { inputS, labelS, overlayS, modalS, fmtGLS, calcularDisponible, validarRangoFechas } from '../../../utils/stock'

export default function ModalOtorgar({ fila, onCerrar, onGuardado }) {
  const [tipo, setTipo] = useState('ADICIONAL')
  const [cantidad, setCantidad] = useState('')
  const [motivo, setMotivo] = useState('')
  const [referencia, setReferencia] = useState('')
  const [cargoIni, setCargoIni] = useState('')
  const [cargoFin, setCargoFin] = useState('')
  const [guardando, setGuardando] = useState(false)

  const monto = Number(cantidad || 0)
  const nuevoDisponible = calcularDisponible(fila) + monto

  const guardar = async () => {
    if (monto <= 0) return toast.error('La cantidad debe ser mayor a 0')
    if (!motivo.trim()) return toast.error('El motivo es obligatorio')
    if (tipo === 'ADELANTO') {
      if (!validarRangoFechas(cargoIni, cargoFin)) return toast.error('Período de cargo inválido')
      if (new Date(cargoIni) < new Date(new Date().toDateString())) return toast.error('El período de cargo debe ser futuro')
    }
    setGuardando(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      const { error } = await supabase.from('cuotas_movimientos_proveedor').insert({
        id_cuota: fila.id, tipo, cantidad: monto, motivo: motivo.trim(),
        referencia_proveedor: referencia.trim() || null,
        periodo_cargo_inicio: tipo === 'ADELANTO' ? cargoIni : null,
        periodo_cargo_fin: tipo === 'ADELANTO' ? cargoFin : null,
        estado: 'aplicado', usuario_id: user?.id,
      })
      if (error) throw error

      const campo = tipo === 'ADICIONAL' ? 'cantidad_adicional' : 'cantidad_adelanto'
      const { error: errUpd } = await supabase.from('cuotas')
        .update({ [campo]: Number(fila[campo] || 0) + monto })
        .eq('id', fila.id)
      if (errUpd) throw errUpd

      await supabase.from('cuotas_historial').insert({
        id_cuota: fila.id, accion: tipo,
        detalle: `${tipo === 'ADICIONAL' ? 'Adicional' : 'Adelanto'} de ${fmtGLS(monto)} GLS otorgado por el proveedor. ${motivo}`,
        usuario_id: user?.id,
      })
      toast.success(`${tipo === 'ADICIONAL' ? 'Adicional' : 'Adelanto'} aplicado correctamente`)
      onGuardado()
    } catch (e) {
      toast.error('Error: ' + e.message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div style={overlayS}>
      <div style={{ ...modalS, maxWidth: '520px' }}>
        <h3 style={{ margin: '0 0 6px', color: '#0033A0', fontSize: '20px' }}>➕ Otorgar Adicional / Adelanto</h3>
        <p style={{ margin: '0 0 18px', fontSize: '13px', color: '#6b7280' }}>
          {fila.planta_nombre} · {fila.producto_nombre || fila.grupo_producto_nombre} · {fila.asesor_nombre || 'Cuota de planta'}
        </p>

        <div style={{ display: 'flex', gap: '10px', marginBottom: '14px' }}>
          {['ADICIONAL', 'ADELANTO'].map((t) => (
            <button key={t} onClick={() => setTipo(t)} style={{
              flex: 1, padding: '10px', borderRadius: '8px', cursor: 'pointer', fontWeight: 800, fontSize: '13px',
              border: tipo === t ? '2px solid #0033A0' : '1px solid #d1d5db',
              background: tipo === t ? '#EFF6FF' : 'white', color: tipo === t ? '#0033A0' : '#374151',
            }}>{t === 'ADICIONAL' ? 'Adicional' : 'Adelanto'}</button>
          ))}
        </div>

        <div style={{ display: 'grid', gap: '14px' }}>
          <div><label style={labelS}>Cantidad (GLS) *</label><input type="number" step="0.01" style={inputS} value={cantidad} onChange={(e) => setCantidad(e.target.value)} /></div>
          <div><label style={labelS}>Motivo *</label><textarea rows={2} style={inputS} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. Refuerzo semana 48 por parada Pampilla" /></div>
          <div><label style={labelS}>Referencia del proveedor</label><input style={inputS} value={referencia} onChange={(e) => setReferencia(e.target.value)} placeholder="Correo / carta / código" /></div>
          {tipo === 'ADELANTO' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div><label style={labelS}>Período de cargo (inicio) *</label><input type="date" style={inputS} value={cargoIni} onChange={(e) => setCargoIni(e.target.value)} /></div>
              <div><label style={labelS}>Período de cargo (fin) *</label><input type="date" style={inputS} value={cargoFin} onChange={(e) => setCargoFin(e.target.value)} /></div>
            </div>
          )}
        </div>

        <div style={{ marginTop: '16px', background: '#F0F9FF', border: '1px solid #BAE6FD', borderRadius: '8px', padding: '12px', fontSize: '13px' }}>
          Disponible actual: <strong>{fmtGLS(calcularDisponible(fila))} GLS</strong> → Nuevo disponible: <strong style={{ color: '#0033A0' }}>{fmtGLS(nuevoDisponible)} GLS</strong>
        </div>

        <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
          <Boton variante="outline" onClick={onCerrar} style={{ flex: 1 }} disabled={guardando}>Cancelar</Boton>
          <Boton variante="success" onClick={guardar} style={{ flex: 2 }} disabled={guardando}>{guardando ? 'Aplicando…' : 'Aplicar otorgamiento'}</Boton>
        </div>
      </div>
    </div>
  )
}
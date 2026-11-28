import { useState } from 'react'
import { supabase } from '../../../supabase'
import toast from 'react-hot-toast'
import { Boton } from '../../ui'
import { inputS, labelS, overlayS } from '../../../utils/stock'

export default function ModalAnular({ fila, esBdc, rol, onCerrar, onGuardado }) {
  const [motivo, setMotivo] = useState('')
  const [guardando, setGuardando] = useState(false)

  const anular = async () => {
    if (!motivo.trim()) return toast.error('El motivo de anulación es obligatorio')
    setGuardando(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      const tabla = esBdc ? 'bdc' : 'cuotas'
      const hist = esBdc ? 'bdc_historial' : 'cuotas_historial'
      const { error } = await supabase.from(tabla).update({ estado: esBdc ? 'cancelado' : 'cancelada' }).eq('id', fila.id)
      if (error) throw error
      await supabase.from(hist).insert({
        [esBdc ? 'id_bdc' : 'id_cuota']: fila.id,
        accion: 'CANCELACION', detalle: `Anulación: ${motivo.trim()}`, usuario_id: user?.id,
      })
      toast.success('Registro anulado correctamente')
      onGuardado()
    } catch (e) {
      toast.error('Error: ' + e.message)
    } finally {
      setGuardando(false)
    }
  }

  const eliminarFisico = async () => {
    if (!window.confirm('Se eliminará DEFINITIVAMENTE el registro y fallará si tiene movimientos dependientes. ¿Continuar?')) return
    setGuardando(true)
    try {
      const { error } = await supabase.from(esBdc ? 'bdc' : 'cuotas').delete().eq('id', fila.id)
      if (error) throw error
      toast.success('Registro eliminado')
      onGuardado()
    } catch (e) {
      toast.error('No se pudo eliminar: ' + e.message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div style={overlayS}>
      <div style={{ backgroundColor: 'white', padding: '28px', borderRadius: '12px', width: '100%', maxWidth: '460px' }}>
        <h3 style={{ margin: '0 0 8px', color: '#B91C1C', fontSize: '20px' }}>🚫 Anular registro</h3>
        <p style={{ margin: '0 0 16px', fontSize: '13px', color: '#6b7280' }}>
          {fila.planta_nombre} · {fila.producto_nombre || fila.grupo_producto_nombre} · {fila.fecha_inicio} → {fila.fecha_fin}
        </p>
        <label style={labelS}>Motivo de anulación *</label>
        <textarea rows={3} style={inputS} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. Error de digitación, contrato sustituido…" />
        <div style={{ display: 'flex', gap: '10px', marginTop: '18px' }}>
          <Boton variante="outline" onClick={onCerrar} style={{ flex: 1 }} disabled={guardando}>Cancelar</Boton>
          <Boton variante="danger" onClick={anular} style={{ flex: 2 }} disabled={guardando}>Anular (soft-delete)</Boton>
        </div>
        {rol === 'admin_sistema' && (
          <button onClick={eliminarFisico} disabled={guardando} style={{ marginTop: '12px', width: '100%', padding: '10px', borderRadius: '8px', border: '1px dashed #B91C1C', background: 'white', color: '#B91C1C', fontWeight: 700, cursor: 'pointer', fontSize: '12px' }}>
            ⚠️ Eliminar definitivamente (solo ADMIN_SISTEMA)
          </button>
        )}
      </div>
    </div>
  )
}
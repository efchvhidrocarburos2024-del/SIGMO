import React, { useState, useEffect } from 'react'
import { supabase } from '../../../supabase'
import toast from 'react-hot-toast'
import { Boton } from '../../ui'
import { inputS, labelS, overlayS, modalS, calcularBDO, validarRangoFechas, diffCampos } from '../../../utils/stock'

const CAMPOS_DIFF = ['fecha_inicio','fecha_fin','dias_calendario','dias_operativos','bdc']

class Limite extends React.Component {
  constructor(p) { super(p); this.state = { err: null } }
  static getDerivedStateFromError(err) { return { err } }
  render() {
    if (this.state.err) {
      return (
        <div style={{ padding: '20px', background: '#FEE2E2', border: '1px solid #FCA5A5', borderRadius: '8px', fontSize: '12px', color: '#991B1B', maxHeight: '300px', overflow: 'auto', whiteSpace: 'pre-wrap' }}>
          <strong>Error en ModalEditarBDC:</strong> {String(this.state.err.message)}{'\n'}{String(this.state.err.stack)}
        </div>
      )
    }
    return this.props.children
  }
}

function normalizar(fila, copia) {
  const base = copia ? { ...fila, id: null, fecha_inicio: '', fecha_fin: '', estado: 'activo' } : { ...fila }
  return {
    ...base,
    dias_calendario: Number(base.dias_calendario || 0),
    dias_operativos: Number(base.dias_operativos || 0),
    bdc: Number(base.bdc || 0),
    bdo: Number(base.bdo || 0),
  }
}

function Contenido({ fila, copia, onCerrar, onGuardado }) {
  const [form, setForm] = useState(null)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!fila) return
    setForm(normalizar(fila, copia))
  }, [fila, copia])

  if (!form) return null
  const set = (k, v) => setForm((f) => (f ? { ...f, [k]: v } : f))
  const bdo = calcularBDO(form.bdc, form.dias_calendario, form.dias_operativos)

  const guardar = async () => {
    if (!validarRangoFechas(form.fecha_inicio, form.fecha_fin)) return toast.error('Rango de fechas inválido')
    if (Number(form.dias_operativos) > Number(form.dias_calendario)) return toast.error('Días operativos no puede superar días calendario')
    if (Number(form.dias_calendario) <= 0 || Number(form.dias_operativos) <= 0) return toast.error('Los días deben ser mayores a 0')
    if (Number(form.bdc) < 0) return toast.error('BDC no puede ser negativo')

    setGuardando(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      const payload = {
        fecha_inicio: form.fecha_inicio, fecha_fin: form.fecha_fin,
        dias_calendario: Number(form.dias_calendario), dias_operativos: Number(form.dias_operativos),
        bdc: Number(form.bdc), bdo,
      }
      let idFinal = form.id
      if (copia) {
        const { data, error } = await supabase.from('bdc').insert({
          ...payload, id_planta: form.id_planta, id_proveedor: form.id_proveedor,
          id_grupo_producto: form.id_grupo_producto, estado: 'activo', creado_por: user?.id,
        }).select()
        if (error) throw error
        idFinal = data[0].id
        await supabase.from('bdc_historial').insert({ id_bdc: idFinal, accion: 'REGISTRO', detalle: `Duplicado del BDC ${fila.id}`, usuario_id: user?.id })
      } else {
        const { error } = await supabase.from('bdc').update(payload).eq('id', form.id)
        if (error) throw error
        await supabase.from('bdc_historial').insert({
          id_bdc: form.id, accion: 'ACTUALIZACION', detalle: 'Edición de registro BDC',
          campos_modificados: diffCampos(fila, payload, CAMPOS_DIFF), usuario_id: user?.id,
        })
      }
      toast.success(copia ? 'BDC duplicado correctamente' : 'BDC actualizado correctamente')
      onGuardado()
    } catch (e) {
      toast.error('Error: ' + e.message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div style={overlayS}>
      <div style={modalS}>
        <h3 style={{ margin: '0 0 18px', color: '#0033A0', fontSize: '20px' }}>{copia ? 'Duplicar BDC' : 'Editar BDC'}</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
          <div><label style={labelS}>Fecha inicio *</label><input type="date" style={inputS} value={form.fecha_inicio} onChange={(e) => set('fecha_inicio', e.target.value)} /></div>
          <div><label style={labelS}>Fecha fin *</label><input type="date" style={inputS} value={form.fecha_fin} onChange={(e) => set('fecha_fin', e.target.value)} /></div>
          <div><label style={labelS}>Días calendario *</label><input type="number" style={inputS} value={form.dias_calendario} onChange={(e) => set('dias_calendario', e.target.value)} /></div>
          <div><label style={labelS}>Días operativos *</label><input type="number" style={inputS} value={form.dias_operativos} onChange={(e) => set('dias_operativos', e.target.value)} /></div>
          <div><label style={labelS}>BDC *</label><input type="number" step="0.01" style={inputS} value={form.bdc} onChange={(e) => set('bdc', e.target.value)} /></div>
          <div><label style={labelS}>BDO (auto)</label><input type="number" step="0.01" style={{ ...inputS, background: '#f3f4f6' }} value={bdo} readOnly /></div>
        </div>
        <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
          <Boton variante="outline" onClick={onCerrar} style={{ flex: 1 }} disabled={guardando}>Cancelar</Boton>
          <Boton variante="primary" onClick={guardar} style={{ flex: 2 }} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar cambios'}</Boton>
        </div>
      </div>
    </div>
  )
}

export default function ModalEditarBDC(props) {
  return <Limite><Contenido {...props} /></Limite>
}
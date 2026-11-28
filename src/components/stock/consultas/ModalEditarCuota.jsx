import { useState, useEffect } from 'react'
import { supabase } from '../../../supabase'
import toast from 'react-hot-toast'
import { Boton } from '../../ui'
import {
  inputS, labelS, overlayS, modalS, fmtGLS, calcularDisponible,
  ajustarFechasPorTipo, validarRangoFechas, solapan, diffCampos,
} from '../../../utils/stock'
import React from 'react'

const CAMPOS_DIFF = ['cantidad','fecha_inicio','fecha_fin','tipo_cuota','observaciones','compensacion','id_planta_alterna','cantidad_compensada']

// ── ErrorBoundary interno: muestra el stack real si algo falla ──
class Limite extends React.Component {
  constructor(p) { super(p); this.state = { err: null } }
  static getDerivedStateFromError(err) { return { err } }
  render() {
    if (this.state.err) {
      return (
        <div style={{ padding: '20px', background: '#FEE2E2', border: '1px solid #FCA5A5', borderRadius: '8px', fontSize: '12px', color: '#991B1B', maxHeight: '300px', overflow: 'auto', whiteSpace: 'pre-wrap' }}>
          <strong>Error en ModalEditarCuota:</strong> {String(this.state.err.message)}{'\n'}{String(this.state.err.stack)}
        </div>
      )
    }
    return this.props.children
  }
}

// ── Normaliza la fila para evitar tipos inesperados ──
function normalizar(fila, copia) {
  const base = copia
    ? { ...fila, id: null, fecha_inicio: '', fecha_fin: '', estado: 'activa' }
    : { ...fila }
  return {
    ...base,
    cantidad: Number(base.cantidad || 0),
    cantidad_reasignada: Number(base.cantidad_reasignada || 0),
    cantidad_adicional: Number(base.cantidad_adicional || 0),
    cantidad_adelanto: Number(base.cantidad_adelanto || 0),
    cantidad_compensada: Number(base.cantidad_compensada || 0),
    observaciones: String(base.observaciones ?? '1'),
    compensacion: base.compensacion === true || base.compensacion === 'true',
    tipo_cuota: base.tipo_cuota || 'Bolsa',
  }
}

function Contenido({ fila, copia, tipo, plantas, onCerrar, onGuardado }) {
  const [form, setForm] = useState(null)
  const [comprometido, setComprometido] = useState(null)
  const [disponiblePlanta, setDisponiblePlanta] = useState(null)
  const [avisoSolape, setAvisoSolape] = useState('')
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!fila) return
    setForm(normalizar(fila, copia))
  }, [fila, copia])

  const set = (k, v) => {
    setForm((f) => {
      if (!f) return f
      const n = { ...f, [k]: v }
      if (k === 'tipo_cuota' || k === 'fecha_inicio') {
        const aj = ajustarFechasPorTipo(n.tipo_cuota, n.fecha_inicio, n.fecha_fin)
        n.fecha_inicio = aj.inicio
        n.fecha_fin = aj.fin
      }
      return n
    })
  }

  useEffect(() => {
    if (!form || !form.id_planta || !form.id_producto || !form.fecha_inicio || !form.fecha_fin) return
    let vivo = true
    const cargar = async () => {
      try {
        const { data } = await supabase.from('cuotas')
          .select('id, tipo_registro, cantidad, cantidad_reasignada, cantidad_adicional, cantidad_adelanto')
          .eq('id_planta', form.id_planta).eq('id_producto', form.id_producto)
          .eq('estado', 'activa')
          .lte('fecha_inicio', form.fecha_fin).gte('fecha_fin', form.fecha_inicio)
        if (!vivo || !data) return
        const otras = data.filter((d) => d.id !== form.id)
        if (tipo === 'planta') {
          setComprometido(otras.filter((d) => d.tipo_registro === 'asesor').reduce((s, d) => s + calcularDisponible(d), 0))
        } else {
          const plantasQ = otras.filter((d) => d.tipo_registro === 'planta')
          const hermanas = otras.filter((d) => d.tipo_registro === 'asesor')
          const totalPlanta = plantasQ.reduce((s, d) => s + calcularDisponible(d), 0)
          const sumaHermanas = hermanas.reduce((s, d) => s + calcularDisponible(d), 0)
          setDisponiblePlanta(plantasQ.length ? totalPlanta - sumaHermanas : null)
        }
        setAvisoSolape(otras.length ? `Existen ${otras.length} cuota(s) activa(s) con período solapado para esta planta y producto.` : '')
      } catch (e) {
        console.warn('No se pudo calcular el resumen:', e?.message)
      }
    }
    cargar()
    return () => { vivo = false }
  }, [form?.id_planta, form?.id_producto, form?.fecha_inicio, form?.fecha_fin, form?.id, tipo])

  if (!form) return null

  const guardar = async () => {
    if (!validarRangoFechas(form.fecha_inicio, form.fecha_fin)) return toast.error('Rango de fechas inválido')
    if (Number(form.cantidad) < 0) return toast.error('La cantidad no puede ser negativa')
    if (tipo === 'planta' && comprometido !== null && Number(form.cantidad) < comprometido) {
      return toast.error(`No puedes reducir por debajo de lo asignado a asesores (${fmtGLS(comprometido)} GLS comprometidos)`)
    }
    if (tipo === 'asesor' && disponiblePlanta !== null && Number(form.cantidad) > disponiblePlanta) {
      return toast.error(`Excede el disponible de la cuota de planta (${fmtGLS(disponiblePlanta)} GLS)`)
    }
    if (form.compensacion && (!form.id_planta_alterna || Number(form.cantidad_compensada) <= 0)) {
      return toast.error('Compensación requiere planta alterna y cantidad > 0')
    }
    if (form.compensacion && form.id_planta_alterna === form.id_planta) {
      return toast.error('La planta alterna debe ser distinta a la planta origen')
    }

    setGuardando(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      const payload = {
        cantidad: Number(form.cantidad),
        fecha_inicio: form.fecha_inicio,
        fecha_fin: form.fecha_fin,
        tipo_cuota: form.tipo_cuota,
        observaciones: parseInt(form.observaciones, 10),
        compensacion: !!form.compensacion,
        id_planta_alterna: form.compensacion ? form.id_planta_alterna : null,
        cantidad_compensada: form.compensacion ? Number(form.cantidad_compensada || 0) : 0,
      }

      let idFinal = form.id
      if (copia) {
        const { data, error } = await supabase.from('cuotas').insert({
          ...payload,
          tipo_registro: tipo,
          id_planta: form.id_planta, id_proveedor: form.id_proveedor,
          id_asesor: tipo === 'asesor' ? form.id_asesor : null,
          id_producto: form.id_producto, id_grupo_producto: form.id_grupo_producto,
          cantidad_adicional: 0, cantidad_adelanto: 0, cantidad_reasignada: 0,
          estado: 'activa', creado_por: user?.id,
        }).select()
        if (error) throw error
        idFinal = data[0].id
        await supabase.from('cuotas_historial').insert({
          id_cuota: idFinal, accion: 'REGISTRO',
          detalle: `Duplicado de la cuota ${fila.id}`, usuario_id: user?.id,
        })
      } else {
        const { error } = await supabase.from('cuotas').update(payload).eq('id', form.id)
        if (error) throw error
        await supabase.from('cuotas_historial').insert({
          id_cuota: form.id, accion: 'ACTUALIZACION',
          detalle: `Edición de cuota de ${tipo}`,
          campos_modificados: diffCampos(fila, payload, CAMPOS_DIFF), usuario_id: user?.id,
        })
      }
      toast.success(copia ? 'Cuota duplicada correctamente' : 'Cuota actualizada correctamente')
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
        <h3 style={{ margin: '0 0 18px', color: '#0033A0', fontSize: '20px' }}>
          {copia ? 'Duplicar Cuota' : `Editar Cuota de ${tipo === 'planta' ? 'Planta' : 'Asesor'}`}
        </h3>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
          <div>
            <label style={labelS}>Cantidad (GLS) *</label>
            <input type="number" step="0.01" style={inputS} value={form.cantidad} onChange={(e) => set('cantidad', e.target.value)} />
          </div>
          <div>
            <label style={labelS}>Tipo de cuota *</label>
            <select style={inputS} value={form.tipo_cuota} onChange={(e) => set('tipo_cuota', e.target.value)}>
              <option value="Bolsa">Bolsa</option><option value="Diaria">Diaria</option><option value="Paquete">Paquete</option>
            </select>
          </div>
          <div>
            <label style={labelS}>Fecha inicio *</label>
            <input type="date" style={inputS} value={form.fecha_inicio} onChange={(e) => set('fecha_inicio', e.target.value)} />
          </div>
          <div>
            <label style={labelS}>Fecha fin *</label>
            <input type="date" style={inputS} value={form.fecha_fin} onChange={(e) => set('fecha_fin', e.target.value)} readOnly={form.tipo_cuota === 'Diaria'} />
          </div>
          <div style={{ gridColumn: 'span 2' }}>
            <label style={labelS}>Observaciones</label>
            <select style={inputS} value={form.observaciones} onChange={(e) => set('observaciones', e.target.value)}>
              <option value="0">0 - Sin stock</option>
              <option value="1">1 - Libre hasta agotar</option>
              <option value="2">2 - Cuota asignada por asesor</option>
              <option value="3">3 - Libre</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px', marginTop: '14px' }}>
          {[['Base', form.cantidad], ['Reasignado', form.cantidad_reasignada], ['Adicional', form.cantidad_adicional], ['Adelanto', form.cantidad_adelanto]].map(([l, v]) => (
            <div key={l} style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '8px', textAlign: 'center' }}>
              <div style={{ fontSize: '11px', color: '#6b7280', fontWeight: 700 }}>{l}</div>
              <div style={{ fontSize: '14px', fontWeight: 800, color: '#0033A0' }}>{fmtGLS(v)}</div>
            </div>
          ))}
        </div>
        <p style={{ fontSize: '12px', color: '#6b7280', margin: '6px 0 0' }}>
          Reasignado, Adicional y Adelanto se gestionan desde sus propios flujos (Reasignar / ➕ Otorgar).
        </p>

        {tipo === 'planta' && (
          <div style={{ marginTop: '14px', background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '12px' }}>
            <label style={{ display: 'flex', gap: '8px', alignItems: 'center', cursor: 'pointer', fontSize: '13px', fontWeight: 700 }}>
              <input type="checkbox" checked={form.compensacion} onChange={(e) => set('compensacion', e.target.checked)} /> ¿Compensación?
            </label>
            {form.compensacion && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '10px' }}>
                <div>
                  <label style={labelS}>Planta alterna</label>
                  <select style={inputS} value={form.id_planta_alterna || ''} onChange={(e) => set('id_planta_alterna', e.target.value)}>
                    <option value="">Seleccionar…</option>
                    {(Array.isArray(plantas) ? plantas : []).filter((p) => p.id_planta !== form.id_planta).map((p) => <option key={p.id_planta} value={p.id_planta}>{p.nombre}</option>)}
                  </select>
                </div>
                <div>
                  <label style={labelS}>Cantidad compensada</label>
                  <input type="number" step="0.01" style={inputS} value={form.cantidad_compensada || ''} onChange={(e) => set('cantidad_compensada', e.target.value)} />
                </div>
              </div>
            )}
          </div>
        )}

        {comprometido !== null && tipo === 'planta' && (
          <p style={{ fontSize: '12px', color: '#92400E', background: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: '6px', padding: '8px', marginTop: '12px' }}>
            ⚠️ Comprometido con asesores: <strong>{fmtGLS(comprometido)} GLS</strong>. La cantidad no puede ser menor.
          </p>
        )}
        {disponiblePlanta !== null && tipo === 'asesor' && (
          <p style={{ fontSize: '12px', color: '#0369a1', background: '#E0F2FE', border: '1px solid #BAE6FD', borderRadius: '6px', padding: '8px', marginTop: '12px' }}>
            ℹ️ Disponible de la cuota de planta para este período: <strong>{fmtGLS(disponiblePlanta)} GLS</strong>.
          </p>
        )}
        {avisoSolape && (
          <p style={{ fontSize: '12px', color: '#92400E', background: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: '6px', padding: '8px', marginTop: '8px' }}>⚠️ {avisoSolape}</p>
        )}

        <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
          <Boton variante="outline" onClick={onCerrar} style={{ flex: 1 }} disabled={guardando}>Cancelar</Boton>
          <Boton variante="primary" onClick={guardar} style={{ flex: 2 }} disabled={guardando}>
            {guardando ? 'Guardando…' : copia ? 'Crear copia' : 'Guardar cambios'}
          </Boton>
        </div>
      </div>
    </div>
  )
}

export default function ModalEditarCuota(props) {
  return <Limite><Contenido {...props} /></Limite>
}
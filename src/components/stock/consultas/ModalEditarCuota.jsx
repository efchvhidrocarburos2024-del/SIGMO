// src/components/stock/consultas/ModalEditarCuota.jsx
import { useState, useEffect, useMemo } from 'react'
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

// ── Estado de vigencia (función pura, no hook) ──
const hoyISO = () => new Date().toISOString().slice(0, 10)
const estadoVigencia = (fechaInicio, fechaFin) => {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
  const fin = new Date(fechaFin); fin.setHours(0, 0, 0, 0)
  if (fin < hoy) return { estado: 'vencida', color: '#DC2626', label: 'Vencida' }
  const dias = Math.ceil((fin - hoy) / 86400000)
  if (dias <= 7) return { estado: 'por_vencer', color: '#D97706', label: `Por vencer (${dias}d)` }
  return { estado: 'vigente', color: '#166534', label: 'Vigente' }
}

function Contenido({ fila, copia, tipo, plantas, onCerrar, onGuardado }) {
  // ═══ TODOS LOS HOOKS SIEMPRE EN EL MISMO ORDEN (antes de cualquier return) ═══

  // 1. useState
  const [form, setForm] = useState(null)
  const [comprometido, setComprometido] = useState(null)
  const [disponiblePlanta, setDisponiblePlanta] = useState(null)
  const [avisoSolape, setAvisoSolape] = useState('')
  const [guardando, setGuardando] = useState(false)

  // Modo edición avanzada
  const [modoAvanzado, setModoAvanzado] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [confirmado, setConfirmado] = useState(false)

  // 2. useMemo: valores originales (depende de fila, siempre estable)
  const originales = useMemo(() => ({
    cantidad: Number(fila?.cantidad || 0),
    cantidad_reasignada: Number(fila?.cantidad_reasignada || 0),
    cantidad_adicional: Number(fila?.cantidad_adicional || 0),
    cantidad_adelanto: Number(fila?.cantidad_adelanto || 0),
  }), [fila])

  // 3. useEffect: inicializar form
  useEffect(() => {
    if (!fila) return
    setForm(normalizar(fila, copia))
    setModoAvanzado(false)
    setMotivo('')
    setConfirmado(false)
  }, [fila, copia])

  // 4. useEffect: comprometido / solapes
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

  // 5. useMemo: disponible actual (tolerante a form=null)
  const disponibleActual = useMemo(() => {
    if (!form) return 0
    return Number(form.cantidad || 0)
      + Number(form.cantidad_reasignada || 0)
      + Number(form.cantidad_adicional || 0)
      + Number(form.cantidad_adelanto || 0)
  }, [form])

  // 6. useMemo: diferencias vs. originales (tolerante a form=null)
  const diffs = useMemo(() => {
    if (!form) return { cantidad: 0, reasignado: 0, adicional: 0, adelanto: 0 }
    return {
      cantidad: Number(form.cantidad) - originales.cantidad,
      reasignado: Number(form.cantidad_reasignada) - originales.cantidad_reasignada,
      adicional: Number(form.cantidad_adicional) - originales.cantidad_adicional,
      adelanto: Number(form.cantidad_adelanto) - originales.cantidad_adelanto,
    }
  }, [form, originales])

  // 7. useMemo: preview de impacto (tolerante a form=null)
  const impactoPreview = useMemo(() => {
    if (!form) return null
    const hayAvanzados = diffs.reasignado !== 0 || diffs.adicional !== 0 || diffs.adelanto !== 0
    if (!hayAvanzados) return null
    const anteriorDisponible =
      originales.cantidad + originales.cantidad_reasignada + originales.cantidad_adicional + originales.cantidad_adelanto
    const cambios = []
    if (diffs.adicional !== 0) cambios.push(`Adicional: ${originales.cantidad_adicional.toLocaleString()} → ${Number(form.cantidad_adicional).toLocaleString()}`)
    if (diffs.adelanto !== 0) cambios.push(`Adelanto: ${originales.cantidad_adelanto.toLocaleString()} → ${Number(form.cantidad_adelanto).toLocaleString()}`)
    if (diffs.reasignado !== 0) cambios.push(`Reasignado: ${originales.cantidad_reasignada.toLocaleString()} → ${Number(form.cantidad_reasignada).toLocaleString()}`)
    return {
      texto: `Disponible cambiará de ${fmtGLS(anteriorDisponible)} a ${fmtGLS(disponibleActual)}`,
      cambios,
      color: disponibleActual >= anteriorDisponible ? '#166534' : '#DC2626'
    }
  }, [form, diffs, originales, disponibleActual])

  // ═══ DERIVADOS (no son hooks, pueden ir después de los useMemo) ═══
  const hayCambiosAvanzados = diffs.reasignado !== 0 || diffs.adicional !== 0 || diffs.adelanto !== 0

  // ═══ EARLY RETURN (después de TODOS los hooks) ═══
  if (!form) return null

  const vigencia = estadoVigencia(form.fecha_inicio, form.fecha_fin)
  const esVencida = vigencia.estado === 'vencida'

  // ── Handlers (funciones normales, no hooks) ──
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
    if (modoAvanzado && hayCambiosAvanzados && !motivo.trim()) {
      return toast.error('El motivo es obligatorio al modificar campos avanzados')
    }

    // Confirmación explícita para cambios avanzados
    if (modoAvanzado && hayCambiosAvanzados && !confirmado) {
      const listaCambios = (impactoPreview?.cambios || []).join('\n')
      const msg = `Está modificando campos avanzados:\n\n${listaCambios}\n\nMotivo: ${motivo}\n\n${impactoPreview?.texto || ''}\n\nEsta acción quedará registrada en auditoría. ¿Continuar?`
      if (!window.confirm(msg)) return
      setConfirmado(true)
      return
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
        await supabase.from('cuotas_historial').insert({
          id_cuota: data[0].id, accion: 'REGISTRO',
          detalle: `Duplicado de la cuota ${fila.id}`, usuario_id: user?.id,
        })
      } else {
        // Incluir campos avanzados en el update
        const payloadCompleto = {
          ...payload,
          cantidad_reasignada: Number(form.cantidad_reasignada),
          cantidad_adicional: Number(form.cantidad_adicional),
          cantidad_adelanto: Number(form.cantidad_adelanto),
        }
        const { error } = await supabase.from('cuotas').update(payloadCompleto).eq('id', form.id)
        if (error) throw error

        // Auditoría de cambios avanzados
        if (modoAvanzado && hayCambiosAvanzados) {
          const movimientos = []
          if (diffs.adicional !== 0) {
            movimientos.push({
              id_cuota: form.id, tipo_campo: 'adicional',
              valor_anterior: originales.cantidad_adicional,
              valor_nuevo: Number(form.cantidad_adicional),
              motivo, usuario_id: user?.id,
            })
          }
          if (diffs.adelanto !== 0) {
            movimientos.push({
              id_cuota: form.id, tipo_campo: 'adelanto',
              valor_anterior: originales.cantidad_adelanto,
              valor_nuevo: Number(form.cantidad_adelanto),
              motivo, usuario_id: user?.id,
            })
          }
          if (diffs.reasignado !== 0) {
            movimientos.push({
              id_cuota: form.id, tipo_campo: 'reasignado',
              valor_anterior: originales.cantidad_reasignada,
              valor_nuevo: Number(form.cantidad_reasignada),
              motivo, usuario_id: user?.id,
            })
          }
          if (movimientos.length > 0) {
            const { error: errAud } = await supabase.from('cuotas_auditoria').insert(movimientos)
            if (errAud) console.error('Error en auditoría:', errAud)
          }
        }

        await supabase.from('cuotas_historial').insert({
          id_cuota: form.id, accion: 'ACTUALIZACION',
          detalle: `Edición de cuota de ${tipo}${modoAvanzado && hayCambiosAvanzados ? ' (modo avanzado)' : ''}`,
          campos_modificados: diffCampos(fila, payloadCompleto, CAMPOS_DIFF), usuario_id: user?.id,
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

  // ── Render campo numérico avanzado ──
  const renderCampoAvanzado = (label, key, color) => {
    const esEditable = modoAvanzado && !esVencida
    const diff = diffs[key.replace('cantidad_', '')]
    const valor = form[key]
    return (
      <div style={{ background: '#f9fafb', border: `1px solid ${esEditable ? color : '#e5e7eb'}`, borderRadius: '8px', padding: '8px', textAlign: 'center', transition: 'all 0.3s' }}>
        <div style={{ fontSize: '11px', color: '#6b7280', fontWeight: 700 }}>{label}</div>
        {esEditable ? (
          <input
            type="number"
            step="0.01"
            value={valor}
            onChange={(e) => set(key, e.target.value)}
            style={{
              width: '100%', border: 'none', background: 'transparent',
              fontSize: '14px', fontWeight: 800, color: color, textAlign: 'center',
              outline: 'none', marginTop: '4px',
            }}
          />
        ) : (
          <div style={{ fontSize: '14px', fontWeight: 800, color: color, marginTop: '4px' }}>{fmtGLS(valor)}</div>
        )}
        {esEditable && diff !== 0 && (
          <div style={{ fontSize: '9px', color: diff > 0 ? '#166534' : '#DC2626', fontWeight: 700, marginTop: '2px' }}>
            {diff > 0 ? '+' : ''}{diff.toLocaleString()} vs. original
          </div>
        )}
      </div>
    )
  }

  return (
    <div style={overlayS}>
      <div style={modalS}>
        <h3 style={{ margin: '0 0 18px', color: '#0033A0', fontSize: '20px' }}>
          {copia ? 'Duplicar Cuota' : `Editar Cuota de ${tipo === 'planta' ? 'Planta' : 'Asesor'}`}
        </h3>

        {/* Info de vigencia */}
        <div style={{
          marginBottom: '14px', padding: '8px 12px', borderRadius: '6px',
          background: `${vigencia.color}15`, border: `1px solid ${vigencia.color}40`,
          fontSize: '12px', fontWeight: 700, color: vigencia.color,
          display: 'flex', alignItems: 'center', gap: '8px',
        }}>
          <span>{vigencia.label}</span>
          {esVencida && <span style={{ fontSize: '10px', color: '#6b7280' }}>— No se permiten modificaciones</span>}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
          <div>
            <label style={labelS}>Cantidad (GLS) *</label>
            <input type="number" step="0.01" style={inputS} value={form.cantidad} onChange={(e) => set('cantidad', e.target.value)} disabled={esVencida} />
          </div>
          <div>
            <label style={labelS}>Tipo de cuota *</label>
            <select style={inputS} value={form.tipo_cuota} onChange={(e) => set('tipo_cuota', e.target.value)} disabled={esVencida}>
              <option value="Bolsa">Bolsa</option><option value="Diaria">Diaria</option><option value="Paquete">Paquete</option>
            </select>
          </div>
          <div>
            <label style={labelS}>Fecha inicio *</label>
            <input type="date" style={inputS} value={form.fecha_inicio} onChange={(e) => set('fecha_inicio', e.target.value)} disabled={esVencida} />
          </div>
          <div>
            <label style={labelS}>Fecha fin *</label>
            <input type="date" style={inputS} value={form.fecha_fin} onChange={(e) => set('fecha_fin', e.target.value)} readOnly={form.tipo_cuota === 'Diaria' || esVencida} disabled={esVencida} />
          </div>
          <div style={{ gridColumn: 'span 2' }}>
            <label style={labelS}>Observaciones</label>
            <select style={inputS} value={form.observaciones} onChange={(e) => set('observaciones', e.target.value)} disabled={esVencida}>
              <option value="0">0 - Sin stock</option>
              <option value="1">1 - Libre hasta agotar</option>
              <option value="2">2 - Cuota asignada por asesor</option>
              <option value="3">3 - Libre</option>
            </select>
          </div>
        </div>

        {/* ═══ MODO EDICIÓN AVANZADA ═══ */}
        <div style={{
          marginTop: '14px', padding: '12px', borderRadius: '8px',
          border: '2px solid #E5E7EB', background: modoAvanzado ? '#F0F9FF' : '#FAFAFA',
          transition: 'all 0.3s',
        }}>
          <label style={{
            display: 'flex', alignItems: 'center', gap: '8px',
            cursor: esVencida ? 'not-allowed' : 'pointer', opacity: esVencida ? 0.5 : 1,
            fontSize: '13px', fontWeight: 700, color: '#0033A0',
          }}>
            <input
              type="checkbox"
              checked={modoAvanzado}
              onChange={(e) => {
                if (esVencida) {
                  toast.error('No se permite edición avanzada en cuotas vencidas')
                  return
                }
                setModoAvanzado(e.target.checked)
                if (!e.target.checked) {
                  setMotivo('')
                  setConfirmado(false)
                }
              }}
              disabled={esVencida}
              style={{ width: '16px', height: '16px', cursor: 'pointer' }}
            />
            🔓 Modo edición avanzada
            <span style={{ fontSize: '10px', color: '#6b7280', marginLeft: 'auto', fontWeight: 600 }}>
              (requiere motivo)
            </span>
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px', marginTop: '12px' }}>
            <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '8px', textAlign: 'center' }}>
              <div style={{ fontSize: '11px', color: '#6b7280', fontWeight: 700 }}>Base</div>
              <div style={{ fontSize: '14px', fontWeight: 800, color: '#0033A0', marginTop: '4px' }}>{fmtGLS(form.cantidad)}</div>
            </div>
            {renderCampoAvanzado('Reasignado', 'cantidad_reasignada', '#7C3AED')}
            {renderCampoAvanzado('Adicional', 'cantidad_adicional', '#D97706')}
            {renderCampoAvanzado('Adelanto', 'cantidad_adelanto', '#0891B2')}
          </div>

          {modoAvanzado && !esVencida && (
            <>
              <div style={{ marginTop: '12px' }}>
                <label style={{ ...labelS, color: hayCambiosAvanzados && !motivo.trim() ? '#DC2626' : '#6b7280' }}>
                  Motivo de modificación {hayCambiosAvanzados ? '*' : '(opcional)'}
                </label>
                <textarea
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  placeholder="Ej: Error de carga, ajuste coordinado con proveedor, etc."
                  rows={2}
                  style={{
                    ...inputS, resize: 'vertical', minHeight: '60px',
                    border: `1px solid ${hayCambiosAvanzados && !motivo.trim() ? '#DC2626' : '#D1D5DB'}`,
                  }}
                />
              </div>

              {impactoPreview && (
                <div style={{
                  marginTop: '10px', padding: '8px 12px', borderRadius: '6px',
                  background: `${impactoPreview.color}15`,
                  border: `1px solid ${impactoPreview.color}40`,
                  fontSize: '11px', color: impactoPreview.color, fontWeight: 600,
                }}>
                  ⚠️ {impactoPreview.texto}
                </div>
              )}
            </>
          )}

          {!modoAvanzado && (
            <p style={{ fontSize: '12px', color: '#6b7280', margin: '8px 0 0' }}>
              Reasignado, Adicional y Adelanto se gestionan desde sus propios flujos (Reasignar / ➕ Otorgar).
            </p>
          )}
        </div>

        {tipo === 'planta' && (
          <div style={{ marginTop: '14px', background: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '12px' }}>
            <label style={{ display: 'flex', gap: '8px', alignItems: 'center', cursor: 'pointer', fontSize: '13px', fontWeight: 700 }}>
              <input type="checkbox" checked={form.compensacion} onChange={(e) => set('compensacion', e.target.checked)} disabled={esVencida} /> ¿Compensación?
            </label>
            {form.compensacion && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '10px' }}>
                <div>
                  <label style={labelS}>Planta alterna</label>
                  <select style={inputS} value={form.id_planta_alterna || ''} onChange={(e) => set('id_planta_alterna', e.target.value)} disabled={esVencida}>
                    <option value="">Seleccionar…</option>
                    {(Array.isArray(plantas) ? plantas : []).filter((p) => p.id_planta !== form.id_planta).map((p) => <option key={p.id_planta} value={p.id_planta}>{p.nombre}</option>)}
                  </select>
                </div>
                <div>
                  <label style={labelS}>Cantidad compensada</label>
                  <input type="number" step="0.01" style={inputS} value={form.cantidad_compensada || ''} onChange={(e) => set('cantidad_compensada', e.target.value)} disabled={esVencida} />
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

        {/* Disponible calculado en tiempo real */}
        <div style={{
          marginTop: '14px', padding: '10px 14px', borderRadius: '8px',
          background: 'linear-gradient(90deg, #EFF6FF 0%, #DBEAFE 100%)',
          border: '1px solid #BFDBFE',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        }}>
          <span style={{ fontSize: '12px', fontWeight: 700, color: '#0033A0' }}>
            DISPONIBLE CALCULADO:
          </span>
          <span style={{ fontSize: '18px', fontWeight: 900, color: '#0033A0' }}>
            {fmtGLS(disponibleActual)}
          </span>
        </div>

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
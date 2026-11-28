import { useState, useEffect } from 'react'
import { supabase } from '../../../supabase'
import toast from 'react-hot-toast'
import { Boton } from '../../ui'
import { fmtGLS, fmtFecha, badgeEstado, calcularDisponible } from '../../../utils/stock'

const filaS = { padding: '8px 10px', borderBottom: '1px solid #f3f4f6', fontSize: '12.5px' }

export default function DrawerExpediente({ fila, esBdc, puedeOtorgar, onCerrar, onCambios }) {
  const [movimientos, setMovimientos] = useState([])
  const [historial, setHistorial] = useState([])
  const [asignaciones, setAsignaciones] = useState([])
  const [cargando, setCargando] = useState(true)

  useEffect(() => {
    if (!fila) return
    let vivo = true
    setCargando(true)

    const cargar = async () => {
      try {
        if (!esBdc) {
          const [m, h, a] = await Promise.all([
            // ✅ hint !usuario_id (tabla con 1 FK a usuarios)
            supabase
              .from('cuotas_movimientos_proveedor')
              .select('*, usuarios!usuario_id ( nombre_completo )')
              .eq('id_cuota', fila.id)
              .order('created_at', { ascending: false }),
            // ✅ hint !usuario_id
            supabase
              .from('cuotas_historial')
              .select('*, usuarios!usuario_id ( nombre_completo )')
              .eq('id_cuota', fila.id)
              .order('created_at', { ascending: false }),
            // ✅ cuotas tiene 2 FKs a usuarios → hint !id_asesor obligatorio
            fila.tipo_registro === 'planta'
              ? supabase
                  .from('cuotas')
                  .select('id, cantidad, cantidad_reasignada, cantidad_adicional, cantidad_adelanto, fecha_inicio, fecha_fin, usuarios!id_asesor ( nombre_completo )')
                  .eq('id_planta', fila.id_planta)
                  .eq('id_producto', fila.id_producto)
                  .eq('tipo_registro', 'asesor')
                  .eq('estado', 'activa')
              : Promise.resolve({ data: [] }),
          ])
          if (!vivo) return
          setMovimientos(m.data || [])
          setHistorial(h.data || [])
          setAsignaciones(a.data || [])
        } else {
          const h = await supabase
            .from('bdc_historial')
            .select('*, usuarios!usuario_id ( nombre_completo )')
            .eq('id_bdc', fila.id)
            .order('created_at', { ascending: false })
          if (!vivo) return
          setHistorial(h.data || [])
          setMovimientos([])
          setAsignaciones([])
        }
      } catch (e) {
        console.error('Error cargando expediente:', e)
        if (vivo) toast.error('No se pudo cargar parte del expediente: ' + (e?.message || 'error'))
      } finally {
        if (vivo) setCargando(false)
      }
    }

    cargar()
    return () => { vivo = false }
  }, [fila, esBdc])

  const anularAsiento = async (mov) => {
    if (!window.confirm(`¿Anular el ${mov.tipo.toLowerCase()} de ${fmtGLS(mov.cantidad)} GLS?`)) return
    try {
      const { data: { user } } = await supabase.auth.getUser()
      const { error } = await supabase.from('cuotas_movimientos_proveedor').update({ estado: 'anulado' }).eq('id', mov.id)
      if (error) throw error
      const campo = mov.tipo === 'ADICIONAL' ? 'cantidad_adicional' : 'cantidad_adelanto'
      await supabase.from('cuotas').update({ [campo]: Math.max(0, Number(fila[campo] || 0) - Number(mov.cantidad)) }).eq('id', fila.id)
      await supabase.from('cuotas_historial').insert({
        id_cuota: fila.id, accion: 'ANULACION_MOVIMIENTO',
        detalle: `Anulado ${mov.tipo} de ${fmtGLS(mov.cantidad)} GLS (${mov.motivo})`, usuario_id: user?.id,
      })
      toast.success('Asiento anulado')
      setMovimientos((ms) => ms.map((x) => (x.id === mov.id ? { ...x, estado: 'anulado' } : x)))
      onCambios()
    } catch (e) {
      toast.error('Error: ' + e.message)
    }
  }

  if (!fila) return null
  const b = badgeEstado(fila.estado)

  const datosBase = [
    ['Período', `${fmtFecha(fila.fecha_inicio)} → ${fmtFecha(fila.fecha_fin)}`],
    ['Proveedor', fila.proveedor_nombre],
    ...(!esBdc ? [
      ['Producto', fila.producto_nombre],
      ['Tipo cuota', fila.tipo_cuota],
      ['Asesor', fila.asesor_nombre || '— (planta)'],
      ['Base', fmtGLS(fila.cantidad) + ' GLS'],
      ['Reasignado', fmtGLS(fila.cantidad_reasignada) + ' GLS'],
      ['Adicional', fmtGLS(fila.cantidad_adicional) + ' GLS'],
      ['Adelanto', fmtGLS(fila.cantidad_adelanto) + ' GLS'],
      ['DISPONIBLE', fmtGLS(calcularDisponible(fila)) + ' GLS'],
    ] : [
      ['Grupo', fila.grupo_producto_nombre],
      ['Días cal / op', `${fila.dias_calendario} / ${fila.dias_operativos}`],
      ['BDC / BDO', `${fmtGLS(fila.bdc)} / ${fmtGLS(fila.bdo)}`],
    ]),
    ['Estado', b.texto],
  ]

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1100 }}>
      <div onClick={onCerrar} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.4)' }} />
      <aside style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: 'min(520px, 95vw)', background: 'white', boxShadow: '-8px 0 24px rgba(0,0,0,0.15)', display: 'flex', flexDirection: 'column' }}>
        <header style={{ padding: '18px 22px', background: 'linear-gradient(118deg,#001B5E,#0033A0 60%,#0057D8)', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 900 }}>📄 Expediente del registro</h3>
            <span style={{ fontSize: '12px', opacity: 0.85 }}>{fila.planta_nombre} · {fila.producto_nombre || fila.grupo_producto_nombre}</span>
          </div>
          <button onClick={onCerrar} style={{ background: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.5)', color: 'white', borderRadius: '6px', padding: '4px 10px', cursor: 'pointer', fontWeight: 700 }}>✕</button>
        </header>

        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 22px' }}>
          {cargando ? (
            <p style={{ color: '#6b7280' }}>Cargando expediente…</p>
          ) : (
            <>
              <section style={{ marginBottom: '18px' }}>
                <h4 style={{ margin: '0 0 8px', fontSize: '13px', color: '#0033A0', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Datos del registro</h4>
                <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #e5e7eb' }}>
                  <tbody>
                    {datosBase.map(([k, v]) => (
                      <tr key={k}>
                        <td style={{ ...filaS, fontWeight: 700, color: '#374151', width: '45%' }}>{k}</td>
                        <td style={{ ...filaS, color: k === 'DISPONIBLE' ? '#0033A0' : '#374151', fontWeight: k === 'DISPONIBLE' ? 800 : 400 }}>{v}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              {!esBdc && (
                <section style={{ marginBottom: '18px' }}>
                  <h4 style={{ margin: '0 0 8px', fontSize: '13px', color: '#0033A0', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Movimientos del proveedor ({movimientos.length})
                  </h4>
                  {movimientos.length === 0 ? (
                    <p style={{ fontSize: '12.5px', color: '#6b7280' }}>Sin adicionales ni adelantos.</p>
                  ) : (
                    <div style={{ border: '1px solid #e5e7eb', borderRadius: '8px', overflow: 'hidden' }}>
                      {movimientos.map((m) => (
                        <div key={m.id} style={{ padding: '10px', borderBottom: '1px solid #f3f4f6', display: 'flex', justifyContent: 'space-between', gap: '10px', opacity: m.estado === 'anulado' ? 0.5 : 1 }}>
                          <div style={{ fontSize: '12.5px' }}>
                            <strong style={{ color: m.tipo === 'ADICIONAL' ? '#D97706' : '#0891B2' }}>{m.tipo}</strong> · {fmtGLS(m.cantidad)} GLS
                            <div style={{ color: '#6b7280' }}>{m.motivo}{m.referencia_proveedor ? ` · Ref: ${m.referencia_proveedor}` : ''}</div>
                            <div style={{ color: '#9ca3af', fontSize: '11px' }}>
                              {fmtFecha(m.created_at)} · {m.usuarios?.nombre_completo || 'Sistema'}
                              {m.tipo === 'ADELANTO' ? ` · cargo ${fmtFecha(m.periodo_cargo_inicio)}→${fmtFecha(m.periodo_cargo_fin)}` : ''}
                            </div>
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'flex-end' }}>
                            <span style={{ fontSize: '10px', fontWeight: 800, padding: '2px 8px', borderRadius: '999px', background: m.estado === 'aplicado' ? '#DCFCE7' : '#FEE2E2', color: m.estado === 'aplicado' ? '#166534' : '#991B1B' }}>{m.estado}</span>
                            {m.estado === 'aplicado' && puedeOtorgar && (
                              <button onClick={() => anularAsiento(m)} style={{ fontSize: '11px', border: '1px solid #d1d5db', background: 'white', borderRadius: '6px', padding: '3px 8px', cursor: 'pointer', color: '#B91C1C', fontWeight: 700 }}>Anular</button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {!esBdc && asignaciones.length > 0 && (
                <section style={{ marginBottom: '18px' }}>
                  <h4 style={{ margin: '0 0 8px', fontSize: '13px', color: '#0033A0', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Asesores asignados ({asignaciones.length})
                  </h4>
                  <div style={{ border: '1px solid #e5e7eb', borderRadius: '8px', overflow: 'hidden' }}>
                    {asignaciones.map((a) => (
                      <div key={a.id} style={{ padding: '8px 10px', borderBottom: '1px solid #f3f4f6', fontSize: '12.5px', display: 'flex', justifyContent: 'space-between' }}>
                        <span>{a.usuarios?.nombre_completo || '—'}</span>
                        <strong>{fmtGLS(calcularDisponible(a))} GLS</strong>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section>
                <h4 style={{ margin: '0 0 8px', fontSize: '13px', color: '#0033A0', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Historial ({historial.length})</h4>
                {historial.length === 0 ? (
                  <p style={{ fontSize: '12.5px', color: '#6b7280' }}>Sin movimientos registrados.</p>
                ) : (
                  <div style={{ border: '1px solid #e5e7eb', borderRadius: '8px', overflow: 'hidden' }}>
                    {historial.map((h) => (
                      <div key={h.id} style={{ padding: '8px 10px', borderBottom: '1px solid #f3f4f6', fontSize: '12.5px' }}>
                        <strong style={{ color: '#374151' }}>{(h.accion || '').replace(/_/g, ' ')}</strong>
                        <span style={{ color: '#9ca3af', fontSize: '11px' }}> · {fmtFecha(h.created_at)} · {h.usuarios?.nombre_completo || 'Sistema'}</span>
                        <div style={{ color: '#6b7280' }}>{h.detalle}</div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>

        <footer style={{ padding: '14px 22px', borderTop: '1px solid #e5e7eb' }}>
          <Boton variante="outline" onClick={onCerrar} style={{ width: '100%' }}>Cerrar expediente</Boton>
        </footer>
      </aside>
    </div>
  )
}
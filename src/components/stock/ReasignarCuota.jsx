import { useState, useEffect, useMemo } from 'react'
import { supabase } from '../../supabase'
import toast from 'react-hot-toast'
import { Card, Boton } from '../ui'
import { calcularDisponible, fmtGLS, fmtFecha } from '../../utils/stock'

const AZUL = '#0033A0'
const VERDE = '#16A34A'
const ROJO = '#DC2626'
const AMBAR = '#D97706'
const GRIS = '#6B7280'

const CRITERIOS = ['Demanda', 'Compromiso de cliente', 'Ajuste semanal', 'Desempeño', 'Penalización', 'Corrección']

const inputS = { width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', backgroundColor: 'white', color: 'black', boxSizing: 'border-box' }
const labelS = { display: 'block', marginBottom: '6px', fontWeight: 700, fontSize: '13px', color: '#374151' }
const thS = { padding: '12px 14px', textAlign: 'left', fontSize: '12px', fontWeight: 800, letterSpacing: '0.4px', whiteSpace: 'nowrap' }
const tdS = { padding: '12px 14px', fontSize: '13px', color: '#374151', whiteSpace: 'nowrap' }
const overlayS = { position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000, padding: '20px' }

const hoyISO = () => new Date().toISOString().slice(0, 10)
const base = (c) => Number(c?.cantidad || 0) + Number(c?.cantidad_reasignada || 0)

export default function ReasignarCuota({ onVolver, rol }) {
  const [tab, setTab] = useState('rebalanceo')
  const [plantas, setPlantas] = useState([])
  const [productos, setProductos] = useState([])
  const [idPlanta, setIdPlanta] = useState('')
  const [idProducto, setIdProducto] = useState('')
  const [cuotasPlanta, setCuotasPlanta] = useState([])
  const [idCuotaPlanta, setIdCuotaPlanta] = useState('')
  const [asesorCuotas, setAsesorCuotas] = useState([])
  const [pendSalientes, setPendSalientes] = useState([])
  const [targets, setTargets] = useState({})
  const [criterio, setCriterio] = useState('')
  const [motivo, setMotivo] = useState('')
  const [modalAplicar, setModalAplicar] = useState(false)
  const [guardando, setGuardando] = useState(false)

  // Movimiento puntual
  const [pOrigen, setPOrigen] = useState('')
  const [pDestino, setPDestino] = useState('')
  const [pCantidad, setPCantidad] = useState('')
  const [pCriterio, setPCriterio] = useState('')
  const [pMotivo, setPMotivo] = useState('')

  // Historial
  const [lotes, setLotes] = useState([])
  const [loteAbierto, setLoteAbierto] = useState(null)
  const [modalRevertir, setModalRevertir] = useState(null)

  useEffect(() => {
    (async () => {
      const [p, pr] = await Promise.all([
        supabase.from('plantas').select('id_planta, nombre').eq('activo', true).order('nombre'),
        supabase.from('productos').select('id, nombre').eq('activo', true).order('nombre'),
      ])
      setPlantas(p.data || []); setProductos(pr.data || [])
    })()
  }, [])

  // Períodos (cuotas de planta) del combo elegido
  useEffect(() => {
    if (!idPlanta || !idProducto) { setCuotasPlanta([]); setIdCuotaPlanta(''); return }
    (async () => {
      const { data } = await supabase.from('vw_cuotas_planta').select('*')
        .eq('id_planta', idPlanta).eq('id_producto', idProducto).eq('estado', 'activa')
        .order('fecha_inicio', { ascending: false })
      const lista = data || []
      setCuotasPlanta(lista)
      const hoy = hoyISO()
      const vigente = lista.find((c) => c.fecha_inicio <= hoy && c.fecha_fin >= hoy)
      setIdCuotaPlanta((vigente || lista[0] || {}).id || '')
    })()
  }, [idPlanta, idProducto])

  // Asesores del período elegido + solicitudes pendientes salientes
  useEffect(() => {
    const pc = cuotasPlanta.find((c) => c.id === idCuotaPlanta)
    if (!pc) { setAsesorCuotas([]); setPendSalientes([]); setTargets({}); return }
    (async () => {
      const { data } = await supabase.from('vw_cuotas_asesor').select('*')
        .eq('id_planta', pc.id_planta).eq('id_producto', pc.id_producto).eq('estado', 'activa')
        .lte('fecha_inicio', pc.fecha_fin).gte('fecha_fin', pc.fecha_inicio)
        .order('asesor_nombre')
      const lista = data || []
      setAsesorCuotas(lista)
      const ini = {}
      lista.forEach((c) => { ini[c.id] = String(base(c)) })
      setTargets(ini)
      if (lista.length) {
        const { data: pend } = await supabase.from('cuotas_solicitudes')
          .select('id, id_cuota_origen, cantidad_solicitada').eq('estado', 'pendiente')
          .in('id_cuota_origen', lista.map((c) => c.id))
        setPendSalientes(pend || [])
      } else setPendSalientes([])
    })()
  }, [idCuotaPlanta, cuotasPlanta])

  const reservedOut = (id) => pendSalientes.filter((s) => s.id_cuota_origen === id).reduce((s, x) => s + Number(x.cantidad_solicitada || 0), 0)
  const cedible = (c) => Math.max(0, calcularDisponible(c) - reservedOut(c.id))
  const piso = (c) => base(c) - cedible(c)

  const plantaCuota = cuotasPlanta.find((c) => c.id === idCuotaPlanta)
  const poolBase = plantaCuota ? base(plantaCuota) : 0
  const sumaNueva = asesorCuotas.reduce((s, c) => s + Number(targets[c.id] || 0), 0)
  const sinAsignarNueva = poolBase - sumaNueva
  const sinAsignarActual = poolBase - asesorCuotas.reduce((s, c) => s + base(c), 0)

  const movimientos = asesorCuotas
    .map((c) => ({ c, delta: Number(targets[c.id] || 0) - base(c) }))
    .filter((m) => Math.abs(m.delta) >= 0.01)

  const validoRebalanceo = plantaCuota && criterio && motivo.trim() && movimientos.length > 0 && sinAsignarNueva >= -0.009 &&
    asesorCuotas.every((c) => Number(targets[c.id] || 0) >= piso(c) - 0.009 && Number(targets[c.id] || 0) >= 0)

  const aplicarRebalanceo = async () => {
    setGuardando(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      const lote = crypto.randomUUID()
      for (const m of movimientos) {
        const { error } = await supabase.from('cuotas')
          .update({ cantidad_reasignada: Number(m.c.cantidad_reasignada || 0) + m.delta })
          .eq('id', m.c.id)
        if (error) throw error
        await supabase.from('cuotas_historial').insert({
          id_cuota: m.c.id, accion: 'REASIGNACION', lote_id: lote, criterio,
          detalle: `Rebalanceo del jefe: ${m.delta > 0 ? '+' : ''}${fmtGLS(m.delta)} GLS (${m.c.asesor_nombre}). ${motivo}`,
          campos_modificados: { delta: m.delta, base_antes: base(m.c), base_despues: base(m.c) + m.delta, periodo_fin: m.c.fecha_fin },
          usuario_id: user?.id,
        })
      }
      // Auto-cancelar solicitudes salientes pendientes de los asesores tocados
      const idsTocados = movimientos.map((m) => m.c.id)
      const aCancelar = pendSalientes.filter((s) => idsTocados.includes(s.id_cuota_origen))
      if (aCancelar.length) {
        await supabase.from('cuotas_solicitudes')
          .update({ estado: 'cancelada', fecha_respuesta: new Date().toISOString(), observaciones_respuesta: 'Auto-cancelada: superada por reasignación del Jefe Comercial' })
          .in('id', aCancelar.map((s) => s.id))
      }
      toast.success(`Rebalanceo aplicado: ${movimientos.length} movimiento(s).${aCancelar.length ? ` Se auto-cancelaron ${aCancelar.length} solicitud(es).` : ''}`)
      setModalAplicar(false); setCriterio(''); setMotivo('')
      const { data } = await supabase.from('vw_cuotas_asesor').select('*')
        .eq('id_planta', plantaCuota.id_planta).eq('id_producto', plantaCuota.id_producto).eq('estado', 'activa')
        .lte('fecha_inicio', plantaCuota.fecha_fin).gte('fecha_fin', plantaCuota.fecha_inicio)
      const lista = data || []
      setAsesorCuotas(lista)
      const ini = {}; lista.forEach((c) => { ini[c.id] = String(base(c)) }); setTargets(ini)
    } catch (e) { toast.error('Error: ' + e.message) } finally { setGuardando(false) }
  }

  const aplicarPuntual = async () => {
    const o = asesorCuotas.find((c) => c.id === pOrigen)
    const d = asesorCuotas.find((c) => c.id === pDestino)
    if (!o || !d) return toast.error('Selecciona origen y destino')
    if (pOrigen === pDestino) return toast.error('Origen y destino deben ser distintos')
    const monto = Number(pCantidad || 0)
    if (monto <= 0) return toast.error('Cantidad inválida')
    if (monto > cedible(o)) return toast.error(`Excede el cedible de ${o.asesor_nombre} (${fmtGLS(cedible(o))} GLS)`)
    if (!pCriterio || !pMotivo.trim()) return toast.error('Criterio y motivo son obligatorios')
    setGuardando(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      const lote = crypto.randomUUID()
      await supabase.from('cuotas').update({ cantidad_reasignada: Number(o.cantidad_reasignada || 0) - monto }).eq('id', o.id)
      await supabase.from('cuotas').update({ cantidad_reasignada: Number(d.cantidad_reasignada || 0) + monto }).eq('id', d.id)
      await supabase.from('cuotas_reasignaciones').insert({
        id_cuota_origen: o.id, id_cuota_destino: d.id, id_asesor_origen: o.id_asesor, id_asesor_destino: d.id_asesor,
        cantidad_reasignada: monto, motivo: `${pCriterio}: ${pMotivo}`, usuario_admin: user?.id, lote_id: lote, criterio: pCriterio,
      })
      await supabase.from('cuotas_historial').insert([
        { id_cuota: o.id, accion: 'REASIGNACION', lote_id: lote, criterio: pCriterio, detalle: `Cede ${fmtGLS(monto)} GLS a ${d.asesor_nombre}. ${pMotivo}`, campos_modificados: { delta: -monto, periodo_fin: o.fecha_fin }, usuario_id: user?.id },
        { id_cuota: d.id, accion: 'REASIGNACION', lote_id: lote, criterio: pCriterio, detalle: `Recibe ${fmtGLS(monto)} GLS de ${o.asesor_nombre}. ${pMotivo}`, campos_modificados: { delta: monto, periodo_fin: d.fecha_fin }, usuario_id: user?.id },
      ])
      const aCancelar = pendSalientes.filter((s) => s.id_cuota_origen === o.id)
      if (aCancelar.length) {
        await supabase.from('cuotas_solicitudes')
          .update({ estado: 'cancelada', fecha_respuesta: new Date().toISOString(), observaciones_respuesta: 'Auto-cancelada: superada por reasignación del Jefe Comercial' })
          .in('id', aCancelar.map((s) => s.id))
      }
      toast.success('Movimiento puntual aplicado')
      setPOrigen(''); setPDestino(''); setPCantidad(''); setPCriterio(''); setPMotivo('')
      setTab('rebalanceo'); setIdCuotaPlanta(idCuotaPlanta)
    } catch (e) { toast.error('Error: ' + e.message) } finally { setGuardando(false) }
  }

  // Historial de lotes
  useEffect(() => {
    if (tab !== 'historial') return
    (async () => {
      const { data } = await supabase.from('cuotas_historial')
        .select('*, usuarios:usuario_id ( nombre_completo )')
        .eq('accion', 'REASIGNACION').not('lote_id', 'is', null)
        .order('created_at', { ascending: false }).limit(400)
      const grupos = {}
      ;(data || []).forEach((h) => { (grupos[h.lote_id] = grupos[h.lote_id] || []).push(h) })
      setLotes(Object.entries(grupos).map(([lote, moves]) => ({
        lote, moves,
        fecha: moves[0].created_at,
        usuario: moves[0].usuarios?.nombre_completo || '—',
        criterio: moves[0].criterio || '—',
        revertido: false,
      })))
      // marcar revertidos
      const rev = (data || []).filter((h) => h.criterio === 'REVERSION')
      setLotes((ls) => ls.map((l) => ({ ...l, revertido: rev.some((r) => r.campos_modificados?.lote_original === l.lote) })))
    })()
  }, [tab])

  const puedeRevertir = (l) => !l.revertido && l.moves.some((m) => (m.campos_modificados?.periodo_fin || '9999') >= hoyISO())

  const revertir = async () => {
    const l = modalRevertir
    setGuardando(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      const nuevoLote = crypto.randomUUID()
      for (const m of l.moves) {
        if (m.criterio === 'REVERSION') continue
        const delta = Number(m.campos_modificados?.delta || 0)
        if (!delta) continue
        const { data: cuota } = await supabase.from('cuotas').select('cantidad_reasignada').eq('id', m.id_cuota).single()
        await supabase.from('cuotas').update({ cantidad_reasignada: Number(cuota.cantidad_reasignada || 0) - delta }).eq('id', m.id_cuota)
        await supabase.from('cuotas_historial').insert({
          id_cuota: m.id_cuota, accion: 'REASIGNACION', lote_id: nuevoLote, criterio: 'REVERSION',
          detalle: `Reversión del lote ${l.lote.slice(0, 8)}: ${delta > 0 ? '-' : '+'}${fmtGLS(Math.abs(delta))} GLS`,
          campos_modificados: { delta: -delta, lote_original: l.lote, periodo_fin: m.campos_modificados?.periodo_fin },
          usuario_id: user?.id,
        })
      }
      toast.success('Lote revertido correctamente')
      setModalRevertir(null); setLoteAbierto(null); setTab('historial')
    } catch (e) { toast.error('Error: ' + e.message) } finally { setGuardando(false) }
  }

  return (
    <Card style={{ padding: '26px', maxWidth: '1300px', margin: '0 auto' }}>
      <h2 style={{ color: AZUL, marginBottom: '6px', textAlign: 'center' }}>Reasignar Cuota — Consola del Jefe Comercial</h2>
      <p style={{ color: GRIS, fontSize: '13px', textAlign: 'center', marginBottom: '18px' }}>
        Rebalancea el galonaje según tu criterio. Todo movimiento queda trazado por lote y es reversible mientras el período esté activo.
      </p>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '18px', justifyContent: 'center', flexWrap: 'wrap' }}>
        {[{ id: 'rebalanceo', label: '⚖️ Rebalanceo' }, { id: 'puntual', label: '⇄ Movimiento puntual' }, { id: 'historial', label: '📜 Historial y reversiones' }].map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} style={{
            padding: '9px 16px', borderRadius: '999px', fontWeight: 800, fontSize: '13px', cursor: 'pointer',
            border: tab === t.id ? `2px solid ${AZUL}` : '1px solid #d1d5db',
            background: tab === t.id ? AZUL : 'white', color: tab === t.id ? 'white' : '#374151',
          }}>{t.label}</button>
        ))}
      </div>

      {/* ══════════ REBALANCEO ══════════ */}
      {tab === 'rebalanceo' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '18px' }}>
            <div><label style={labelS}>Planta *</label><select style={inputS} value={idPlanta} onChange={(e) => { setIdPlanta(e.target.value); setIdProducto('') }}><option value="">Seleccionar</option>{plantas.map((p) => <option key={p.id_planta} value={p.id_planta}>{p.nombre}</option>)}</select></div>
            <div><label style={labelS}>Producto *</label><select style={inputS} value={idProducto} onChange={(e) => setIdProducto(e.target.value)} disabled={!idPlanta}><option value="">Seleccionar</option>{productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></div>
            <div><label style={labelS}>Período (cuota de planta) *</label><select style={inputS} value={idCuotaPlanta} onChange={(e) => setIdCuotaPlanta(e.target.value)} disabled={!cuotasPlanta.length}><option value="">Seleccionar</option>{cuotasPlanta.map((c) => <option key={c.id} value={c.id}>{fmtFecha(c.fecha_inicio)} → {fmtFecha(c.fecha_fin)} · {fmtGLS(base(c))} GLS</option>)}</select></div>
          </div>

          {!plantaCuota ? (
            <p style={{ textAlign: 'center', color: GRIS, padding: '30px' }}>Selecciona planta, producto y período para ver la distribución.</p>
          ) : (
            <>
              <div style={{ overflowX: 'auto', border: '1px solid #e5e7eb', borderRadius: '10px', marginBottom: '16px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', backgroundColor: 'white' }}>
                  <thead style={{ backgroundColor: AZUL, color: 'white' }}>
                    <tr>
                      <th style={thS}>ASESOR</th>
                      <th style={{ ...thS, textAlign: 'right' }}>ASIGNADO</th>
                      <th style={{ ...thS, textAlign: 'right' }}>CEDIBLE</th>
                      <th style={{ ...thS, textAlign: 'right' }}>% PART.</th>
                      <th style={{ ...thS, textAlign: 'right' }}>MÍN. PERMITIDO</th>
                      <th style={{ ...thS, textAlign: 'right' }}>NUEVO *</th>
                      <th style={{ ...thS, textAlign: 'right' }}>DELTA</th>
                    </tr>
                  </thead>
                  <tbody>
                    {asesorCuotas.map((c) => {
                      const nuevo = Number(targets[c.id] || 0)
                      const delta = nuevo - base(c)
                      const fuera = nuevo < piso(c) - 0.009
                      return (
                        <tr key={c.id} style={{ borderBottom: '1px solid #eee', background: fuera ? '#FEF2F2' : 'white' }}>
                          <td style={{ ...tdS, fontWeight: 700 }}>{c.asesor_nombre}{reservedOut(c.id) > 0 && <span title="Solicitudes salientes pendientes" style={{ marginLeft: 6, background: '#FEF3C7', color: '#92400E', borderRadius: 999, padding: '2px 7px', fontSize: 10, fontWeight: 800 }}>⏳ {fmtGLS(reservedOut(c.id))}</span>}</td>
                          <td style={{ ...tdS, textAlign: 'right' }}>{fmtGLS(base(c))}</td>
                          <td style={{ ...tdS, textAlign: 'right', color: VERDE }}>{fmtGLS(cedible(c))}</td>
                          <td style={{ ...tdS, textAlign: 'right' }}>{poolBase ? ((base(c) / poolBase) * 100).toFixed(1) : '0.0'}%</td>
                          <td style={{ ...tdS, textAlign: 'right', color: GRIS }}>{fmtGLS(piso(c))}</td>
                          <td style={{ ...tdS, textAlign: 'right' }}>
                            <input type="number" step="0.01" value={targets[c.id] || ''} onChange={(e) => setTargets((t) => ({ ...t, [c.id]: e.target.value }))}
                              style={{ ...inputS, width: '110px', textAlign: 'right', borderColor: fuera ? ROJO : '#d1d5db', fontWeight: 800 }} />
                          </td>
                          <td style={{ ...tdS, textAlign: 'right', fontWeight: 800, color: delta > 0 ? VERDE : delta < 0 ? ROJO : GRIS }}>
                            {delta > 0 ? '+' : ''}{fmtGLS(delta)}
                          </td>
                        </tr>
                      )
                    })}
                    <tr style={{ background: '#F9FAFB', borderTop: '2px solid #e5e7eb' }}>
                      <td style={{ ...tdS, fontWeight: 800 }}>SIN ASIGNAR (remanente)</td>
                      <td style={{ ...tdS, textAlign: 'right' }}>{fmtGLS(sinAsignarActual)}</td>
                      <td style={tdS}></td><td style={tdS}></td><td style={tdS}></td>
                      <td style={{ ...tdS, textAlign: 'right', fontWeight: 800, color: sinAsignarNueva < -0.009 ? ROJO : AZUL }}>{fmtGLS(sinAsignarNueva)}</td>
                      <td style={{ ...tdS, textAlign: 'right', color: GRIS }}>{fmtGLS(sinAsignarNueva - sinAsignarActual)}</td>
                    </tr>
                    <tr style={{ background: AZUL, color: 'white' }}>
                      <td style={{ ...tdS, fontWeight: 900 }}>TOTAL</td>
                      <td style={{ ...tdS, textAlign: 'right', fontWeight: 900, color: 'white' }}>{fmtGLS(poolBase)}</td>
                      <td style={tdS}></td><td style={tdS}></td><td style={tdS}></td>
                      <td style={{ ...tdS, textAlign: 'right', fontWeight: 900, color: 'white' }}>{fmtGLS(sumaNueva + sinAsignarNueva)}</td>
                      <td style={{ ...tdS, textAlign: 'right', fontWeight: 900, color: 'white' }}>0 ✔</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {sinAsignarNueva < -0.009 && (
                <p style={{ background: '#FEE2E2', border: '1px solid #FCA5A5', color: '#991B1B', borderRadius: 8, padding: '10px', fontSize: 13 }}>
                  ⚠️ Estás asignando {fmtGLS(Math.abs(sinAsignarNueva))} GLS más de lo que existe en la cuota de planta. Reduce algún objetivo.
                </p>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '14px', marginTop: '14px' }}>
                <div><label style={labelS}>Criterio *</label><select style={inputS} value={criterio} onChange={(e) => setCriterio(e.target.value)}><option value="">Seleccionar…</option>{CRITERIOS.map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
                <div><label style={labelS}>Motivo / justificación *</label><input style={inputS} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej: Refuerzo a Asesor C por compromiso con cliente minero…" /></div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '18px' }}>
                <Boton variante="primary" disabled={!validoRebalanceo || guardando} onClick={() => setModalAplicar(true)}>⚖️ Aplicar rebalanceo ({movimientos.length})</Boton>
              </div>
            </>
          )}
        </>
      )}

      {/* ══════════ PUNTUAL ══════════ */}
      {tab === 'puntual' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '18px' }}>
            <div><label style={labelS}>Planta *</label><select style={inputS} value={idPlanta} onChange={(e) => { setIdPlanta(e.target.value); setIdProducto('') }}><option value="">Seleccionar</option>{plantas.map((p) => <option key={p.id_planta} value={p.id_planta}>{p.nombre}</option>)}</select></div>
            <div><label style={labelS}>Producto *</label><select style={inputS} value={idProducto} onChange={(e) => setIdProducto(e.target.value)} disabled={!idPlanta}><option value="">Seleccionar</option>{productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></div>
            <div><label style={labelS}>Período *</label><select style={inputS} value={idCuotaPlanta} onChange={(e) => setIdCuotaPlanta(e.target.value)} disabled={!cuotasPlanta.length}><option value="">Seleccionar</option>{cuotasPlanta.map((c) => <option key={c.id} value={c.id}>{fmtFecha(c.fecha_inicio)} → {fmtFecha(c.fecha_fin)}</option>)}</select></div>
          </div>
          {asesorCuotas.length < 2 ? (
            <p style={{ textAlign: 'center', color: GRIS, padding: '30px' }}>Se necesitan al menos dos cuotas de asesor en este período.</p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
              <div><label style={labelS}>Origen (cede) *</label><select style={inputS} value={pOrigen} onChange={(e) => setPOrigen(e.target.value)}><option value="">Seleccionar…</option>{asesorCuotas.map((c) => <option key={c.id} value={c.id}>{c.asesor_nombre} · cedible {fmtGLS(cedible(c))}</option>)}</select></div>
              <div><label style={labelS}>Destino (recibe) *</label><select style={inputS} value={pDestino} onChange={(e) => setPDestino(e.target.value)}><option value="">Seleccionar…</option>{asesorCuotas.filter((c) => c.id !== pOrigen).map((c) => <option key={c.id} value={c.id}>{c.asesor_nombre}</option>)}</select></div>
              <div><label style={labelS}>Cantidad (GLS) *</label><input type="number" step="0.01" style={inputS} value={pCantidad} onChange={(e) => setPCantidad(e.target.value)} placeholder="0.00" /></div>
              <div><label style={labelS}>Criterio *</label><select style={inputS} value={pCriterio} onChange={(e) => setPCriterio(e.target.value)}><option value="">Seleccionar…</option>{CRITERIOS.map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
              <div style={{ gridColumn: '1 / -1' }}><label style={labelS}>Motivo *</label><input style={inputS} value={pMotivo} onChange={(e) => setPMotivo(e.target.value)} placeholder="Justificación de la decisión…" /></div>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '18px' }}>
            <Boton variante="primary" disabled={guardando} onClick={aplicarPuntual}>⇄ Aplicar movimiento</Boton>
          </div>
        </>
      )}

      {/* ══════════ HISTORIAL ══════════ */}
      {tab === 'historial' && (
        lotes.length === 0 ? <p style={{ textAlign: 'center', color: GRIS, padding: '30px' }}>Aún no hay rebalanceos ni movimientos registrados.</p> : (
          <div style={{ display: 'grid', gap: '12px' }}>
            {lotes.map((l) => (
              <div key={l.lote} style={{ border: '1px solid #e5e7eb', borderLeft: `5px solid ${l.criterio === 'REVERSION' ? AMBAR : AZUL}`, borderRadius: 10, padding: '14px 16px', background: 'white' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <strong style={{ color: '#374151' }}>Lote {l.lote.slice(0, 8)} · {l.criterio}{l.revertido && <span style={{ marginLeft: 8, background: '#FEF3C7', color: '#92400E', borderRadius: 999, padding: '2px 8px', fontSize: 11, fontWeight: 800 }}>REVERTIDO</span>}</strong>
                  <span style={{ color: GRIS, fontSize: 12 }}>{fmtFecha(l.fecha)} · {l.usuario} · {l.moves.filter((m) => m.criterio !== 'REVERSION').length} movimiento(s)</span>
                </div>
                <div style={{ marginTop: 8, fontSize: 13, color: '#374151' }}>{l.moves[0]?.detalle}</div>
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <button onClick={() => setLoteAbierto(loteAbierto === l.lote ? null : l.lote)} style={{ border: '1px solid #d1d5db', background: 'white', borderRadius: 6, padding: '4px 10px', fontSize: 12, fontWeight: 700, cursor: 'pointer', color: '#374151' }}>{loteAbierto === l.lote ? 'Ocultar detalle' : 'Ver detalle'}</button>
                  {puedeRevertir(l) && l.criterio !== 'REVERSION' && (
                    <button onClick={() => setModalRevertir(l)} style={{ border: `1px solid ${ROJO}`, background: 'white', borderRadius: 6, padding: '4px 10px', fontSize: 12, fontWeight: 700, cursor: 'pointer', color: ROJO }}>↩️ Revertir</button>
                  )}
                </div>
                {loteAbierto === l.lote && (
                  <div style={{ marginTop: 10, border: '1px solid #f3f4f6', borderRadius: 8, overflow: 'hidden' }}>
                    {l.moves.map((m) => (
                      <div key={m.id} style={{ padding: '8px 12px', borderBottom: '1px solid #f3f4f6', fontSize: 12.5, display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                        <span>{m.detalle}</span>
                        <strong style={{ color: (m.campos_modificados?.delta || 0) > 0 ? VERDE : ROJO }}>{(m.campos_modificaciones?.delta || m.campos_modificados?.delta || 0) > 0 ? '+' : ''}{fmtGLS(Math.abs(m.campos_modificados?.delta || 0))}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      )}

      {/* ══════════ MODAL CONFIRMAR REBALANCEO ══════════ */}
      {modalAplicar && (
        <div style={overlayS}>
          <div style={{ backgroundColor: 'white', padding: 26, borderRadius: 12, width: '100%', maxWidth: 560, maxHeight: '90vh', overflowY: 'auto' }}>
            <h3 style={{ margin: '0 0 12px', color: AZUL, fontSize: 19 }}>⚖️ Confirmar rebalanceo</h3>
            <p style={{ fontSize: 13, color: GRIS, marginBottom: 12 }}>{plantaCuota?.planta_nombre} · {plantaCuota?.producto_nombre} · {fmtFecha(plantaCuota?.fecha_inicio)} → {fmtFecha(plantaCuota?.fecha_fin)} · Criterio: <strong>{criterio}</strong></p>
            <div style={{ border: '1px solid #e5e7eb', borderRadius: 8, overflow: 'hidden', marginBottom: 12 }}>
              {movimientos.map((m) => (
                <div key={m.c.id} style={{ padding: '8px 12px', borderBottom: '1px solid #f3f4f6', fontSize: 13, display: 'flex', justifyContent: 'space-between' }}>
                  <span>{m.c.asesor_nombre}</span>
                  <strong style={{ color: m.delta > 0 ? VERDE : ROJO }}>{m.delta > 0 ? '+' : ''}{fmtGLS(m.delta)} GLS → {fmtGLS(base(m.c) + m.delta)}</strong>
                </div>
              ))}
              <div style={{ padding: '8px 12px', fontSize: 13, display: 'flex', justifyContent: 'space-between', background: '#F9FAFB' }}>
                <span>SIN ASIGNAR resultante</span><strong style={{ color: AZUL }}>{fmtGLS(sinAsignarNueva)} GLS</strong>
              </div>
            </div>
            {pendSalientes.filter((s) => movimientos.some((m) => m.c.id === s.id_cuota_origen)).length > 0 && (
              <p style={{ background: '#FEF3C7', border: '1px solid #FDE68A', color: '#92400E', borderRadius: 8, padding: 10, fontSize: 12.5 }}>
                ⚠️ Se auto-cancelarán {pendSalientes.filter((s) => movimientos.some((m) => m.c.id === s.id_cuota_origen)).length} solicitud(es) saliente(s) pendiente(s) de los asesores afectados.
              </p>
            )}
            <p style={{ fontSize: 13, color: '#374151', background: '#F9FAFB', border: '1px solid #F3F4F6', borderRadius: 8, padding: 10 }}><strong>Motivo:</strong> {motivo}</p>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <Boton variante="outline" onClick={() => setModalAplicar(false)} style={{ flex: 1 }} disabled={guardando}>Volver</Boton>
              <Boton variante="success" onClick={aplicarRebalanceo} style={{ flex: 2 }} disabled={guardando}>{guardando ? 'Aplicando…' : 'Confirmar y aplicar'}</Boton>
            </div>
          </div>
        </div>
      )}

      {/* ══════════ MODAL REVERTIR ══════════ */}
      {modalRevertir && (
        <div style={overlayS}>
          <div style={{ backgroundColor: 'white', padding: 26, borderRadius: 12, width: '100%', maxWidth: 460 }}>
            <h3 style={{ margin: '0 0 12px', color: ROJO, fontSize: 19 }}>↩️ Revertir lote</h3>
            <p style={{ fontSize: 13, color: '#374151', marginBottom: 16 }}>
              Se creará un <strong>lote inverso</strong> que deshace los {modalRevertir.moves.filter((m) => m.criterio !== 'REVERSION').length} movimiento(s) del lote {modalRevertir.lote.slice(0, 8)}. Nada se borra: la reversión queda trazada.
            </p>
            <div style={{ display: 'flex', gap: 10 }}>
              <Boton variante="outline" onClick={() => setModalRevertir(null)} style={{ flex: 1 }} disabled={guardando}>Cancelar</Boton>
              <Boton variante="danger" onClick={revertir} style={{ flex: 2 }} disabled={guardando}>{guardando ? 'Revirtiendo…' : 'Confirmar reversión'}</Boton>
            </div>
          </div>
        </div>
      )}
    </Card>
  )
}
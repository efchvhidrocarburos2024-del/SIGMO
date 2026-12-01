import { useState, useEffect, useRef } from 'react'
import { supabase } from '../../supabase'
import toast from 'react-hot-toast'
import { Card, Boton } from '../ui'
import AvisoAdelantosPendientes from './consultas/AvisoAdelantosPendientes'

const fmt = (n) => new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 }).format(Number(n || 0))

const solapan = (aIni, aFin, bIni, bFin) => {
  if (!aIni || !aFin || !bIni || !bFin) return false
  return new Date(aIni) <= new Date(bFin) && new Date(aFin) >= new Date(bIni)
}

const ESTILOS_FECHA = `
  .rc-date::-webkit-calendar-picker-indicator { display: none; opacity: 0; }
  .rc-date { cursor: pointer; }
`

const dateInputStyle = {
  width: '100%', padding: '10px', paddingRight: '35px', borderRadius: '6px',
  border: '1px solid #d1d5db', fontSize: '13px', backgroundColor: 'white',
  color: 'black', boxSizing: 'border-box',
}

const calendarBtnStyle = {
  position: 'absolute', right: '7px', top: '50%', transform: 'translateY(-50%)',
  fontSize: '16px', cursor: 'pointer', background: 'none', border: 'none',
  padding: '2px', lineHeight: 1,
}

const EMPTY_PRODUCT = {
  id_grupo: '', id_producto: '', cantidad: '', tipo_cuota: 'Bolsa',
  fecha_inicio: '', fecha_fin: '', observaciones: '1',
  compensacion: false, id_planta_alterna: '', cantidad_compensada: '',
}

export default function RegistrarCuota({ onVolver, rol }) {
  const [tipoRegistro, setTipoRegistro] = useState('planta')
  const [plantas, setPlantas] = useState([])
  const [proveedores, setProveedores] = useState([])
  const [grupos, setGrupos] = useState([])
  const [productos, setProductos] = useState([])
  const [asesores, setAsesores] = useState([])

  const [idPlanta, setIdPlanta] = useState('')
  const [idProveedor, setIdProveedor] = useState('')
  const [idAsesor, setIdAsesor] = useState('')

  const [productosForm, setProductosForm] = useState([{ ...EMPTY_PRODUCT }])
  const [guardando, setGuardando] = useState(false)
  const [resumenPlanta, setResumenPlanta] = useState({})
  
  // Estados para el flujo de pendientes
  const [pendientes, setPendientes] = useState(() => {
    const saved = localStorage.getItem('sigmo_pendientes_asesor')
    return saved ? JSON.parse(saved) : null
  })
  const [isResolvingPending, setIsResolvingPending] = useState(false)

  const dateRefs = useRef({})

  useEffect(() => {
    const cargarDatos = async () => {
      const [p, prov, g, prod, ases] = await Promise.all([
        supabase.from('plantas').select('id_planta, nombre, codigo').eq('activo', true).order('nombre'),
        supabase.from('proveedores').select('id, nombre, codigo').eq('activo', true).order('nombre'),
        supabase.from('grupos_productos').select('id, nombre, codigo').eq('activo', true).order('codigo'),
        supabase.from('productos').select('id, nombre, codigo, id_grupo_producto').eq('activo', true).order('nombre'),
        supabase.from('usuarios').select('id_usuario, nombre_completo, email').eq('activo', true).order('nombre_completo'),
      ])
      setPlantas(p.data || []); setProveedores(prov.data || []); setGrupos(g.data || [])
      setProductos(prod.data || []); setAsesores(ases.data || [])
    }
    cargarDatos()
  }, [])

  // Sincronizar pendientes con localStorage
  useEffect(() => {
    if (pendientes) {
      localStorage.setItem('sigmo_pendientes_asesor', JSON.stringify(pendientes))
    } else {
      localStorage.removeItem('sigmo_pendientes_asesor')
    }
  }, [pendientes])

  // ── Resumen de disponible para modo Asesor (anti-sobregiro) ──
  useEffect(() => {
    let vivo = true
    const recalcular = async () => {
      if (tipoRegistro !== 'asesor' || !idPlanta) { setResumenPlanta({}); return }
      const nuevo = {}
      for (let i = 0; i < productosForm.length; i++) {
        const p = productosForm[i]
        if (!p.id_producto || !p.fecha_inicio || !p.fecha_fin) continue
        try {
          const [qPlanta, qAsesores] = await Promise.all([
            supabase.from('cuotas')
              .select('cantidad, cantidad_reasignada, cantidad_adicional, cantidad_adelanto, fecha_inicio, fecha_fin')
              .eq('id_planta', idPlanta).eq('id_producto', p.id_producto)
              .eq('tipo_registro', 'planta').eq('estado', 'activa'),
            supabase.from('cuotas')
              .select('cantidad, cantidad_reasignada, cantidad_adicional, cantidad_adelanto, fecha_inicio, fecha_fin')
              .eq('id_planta', idPlanta).eq('id_producto', p.id_producto)
              .eq('tipo_registro', 'asesor').eq('estado', 'activa'),
          ])
          const disp = (c) => Number(c.cantidad || 0) + Number(c.cantidad_reasignada || 0) + Number(c.cantidad_adicional || 0) + Number(c.cantidad_adelanto || 0)
          const filasPlanta = (qPlanta.data || []).filter((f) => solapan(f.fecha_inicio, f.fecha_fin, p.fecha_inicio, p.fecha_fin))
          const filasAsesor = (qAsesores.data || []).filter((f) => solapan(f.fecha_inicio, f.fecha_fin, p.fecha_inicio, p.fecha_fin))
          const totalPlanta = filasPlanta.reduce((s, f) => s + disp(f), 0)
          const totalAsesor = filasAsesor.reduce((s, f) => s + disp(f), 0)
          const totalNuevas = productosForm.filter((x) => x.id_producto === p.id_producto).reduce((s, x) => s + Number(x.cantidad || 0), 0)
          nuevo[i] = {
            totalPlanta, totalAsesorExistente: totalAsesor, totalNuevas,
            disponible: totalPlanta - totalAsesor,
            excedente: Math.max(0, (totalAsesor + totalNuevas) - totalPlanta),
            tieneCuotaPlanta: totalPlanta > 0,
          }
        } catch (e) { console.warn('Error calculando resumen', e) }
      }
      if (vivo) setResumenPlanta(nuevo)
    }
    recalcular()
    return () => { vivo = false }
  }, [tipoRegistro, idPlanta, productosForm])

  const camposObligatoriosCompletos = idPlanta && idProveedor && (tipoRegistro === 'planta' || idAsesor)

  const abrirPicker = (key) => {
    const el = dateRefs.current[key]
    if (!el) return
    try {
      if (typeof el.showPicker === 'function') el.showPicker()
      else el.focus()
    } catch {
      el.focus()
    }
  }

  const agregarProducto = () => {
    setProductosForm([...productosForm, { ...EMPTY_PRODUCT }])
  }

  const actualizarProducto = (index, campo, valor) => {
    const nuevos = [...productosForm]
    nuevos[index][campo] = valor
    if (campo === 'id_grupo') nuevos[index].id_producto = ''
    if (campo === 'tipo_cuota' || campo === 'fecha_inicio') {
      const inicio = nuevos[index].fecha_inicio
      if (nuevos[index].tipo_cuota === 'Diaria' && inicio) {
        nuevos[index].fecha_fin = inicio
      } else if (nuevos[index].tipo_cuota === 'Paquete' && inicio) {
        const f = new Date(inicio + 'T00:00:00')
        const primero = new Date(f.getFullYear(), f.getMonth(), 1)
        const ultimo = new Date(f.getFullYear(), f.getMonth() + 1, 0)
        nuevos[index].fecha_inicio = primero.toISOString().split('T')[0]
        nuevos[index].fecha_fin = ultimo.toISOString().split('T')[0]
      }
    }
    setProductosForm(nuevos)
  }

  const eliminarProducto = (index) => {
    if (productosForm.length > 1) setProductosForm(productosForm.filter((_, i) => i !== index))
  }

  const resetFormulario = () => {
    setProductosForm([{ ...EMPTY_PRODUCT }])
    setIdPlanta('')
    setIdProveedor('')
    setIdAsesor('')
    setIsResolvingPending(false)
  }

  const resolverPendiente = () => {
    if (!pendientes) return
    setTipoRegistro('asesor')
    setIdPlanta(pendientes.idPlanta)
    setIdProveedor(pendientes.idProveedor)
    setProductosForm(pendientes.productos)
    setIsResolvingPending(true)
    // No limpiamos pendientes aquí, para conservar el saldo original
  }

  const guardar = async () => {
    if (!idPlanta || !idProveedor) return toast.error('Selecciona Planta y Proveedor')
    if (tipoRegistro === 'asesor' && !idAsesor) return toast.error('Selecciona un Asesor')

    // 1. Validaciones Generales
    for (const p of productosForm) {
      if (!p.id_grupo || !p.id_producto || !p.cantidad || !p.fecha_inicio || !p.fecha_fin) {
        return toast.error('Completa todos los campos de los productos')
      }
      if (Number(p.cantidad) < 0) return toast.error('La cantidad no puede ser negativa')
      if (new Date(p.fecha_fin) < new Date(p.fecha_inicio)) return toast.error('La fecha fin no puede ser menor a la fecha inicio')
      if (p.compensacion && (!p.id_planta_alterna || Number(p.cantidad_compensada) <= 0)) {
        return toast.error('Compensación requiere planta alterna y cantidad > 0')
      }
      if (p.compensacion && p.id_planta_alterna === idPlanta) {
        return toast.error('La planta alterna debe ser distinta a la planta origen')
      }
    }

    // 1.1 Validación específica para Resolver Pendientes (No asignar más de lo pendiente)
    if (tipoRegistro === 'asesor' && isResolvingPending && pendientes) {
      for (const p of productosForm) {
        const orig = pendientes.productos.find(x => x.id_producto === p.id_producto)
        if (orig && Number(p.cantidad) > Number(orig.cantidad)) {
          const nombre = productos.find(x => x.id === p.id_producto)?.nombre || 'Producto'
          return toast.error(`La cantidad para ${nombre} no puede exceder los ${orig.cantidad} GLS pendientes.`)
        }
      }
    }

    // 2. Validación: producto repetido en el mismo formulario
    const vistos = new Set()
    for (const p of productosForm) {
      if (vistos.has(p.id_producto)) {
        const nombre = productos.find((x) => x.id === p.id_producto)?.nombre || 'Un producto'
        return toast.error(`${nombre} aparece dos veces en el formulario. Elimina una fila o cámbiala.`, { duration: 5000 })
      }
      vistos.add(p.id_producto)
    }

    // 3. Validación: duplicado en BD
    for (const p of productosForm) {
      const nombre = productos.find((x) => x.id === p.id_producto)?.nombre || 'Producto'
      let q = supabase.from('cuotas')
        .select('id')
        .eq('id_planta', idPlanta)
        .eq('id_proveedor', idProveedor)
        .eq('id_producto', p.id_producto)
        .eq('tipo_registro', tipoRegistro)
        .eq('fecha_inicio', p.fecha_inicio)
        .eq('fecha_fin', p.fecha_fin)
        .neq('estado', 'cancelada')
      if (tipoRegistro === 'asesor') q = q.eq('id_asesor', idAsesor)

      const { data, error } = await q
      if (error) return toast.error('Error validando duplicados: ' + error.message)
      if (data && data.length > 0) {
        return toast.error(
          `Duplicado detectado: ya existe una cuota ${tipoRegistro === 'planta' ? 'de planta' : 'de asesor'} de ${nombre} para el período ${p.fecha_inicio} → ${p.fecha_fin}. Edítala en "Consultar y Editar".`,
          { duration: 6000 }
        )
      }
    }

    // 4. Validación: sobregiro (solo modo Asesor)
    if (tipoRegistro === 'asesor') {
      const porProducto = new Map()
      productosForm.forEach((p) => {
        const acc = porProducto.get(p.id_producto) || { totalNuevo: 0 }
        acc.totalNuevo += Number(p.cantidad || 0)
        porProducto.set(p.id_producto, acc)
      })
      const errores = []
      for (const [idProd, info] of porProducto.entries()) {
        const nombre = productos.find((pr) => pr.id === idProd)?.nombre || 'Producto'
        const ref = productosForm.find((x) => x.id_producto === idProd)
        const [qPlanta, qAsesores] = await Promise.all([
          supabase.from('cuotas')
            .select('cantidad, cantidad_reasignada, cantidad_adicional, cantidad_adelanto, fecha_inicio, fecha_fin')
            .eq('id_planta', idPlanta).eq('id_producto', idProd).eq('tipo_registro', 'planta').eq('estado', 'activa'),
          supabase.from('cuotas')
            .select('cantidad, cantidad_reasignada, cantidad_adicional, cantidad_adelanto, fecha_inicio, fecha_fin')
            .eq('id_planta', idPlanta).eq('id_producto', idProd).eq('tipo_registro', 'asesor').eq('estado', 'activa'),
        ])
        const disp = (c) => Number(c.cantidad || 0) + Number(c.cantidad_reasignada || 0) + Number(c.cantidad_adicional || 0) + Number(c.cantidad_adelanto || 0)
        const plantaSolap = (qPlanta.data || []).filter((f) => solapan(f.fecha_inicio, f.fecha_fin, ref.fecha_inicio, ref.fecha_fin))
        const asesSolap = (qAsesores.data || []).filter((f) => solapan(f.fecha_inicio, f.fecha_fin, ref.fecha_inicio, ref.fecha_fin))
        const totalPlanta = plantaSolap.reduce((s, f) => s + disp(f), 0)
        const totalAsesor = asesSolap.reduce((s, f) => s + disp(f), 0)
        if (totalPlanta === 0) {
          errores.push(`❌ ${nombre}: no hay cuota de planta para el período ${ref.fecha_inicio} → ${ref.fecha_fin}`)
          continue
        }
        const despues = totalAsesor + info.totalNuevo
        if (despues > totalPlanta) {
          errores.push(
            `❌ ${nombre}: excedería el disponible de planta.\n` +
            `   • Cuota de planta: ${fmt(totalPlanta)} GLS\n` +
            `   • Ya asignado a asesores: ${fmt(totalAsesor)} GLS\n` +
            `   • Quieres asignar ahora: ${fmt(info.totalNuevo)} GLS\n` +
            `   • Sobregiro: ${fmt(despues - totalPlanta)} GLS`
          )
        }
      }
      if (errores.length > 0) {
        toast.error('No se puede registrar: sobregiro detectado', { duration: 6000 })
        alert(errores.join('\n\n'))
        return
      }
    }

    setGuardando(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      
      // Guardamos TODOS los productos
      for (const p of productosForm) {
        const registro = {
          tipo_registro: tipoRegistro,
          id_planta: idPlanta,
          id_proveedor: idProveedor,
          id_asesor: tipoRegistro === 'asesor' ? idAsesor : null,
          id_producto: p.id_producto,
          id_grupo_producto: p.id_grupo,
          fecha_inicio: p.fecha_inicio,
          fecha_fin: p.fecha_fin,
          tipo_cuota: p.tipo_cuota,
          cantidad: Number(p.cantidad),
          observaciones: tipoRegistro === 'asesor' ? 2 : parseInt(p.observaciones, 10),
          compensacion: p.compensacion || false,
          id_planta_alterna: p.compensacion ? p.id_planta_alterna : null,
          cantidad_compensada: p.compensacion ? Number(p.cantidad_compensada || 0) : 0,
          cantidad_adicional: 0,
          cantidad_adelanto: 0,
          estado: 'activa',
          creado_por: user?.id,
        }
        const { data, error } = await supabase.from('cuotas').insert(registro).select()
        if (error) throw error
        await supabase.from('cuotas_historial').insert({
          id_cuota: data[0].id, accion: 'REGISTRO',
          detalle: `Registro de cuota ${tipoRegistro} por ${Number(p.cantidad)} GLS`,
          usuario_id: user?.id,
        })
      }

      // Evaluamos si era un pendiente por Asesor o un registro normal
      if (tipoRegistro === 'asesor' && isResolvingPending && pendientes) {
        const productosRestantes = [];
        
        // Calculamos cuánto se ha guardado de cada producto pendiente
        pendientes.productos.forEach(prodPendiente => {
          const totalGuardado = productosForm
            .filter(p => p.id_producto === prodPendiente.id_producto)
            .reduce((sum, p) => sum + Number(p.cantidad || 0), 0);

          const cantidadOriginal = Number(prodPendiente.cantidad || 0);
          const saldo = cantidadOriginal - totalGuardado;

          if (saldo > 0) {
            productosRestantes.push({
              ...prodPendiente,
              cantidad: String(saldo) // Guardamos el nuevo saldo
            });
          }
        });

        if (productosRestantes.length > 0) {
          // Aún queda saldo por asignar a otro asesor
          setPendientes({ ...pendientes, productos: productosRestantes });
          const saldoTotal = productosRestantes.reduce((s, p) => s + Number(p.cantidad), 0);
          toast.success(`Asignación parcial guardada. Quedan ${saldoTotal} GLS pendientes.`, { duration: 5000 });
          resetFormulario(); // Vuelve al formulario limpio, el banner seguirá abajo
        } else {
          // Se asignó todo el saldo
          setPendientes(null);
          toast.success('Pendiente resuelto: Cuota por Asesor registrada exitosamente');
          onVolver();
        }
      } 
      else if (tipoRegistro === 'planta') {
        const pendientesNuevos = productosForm.filter(p => p.observaciones === '2')
        
        if (pendientesNuevos.length > 0) {
          setPendientes({
            idPlanta,
            idProveedor,
            productos: pendientesNuevos
          })
          toast.success('Cuota de Planta guardada. Tienes pendientes por Asignar a Asesor.');
          resetFormulario()
        } else {
          toast.success('Cuota registrada exitosamente')
          onVolver()
        }
      } else {
        toast.success('Cuota por Asesor registrada exitosamente')
        onVolver()
      }
      
    } catch (error) {
      toast.error('Error al guardar: ' + error.message)
    } finally {
      setGuardando(false)
    }
  }

  const CampoFecha = ({ label, value, onChange, readOnly, refKey }) => (
    <div>
      <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold', fontSize: '12px' }}>{label}</label>
      <div style={{ position: 'relative' }}>
        <input
          type="date"
          className="rc-date"
          ref={(el) => { dateRefs.current[refKey] = el }}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          readOnly={readOnly}
          style={{ ...dateInputStyle, backgroundColor: readOnly ? '#f3f4f6' : 'white' }}
        />
        <button
          type="button"
          title={readOnly ? 'Bloqueado (tipo Diaria)' : 'Abrir calendario'}
          onClick={() => !readOnly && abrirPicker(refKey)}
          disabled={readOnly}
          style={{ ...calendarBtnStyle, cursor: readOnly ? 'not-allowed' : 'pointer', opacity: readOnly ? 0.5 : 1 }}
        >📅</button>
      </div>
    </div>
  )

  return (
    <>
      <Card style={{ padding: '30px', maxWidth: '1200px', margin: '0 auto', marginBottom: pendientes ? '100px' : '0' }}>
        <style>{ESTILOS_FECHA}</style>
        <h2 style={{ color: '#0033A0', marginBottom: '20px', textAlign: 'center' }}>Registrar Nueva Cuota</h2>

        <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', justifyContent: 'center' }}>
          <Boton variante={tipoRegistro === 'planta' ? 'primary' : 'outline'} onClick={() => { setTipoRegistro('planta'); setIdAsesor(''); setIsResolvingPending(false) }}>
            Por Planta
          </Boton>
          <Boton variante={tipoRegistro === 'asesor' ? 'primary' : 'outline'} onClick={() => setTipoRegistro('asesor')}>
            Por Asesor
          </Boton>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: tipoRegistro === 'asesor' ? '1fr 1fr 1fr' : '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
          {tipoRegistro === 'asesor' && (
            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', fontSize: '14px' }}>Asesor *</label>
              <select value={idAsesor} onChange={(e) => setIdAsesor(e.target.value)}
                style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', backgroundColor: 'white', color: 'black' }}>
                <option value="">Seleccionar Asesor</option>
                {asesores.map((a) => <option key={a.id_usuario} value={a.id_usuario}>{a.nombre_completo}</option>)}
              </select>
            </div>
          )}
          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', fontSize: '14px' }}>Planta *</label>
            <select value={idPlanta} onChange={(e) => setIdPlanta(e.target.value)} disabled={isResolvingPending}
              style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', backgroundColor: isResolvingPending ? '#f3f4f6' : 'white', color: 'black' }}>
              <option value="">Seleccionar Planta</option>
              {plantas.map((p) => <option key={p.id_planta} value={p.id_planta}>{p.nombre}</option>)}
            </select>
            {idPlanta && <small style={{ color: '#0033A0', fontWeight: 'bold', marginTop: '5px', display: 'block' }}>ID: {plantas.find((p) => p.id_planta === idPlanta)?.codigo}</small>}
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', fontSize: '14px' }}>Proveedor *</label>
            <select value={idProveedor} onChange={(e) => setIdProveedor(e.target.value)} disabled={isResolvingPending}
              style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', backgroundColor: isResolvingPending ? '#f3f4f6' : 'white', color: 'black' }}>
              <option value="">Seleccionar Proveedor</option>
              {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
            {idProveedor && <small style={{ color: '#0033A0', fontWeight: 'bold', marginTop: '5px', display: 'block' }}>ID: {proveedores.find((p) => p.id === idProveedor)?.codigo}</small>}
          </div>
        </div>

        {camposObligatoriosCompletos ? (
          <>
            <hr style={{ margin: '30px 0', border: 'none', borderTop: '2px solid #e5e7eb' }} />
            <h3 style={{ color: '#0033A0', marginBottom: '20px', textAlign: 'center' }}>
              {productosForm.length === 1 ? 'Producto Agregado (1)' : `Productos Agregados (${productosForm.length})`}
            </h3>

            {productosForm.map((prod, index) => {
              const resumen = resumenPlanta[index]
              return (
                <div key={index} style={{ background: '#f9fafb', padding: '20px', borderRadius: '8px', marginBottom: '15px', position: 'relative', border: '1px solid #e5e7eb' }}>
                  <h4 style={{ color: '#0033A0', marginBottom: '15px', fontSize: '16px', fontWeight: 'bold', marginTop: 0, textAlign: 'center' }}>Producto N°{index + 1}</h4>
                  {productosForm.length > 1 && !isResolvingPending && (
                    <button onClick={() => eliminarProducto(index)}
                      style={{ position: 'absolute', top: '10px', right: '10px', background: '#fee2e2', color: '#991b1b', border: 'none', borderRadius: '50%', width: '28px', height: '28px', cursor: 'pointer', fontWeight: 'bold', fontSize: '16px' }}>×</button>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '15px' }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold', fontSize: '12px' }}>Grupo Producto *</label>
                      <select value={prod.id_grupo} onChange={(e) => actualizarProducto(index, 'id_grupo', e.target.value)}
                        style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '13px', backgroundColor: 'white', color: 'black' }}>
                        <option value="">Seleccionar</option>
                        {grupos.map((g) => <option key={g.id} value={g.id}>{g.nombre}</option>)}
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold', fontSize: '12px' }}>Producto *</label>
                      <select value={prod.id_producto} onChange={(e) => actualizarProducto(index, 'id_producto', e.target.value)} disabled={!prod.id_grupo}
                        style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '13px', backgroundColor: !prod.id_grupo ? '#f3f4f6' : 'white', color: 'black' }}>
                        <option value="">Seleccionar</option>
                        {productos.filter((p) => p.id_grupo_producto === prod.id_grupo).map((p) => <option key={p.id} value={p.id}>{p.nombre} ({p.codigo})</option>)}
                      </select>
                      {!prod.id_grupo && <small style={{ color: '#6b7280', fontSize: '11px' }}>Primero selecciona un grupo</small>}
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold', fontSize: '12px' }}>Cantidad *</label>
                      <input type="number" step="0.01" value={prod.cantidad} onChange={(e) => actualizarProducto(index, 'cantidad', e.target.value)} placeholder="0.00"
                        style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '13px', backgroundColor: 'white', color: 'black', boxSizing: 'border-box' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold', fontSize: '12px' }}>Tipo de Cuota *</label>
                      <select value={prod.tipo_cuota} onChange={(e) => actualizarProducto(index, 'tipo_cuota', e.target.value)}
                        style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '13px', backgroundColor: 'white', color: 'black' }}>
                        <option value="Bolsa">Bolsa</option><option value="Diaria">Diaria</option><option value="Paquete">Paquete</option>
                      </select>
                    </div>

                    <CampoFecha
                      label="Fecha Inicio *"
                      value={prod.fecha_inicio}
                      onChange={(v) => actualizarProducto(index, 'fecha_inicio', v)}
                      readOnly={false}
                      refKey={`${index}-ini`}
                    />
                    <CampoFecha
                      label="Fecha Fin *"
                      value={prod.fecha_fin}
                      onChange={(v) => actualizarProducto(index, 'fecha_fin', v)}
                      readOnly={prod.tipo_cuota === 'Diaria'}
                      refKey={`${index}-fin`}
                    />

                    {/* Ocultar campo Observaciones si estamos en modo Asesor */}
                    {tipoRegistro === 'planta' && (
                      <div>
                        <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold', fontSize: '12px' }}>Observaciones *</label>
                        <select value={prod.observaciones} onChange={(e) => actualizarProducto(index, 'observaciones', e.target.value)}
                          style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '13px', backgroundColor: 'white', color: 'black' }}>
                          <option value="0">0 - Sin stock</option>
                          <option value="1">1 - Libre hasta agotar</option>
                          <option value="2">2 - Cuota asignada por asesor</option>
                          <option value="3">3 - Libre</option>
                        </select>
                      </div>
                    )}
                  </div>

                  {tipoRegistro === 'asesor' && resumen && resumen.tieneCuotaPlanta && (
                    <div style={{
                      marginTop: '12px', padding: '12px 14px', borderRadius: '8px', fontSize: '13px',
                      background: resumen.excedente > 0 ? '#FEE2E2' : '#DCFCE7',
                      border: `1px solid ${resumen.excedente > 0 ? '#FCA5A5' : '#86EFAC'}`,
                      color: resumen.excedente > 0 ? '#991B1B' : '#166534',
                    }}>
                      <strong>📊 Estado del disponible para este producto:</strong>
                      <div style={{ marginTop: '6px', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px' }}>
                        <div><small>🏭 Planta</small><div style={{ fontWeight: 800 }}>{fmt(resumen.totalPlanta)}</div></div>
                        <div><small>👥 Asignado</small><div style={{ fontWeight: 800 }}>{fmt(resumen.totalAsesorExistente)}</div></div>
                        <div><small>➕ Este registro</small><div style={{ fontWeight: 800 }}>{fmt(resumen.totalNuevas)}</div></div>
                        <div><small>{resumen.excedente > 0 ? '⚠️ Sobregiro' : '✅ Disponible'}</small>
                          <div style={{ fontWeight: 800, color: resumen.excedente > 0 ? '#B91C1C' : '#047857' }}>
                            {fmt(resumen.excedente > 0 ? resumen.excedente : (resumen.disponible - resumen.totalNuevas))} GLS
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                  {tipoRegistro === 'asesor' && resumen && !resumen.tieneCuotaPlanta && prod.id_producto && prod.fecha_inicio && prod.fecha_fin && (
                    <div style={{ marginTop: '12px', padding: '10px 14px', borderRadius: '8px', background: '#FEF3C7', border: '1px solid #FDE68A', color: '#92400E', fontSize: '12.5px' }}>
                      ⚠️ <strong>No hay cuota de planta registrada</strong> para este producto y período. Debes registrarla primero.
                    </div>
                  )}

                  {idPlanta && prod.fecha_inicio && prod.fecha_fin && (
                    <div style={{ marginTop: '12px' }}>
                      <AvisoAdelantosPendientes
                        idPlanta={idPlanta}
                        fechaInicio={prod.fecha_inicio}
                        fechaFin={prod.fecha_fin}
                        onDescontar={(m) => actualizarProducto(index, 'cantidad', String(Math.max(0, Number(prod.cantidad || 0) - m)))}
                      />
                    </div>
                  )}

                  {tipoRegistro === 'planta' && (
                    <div style={{ marginTop: '15px', padding: '15px', background: 'white', borderRadius: '6px', border: '1px solid #e5e7eb' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}>
                        <input type="checkbox" checked={prod.compensacion || false} onChange={(e) => actualizarProducto(index, 'compensacion', e.target.checked)} style={{ width: '18px', height: '18px' }} />
                        <span style={{ fontWeight: 'bold', fontSize: '13px' }}>¿Compensación?</span>
                      </label>
                      {prod.compensacion && (
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px', marginTop: '10px' }}>
                          <div>
                            <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold', fontSize: '12px' }}>Planta Alterna</label>
                            <select value={prod.id_planta_alterna || ''} onChange={(e) => actualizarProducto(index, 'id_planta_alterna', e.target.value)}
                              style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '13px', backgroundColor: 'white', color: 'black' }}>
                              <option value="">Seleccionar</option>
                              {plantas.filter((p) => p.id_planta !== idPlanta).map((p) => <option key={p.id_planta} value={p.id_planta}>{p.nombre}</option>)}
                            </select>
                          </div>
                          <div>
                            <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold', fontSize: '12px' }}>Cantidad Compensada</label>
                            <input type="number" step="0.01" value={prod.cantidad_compensada || ''} onChange={(e) => actualizarProducto(index, 'cantidad_compensada', e.target.value)} placeholder="0.00"
                              style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '13px', backgroundColor: 'white', color: 'black', boxSizing: 'border-box' }} />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}

            <div style={{ display: 'flex', gap: '15px', marginTop: '20px' }}>
              {/* Habilitamos el botón de agregar producto solo si no estamos resolviendo un pendiente, 
                  para forzar la asignación por partes si se desea */}
              {!isResolvingPending && (
                <Boton variante="outline" onClick={agregarProducto}>+ Agregar Producto</Boton>
              )}
              <Boton variante="primary" onClick={guardar} disabled={guardando} style={{ marginLeft: 'auto' }}>
                {guardando ? 'Guardando…' : '💾 Guardar Cuota'}
              </Boton>
            </div>
          </>
        ) : (
          <div style={{ textAlign: 'center', padding: '40px', color: '#6b7280' }}>
            <p style={{ fontSize: '16px', marginBottom: '10px' }}>⚠️ Completa los campos obligatorios para continuar</p>
            <p style={{ fontSize: '14px' }}>{tipoRegistro === 'asesor' ? 'Selecciona Asesor, Planta y Proveedor' : 'Selecciona Planta y Proveedor'}</p>
          </div>
        )}
      </Card>

      {/* Banner Inferior de Pendientes (Se oculta temporalmente si ya estamos resolviendo) */}
      {pendientes && !isResolvingPending && (
        <div style={{
          position: 'fixed', bottom: '20px', left: '50%', transform: 'translateX(-50%)',
          backgroundColor: '#FEF3C7', border: '1px solid #F59E0B', padding: '15px 25px',
          borderRadius: '8px', boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)', zIndex: 9999,
          display: 'flex', alignItems: 'center', gap: '20px', minWidth: '400px'
        }}>
          <span style={{ fontSize: '24px' }}>⚠️</span>
          <div style={{ flex: 1 }}>
            <strong style={{ color: '#92400E', display: 'block', fontSize: '14px' }}>
              Tienes cuotas pendientes por asignar Asesor
            </strong>
            <span style={{ color: '#B45309', fontSize: '13px' }}>
              Planta: {plantas.find(p => p.id_planta === pendientes.idPlanta)?.nombre} 
              ({pendientes.productos.reduce((s,p) => s + Number(p.cantidad), 0)} GLS en total)
            </span>
          </div>
          <Boton variante="primary" onClick={resolverPendiente} style={{ whiteSpace: 'nowrap' }}>
            Registrar Pendiente
          </Boton>
        </div>
      )}
    </>
  )
}
// src/components/stock/GestionStock.jsx
import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../supabase'
import toast from 'react-hot-toast'

import RegistrarCuota from './RegistrarCuota'
import RegistrarBDC from './RegistrarBDC'
import SolicitarCederCuota from './SolicitarCederCuota'
import ReasignarCuota from './ReasignarCuota'
import HistorialCuotas from './HistorialCuotas'
import ConsultaRegistros from './ConsultaRegistros'
import DashboardVentas from './DashboardVentas'
import DashboardCuotas from './DashboardCuotas'
import DashboardControlStock from './DashboardControlStock'

const AZUL_PROFUNDO = '#001B5E'
const AZUL_CORPORATIVO = '#0033A0'
const AZUL_MEDIO = '#0057D8'
const CYAN = '#00AEEF'
const BLANCO = '#FFFFFF'

const cardStyle = {
  backgroundColor: 'white', borderRadius: '12px', padding: '30px 20px', textAlign: 'center',
  boxShadow: '0 4px 6px rgba(0,0,0,0.05)', border: '2px solid transparent', cursor: 'pointer',
  transition: 'all 0.2s', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center'
}

const btnHeaderStyle = {
  background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.6)',
  color: BLANCO, padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: 'bold'
}

export default function GestionStock({ setPantalla, rol, permisos = [] }) {
  const [vista, setVista] = useState('menu')
  const [hoverCard, setHoverCard] = useState(null)
  const [sesion, setSesion] = useState(null)
  const [pendientesBandeja, setPendientesBandeja] = useState(0)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSesion(data?.session || null))
  }, [])

  const contarPendientes = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) return
      const hoy = new Date().toISOString().slice(0, 10)
      const { data } = await supabase
        .from('cuotas_solicitudes')
        .select('id, cuotas:cuotas!id_cuota_origen ( fecha_fin )')
        .eq('estado', 'pendiente')
        .eq('id_asesor_cedente', session.user.id)
      setPendientesBandeja((data || []).filter((s) => !s.cuotas || s.cuotas.fecha_fin >= hoy).length)
    } catch (e) {
      console.warn('No se pudo contar pendientes:', e?.message)
    }
  }, [])

  useEffect(() => {
    if (vista === 'menu') contarPendientes()
  }, [vista, contarPendientes])

  useEffect(() => {
    const avisar = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        if (!session) return
        const desde = new Date(Date.now() - 24 * 3600 * 1000).toISOString()
        const { data } = await supabase
          .from('cuotas_historial')
          .select('lote_id, cuotas ( id_asesor )')
          .eq('accion', 'REASIGNACION')
          .not('lote_id', 'is', null)
          .gte('created_at', desde)
        const n = new Set((data || []).filter((h) => h.cuotas?.id_asesor === session.user.id).map((h) => h.lote_id)).size
        if (n > 0) {
          toast(`Tu cuota fue reasignada en ${n} movimiento(s) del jefe en las últimas 24 h. Revisa tu historial.`, { icon: '🔁', duration: 6000 })
        }
      } catch (e) {
        console.warn('No se pudo verificar reasignaciones recientes:', e?.message)
      }
    }
    avisar()
  }, [])

  const propsTarjeta = (id) => ({
    onMouseEnter: () => setHoverCard(id),
    onMouseLeave: () => setHoverCard(null),
    style: {
      ...cardStyle,
      borderColor: hoverCard === id ? AZUL_CORPORATIVO : 'transparent',
      boxShadow: hoverCard === id ? '0 0 0 3px rgba(0,51,160,0.15), 0 10px 24px rgba(0,51,160,0.18)' : cardStyle.boxShadow,
      transform: hoverCard === id ? 'translateY(-4px)' : 'translateY(0)',
    },
  })

  const puedeRegistrar = permisos.includes('registrar_stock') ||
    ['admin_sistema','admin_planta','jefe_operaciones','analista_operaciones','jefe_comercial','analista_comercial'].includes(rol)
  const puedeBDC = permisos.includes('registrar_stock') ||
    ['admin_sistema','admin_planta','jefe_operaciones','analista_operaciones'].includes(rol)
  const puedeSolicitar = permisos.includes('solicitar_stock') ||
    ['admin_sistema','asesor_comercial','analista_comercial','jefe_comercial'].includes(rol)
  const puedeReasignar = permisos.includes('reasignar_stock') ||
    ['jefe_comercial','jefe_pricing','admin_sistema'].includes(rol)
  const puedeConsultar = permisos.includes('consultar_stock') || permisos.includes('mod_stock') ||
    ['admin_sistema','admin_planta','jefe_operaciones','analista_operaciones','asesor_comercial','analista_comercial','jefe_comercial','jefe_pricing','auditor'].includes(rol)
  const puedeDashboard = permisos.includes('dashboard_stock') ||
    ['admin_sistema','admin_planta','jefe_operaciones','analista_operaciones','asesor_comercial','analista_comercial','jefe_comercial','jefe_pricing','auditor'].includes(rol)

  const Header = ({ titulo, onVolver, textoVolver = '← Volver al Menú' }) => (
    <header style={{
      width: '100%', padding: '20px 40px', display: 'flex', alignItems: 'center', gap: '15px',
      background: `linear-gradient(118deg, ${AZUL_PROFUNDO} 0%, ${AZUL_CORPORATIVO} 45%, ${AZUL_MEDIO} 78%, ${CYAN} 100%)`,
      borderBottom: `3px solid ${CYAN}`, boxShadow: '0 6px 18px rgba(0,27,94,0.25)'
    }}>
      <button onClick={onVolver} style={btnHeaderStyle}>{textoVolver}</button>
      <div style={{
        width: '52px', height: '52px', display: 'grid', placeItems: 'center', fontSize: '26px', borderRadius: '14px',
        background: `linear-gradient(145deg, ${CYAN}, ${AZUL_MEDIO})`, border: '1px solid rgba(255,255,255,0.4)',
        boxShadow: '0 8px 20px rgba(0,27,94,0.45), inset 0 1px 0 rgba(255,255,255,0.45)'
      }}>📦</div>
      <h1 style={{ margin: 0, color: BLANCO, fontSize: '28px', fontWeight: '900' }}>{titulo}</h1>
    </header>
  )

  if (vista === 'menu') {
    return (
      <div style={{ minHeight: '100vh', backgroundColor: 'var(--gray-bg)' }}>
        <Header titulo="Control de Stock" onVolver={() => setPantalla('')} textoVolver="← SIGMO" />
        <main style={{ padding: '40px 20px', maxWidth: '1200px', margin: '0 auto' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '20px' }}>
            {puedeRegistrar && (
              <div onClick={() => setVista('registrar_cuota')} {...propsTarjeta('registrar_cuota')}>
                <div style={{ fontSize: '50px', marginBottom: '15px' }}>📝</div>
                <h3 style={{ color: AZUL_CORPORATIVO, marginBottom: '10px', fontSize: '18px' }}>Registrar Cuota</h3>
                <p style={{ color: 'var(--text-light)', fontSize: '13px' }}>Asigna cuotas por planta y asesor.</p>
              </div>
            )}
            {puedeBDC && (
              <div onClick={() => setVista('registrar_bdc')} {...propsTarjeta('registrar_bdc')}>
                <div style={{ fontSize: '50px', marginBottom: '15px' }}>📊</div>
                <h3 style={{ color: AZUL_CORPORATIVO, marginBottom: '10px', fontSize: '18px' }}>Registrar BDC</h3>
                <p style={{ color: 'var(--text-light)', fontSize: '13px' }}>Registra Barriles por Día Calendario.</p>
              </div>
            )}
            {puedeConsultar && (
              <div onClick={() => setVista('consultar')} {...propsTarjeta('consultar')}>
                <div style={{ fontSize: '50px', marginBottom: '15px' }}>🔎</div>
                <h3 style={{ color: AZUL_CORPORATIVO, marginBottom: '10px', fontSize: '18px' }}>Consultar y Editar</h3>
                <p style={{ color: 'var(--text-light)', fontSize: '13px' }}>Verifica, modifica y otorga adicionales/adelantos.</p>
              </div>
            )}
            {puedeSolicitar && (
              <div onClick={() => setVista('solicitar_ceder')} {...propsTarjeta('solicitar_ceder')}>
                <div style={{ fontSize: '50px', marginBottom: '15px' }}>🤝</div>
                <h3 style={{ color: AZUL_CORPORATIVO, marginBottom: '10px', fontSize: '18px' }}>
                  Solicitar / Ceder
                  {pendientesBandeja > 0 && (
                    <span style={{
                      marginLeft: '8px', background: '#DC2626', color: 'white', borderRadius: '999px',
                      fontSize: '11px', fontWeight: 900, padding: '2px 8px', verticalAlign: 'middle',
                    }}>
                      {pendientesBandeja}
                    </span>
                  )}
                </h3>
                <p style={{ color: 'var(--text-light)', fontSize: '13px' }}>
                  {pendientesBandeja > 0
                    ? `Tienes ${pendientesBandeja} requerimiento(s) por responder.`
                    : 'Gestiona solicitudes y cesiones de cuota.'}
                </p>
              </div>
            )}
            {puedeReasignar && (
              <div onClick={() => setVista('reasignar')} {...propsTarjeta('reasignar')}>
                <div style={{ fontSize: '50px', marginBottom: '15px' }}>⚖️</div>
                <h3 style={{ color: AZUL_CORPORATIVO, marginBottom: '10px', fontSize: '18px' }}>Reasignar Cuota</h3>
                <p style={{ color: 'var(--text-light)', fontSize: '13px' }}>Consola de rebalanceo del Jefe Comercial.</p>
              </div>
            )}
            <div onClick={() => setVista('historial')} {...propsTarjeta('historial')}>
              <div style={{ fontSize: '50px', marginBottom: '15px' }}>📚</div>
              <h3 style={{ color: AZUL_CORPORATIVO, marginBottom: '10px', fontSize: '18px' }}>Historial</h3>
              <p style={{ color: 'var(--text-light)', fontSize: '13px' }}>Consulta el historial de movimientos.</p>
            </div>
            {puedeDashboard && (
              <div onClick={() => setVista('dashboard_ventas')} {...propsTarjeta('dashboard_ventas')}>
                <div style={{ fontSize: '50px', marginBottom: '15px' }}>📊</div>
                <h3 style={{ color: AZUL_CORPORATIVO, marginBottom: '10px', fontSize: '18px' }}>Dashboard de Ventas</h3>
                <p style={{ color: 'var(--text-light)', fontSize: '13px' }}>KPIs operativos, tendencia y detalle por asesor.</p>
              </div>
            )}
            {puedeDashboard && (
              <div onClick={() => setVista('dashboard_cuotas')} {...propsTarjeta('dashboard_cuotas')}>
                <div style={{ fontSize: '50px', marginBottom: '15px' }}>📈</div>
                <h3 style={{ color: AZUL_CORPORATIVO, marginBottom: '10px', fontSize: '18px' }}>Cuotas vs. Ventas</h3>
                <p style={{ color: 'var(--text-light)', fontSize: '13px' }}>Control de stock, proyección PVO y semáforo de riesgo.</p>
              </div>
            )}
            {puedeDashboard && (
              <div onClick={() => setVista('control_stock')} {...propsTarjeta('control_stock')}>
                <div style={{ fontSize: '50px', marginBottom: '15px' }}>📦</div>
                <h3 style={{ color: AZUL_CORPORATIVO, marginBottom: '10px', fontSize: '18px' }}>Control General de Stock</h3>
                <p style={{ color: 'var(--text-light)', fontSize: '13px' }}>Cuotas, proyección PVO y semáforo de agotamiento.</p>
              </div>
            )}
            {/* 🆕 NUEVA TARJETA: Control de Registro de Pedidos */}
            {puedeDashboard && (
              <div onClick={() => setVista('registro_pedidos')} {...propsTarjeta('registro_pedidos')}>
                <div style={{ fontSize: '50px', marginBottom: '15px' }}>📋</div>
                <h3 style={{ color: AZUL_CORPORATIVO, marginBottom: '10px', fontSize: '18px' }}>Control de Registro de Pedidos</h3>
                <p style={{ color: 'var(--text-light)', fontSize: '13px' }}>Seguimiento de pedidos, estados y validación de facturas.</p>
              </div>
            )}
          </div>
        </main>
      </div>
    )
  }

  const contenedor = (titulo, children) => (
    <div style={{ minHeight: '100vh', backgroundColor: 'var(--gray-bg)' }}>
      <Header titulo={titulo} onVolver={() => setVista('menu')} />
      <div style={{ padding: '30px 40px' }}>{children}</div>
    </div>
  )

  if (vista === 'registrar_cuota') return contenedor('Registrar Cuota', <RegistrarCuota onVolver={() => setVista('menu')} rol={rol} />)
  if (vista === 'registrar_bdc') return contenedor('Registrar BDC', <RegistrarBDC onVolver={() => setVista('menu')} rol={rol} />)
  if (vista === 'consultar') return contenedor('Consulta y Edición de Registros', <ConsultaRegistros onVolver={() => setVista('menu')} rol={rol} permisos={permisos} />)
  if (vista === 'solicitar_ceder') return contenedor('Solicitar / Ceder Cuota', <SolicitarCederCuota onVolver={() => setVista('menu')} rol={rol} sesion={sesion} />)
  if (vista === 'reasignar') return contenedor('Reasignar Cuota', <ReasignarCuota onVolver={() => setVista('menu')} rol={rol} />)
  if (vista === 'historial') return contenedor('Historial de Cuotas', <HistorialCuotas onVolver={() => setVista('menu')} />)
  if (vista === 'dashboard_ventas') return contenedor('Dashboard de Ventas', <DashboardVentas modo="ventas" onVolver={() => setVista('menu')} rol={rol} permisos={permisos} />)
  if (vista === 'dashboard_cuotas') return contenedor('Cuotas vs. Ventas', <DashboardCuotas onVolver={() => setVista('menu')} rol={rol} permisos={permisos} />)
  if (vista === 'control_stock') return contenedor('Control General de Stock', <DashboardControlStock onVolver={() => setVista('menu')} rol={rol} permisos={permisos} />)
  // 🆕 NUEVO: Control de Registro de Pedidos (usa DashboardVentas con modo="pedidos")
  if (vista === 'registro_pedidos') return contenedor('Control de Registro de Pedidos', <DashboardVentas modo="pedidos" onVolver={() => setVista('menu')} rol={rol} permisos={permisos} />)
  return null
}
// src/components/stock/GestionStock.jsx
import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../supabase'
import toast from 'react-hot-toast'

import RegistrarCuota from './RegistrarCuota'
import RegistrarBDC from './RegistrarBDC'
import SolicitarCederCuota from './SolicitarCederCuota'
import ReasignarCuota from './ReasignarCuota'
import HistorialCuotas from './HistorialCuotas'

// ══ PALETA CORPORATIVA PETROAMÉRICA ══
const AZUL_PROFUNDO = '#001B5E'
const AZUL_CORPORATIVO = '#0033A0'
const AZUL_MEDIO = '#0057D8'
const CYAN = '#00AEEF'
const BLANCO = '#FFFFFF'
const VERDE = '#16A34A'
const AMBAR = '#D97706'
const PURPURA = '#7C3AED'
const ROJO = '#DC2626'

const GRUPO_COLORES = [AZUL_CORPORATIVO, CYAN, VERDE, AMBAR, PURPURA, ROJO]

const ACCION_COLORES = {
  REGISTRO: VERDE,
  ACTUALIZACION: AZUL_MEDIO,
  SOLICITUD: PURPURA,
  CESION_APROBADA: VERDE,
  CESION_RECHAZADA: ROJO,
  REASIGNACION: AMBAR,
  COMPENSACION: CYAN,
  CANCELACION: ROJO,
}

const MODULOS = [
  {
    id: 'registrar_cuota',
    icono: '📝',
    titulo: 'Registrar Cuota',
    desc: 'Asigna galonaje por planta y distribuye cuotas entre asesores comerciales.',
    accent: AZUL_MEDIO,
    soft: 'rgba(0,87,216,0.14)',
    permiso: 'registrar_stock',
    roles: ['admin_sistema', 'admin_planta', 'jefe_operaciones', 'analista_operaciones', 'jefe_comercial', 'analista_comercial'],
  },
  {
    id: 'registrar_bdc',
    icono: '📊',
    titulo: 'Registrar BDC',
    desc: 'Barriles por Día Calendario con cálculo automático de BDO operativo.',
    accent: CYAN,
    soft: 'rgba(0,174,239,0.14)',
    permiso: 'registrar_stock',
    roles: ['admin_sistema', 'admin_planta', 'jefe_operaciones', 'analista_operaciones'],
  },
  {
    id: 'solicitar_ceder',
    icono: '🤝',
    titulo: 'Solicitar / Ceder',
    desc: 'Solicita más cuota o cede parte de la tuya a otro asesor, con aprobación.',
    accent: VERDE,
    soft: 'rgba(22,163,74,0.14)',
    permiso: 'solicitar_stock',
    roles: ['admin_sistema', 'asesor_comercial', 'analista_comercial', 'jefe_comercial'],
  },
  {
    id: 'reasignar',
    icono: '🔁',
    titulo: 'Reasignar Cuota',
    desc: 'Mueve galones entre asesores de forma directa, sin aprobación previa.',
    accent: PURPURA,
    soft: 'rgba(124,58,237,0.14)',
    permiso: 'reasignar_stock',
    roles: ['admin_sistema', 'jefe_operaciones', 'jefe_pricing', 'jefe_comercial'],
  },
  {
    id: 'historial',
    icono: '📚',
    titulo: 'Historial',
    desc: 'Trazabilidad completa de registros, cesiones, reasignaciones y compensaciones.',
    accent: AMBAR,
    soft: 'rgba(217,119,6,0.14)',
    permiso: '',
    roles: [], // acceso universal
  },
]

const fmt = new Intl.NumberFormat('es-PE')

function tiempoRelativo(fechaISO) {
  if (!fechaISO) return '—'
  const diff = Date.now() - new Date(fechaISO).getTime()
  const min = Math.floor(diff / 60000)
  if (min < 1) return 'ahora'
  if (min < 60) return `hace ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `hace ${h} h`
  const d = Math.floor(h / 24)
  return `hace ${d} d`
}

const ESTILOS = `
  .stock-shell { scrollbar-width: thin; scrollbar-color: ${AZUL_MEDIO} #E5E7EB; }
  .stock-shell::-webkit-scrollbar { width: 10px; }
  .stock-shell::-webkit-scrollbar-track { background: #E5E7EB; }
  .stock-shell::-webkit-scrollbar-thumb { background: linear-gradient(180deg, ${AZUL_CORPORATIVO}, ${CYAN}); border-radius: 8px; border: 2px solid #E5E7EB; }
  .stock-shell::-webkit-scrollbar-thumb:hover { background: linear-gradient(180deg, ${AZUL_MEDIO}, ${CYAN}); }
  .stock-inner-scroll { scrollbar-width: thin; scrollbar-color: ${CYAN} #F3F4F6; }
  .stock-inner-scroll::-webkit-scrollbar { width: 8px; }
  .stock-inner-scroll::-webkit-scrollbar-track { background: #F3F4F6; border-radius: 8px; }
  .stock-inner-scroll::-webkit-scrollbar-thumb { background: ${CYAN}; border-radius: 8px; }
  .stock-inner-scroll::-webkit-scrollbar-thumb:hover { background: ${AZUL_MEDIO}; }

  @keyframes stockFadeUp { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
  @keyframes stockSpin { to { transform: rotate(360deg); } }
  @keyframes stockShimmer { 0% { background-position: -400px 0; } 100% { background-position: 400px 0; } }
  @keyframes stockBarGrow { from { width: 0; } }

  .stock-anim { animation: stockFadeUp .5s cubic-bezier(.2,.8,.2,1) both; }
  .stock-card {
    background: ${BLANCO}; border: 2px solid transparent; border-radius: 14px;
    padding: 26px 22px; text-align: left; cursor: pointer; width: 100%;
    display: flex; flex-direction: column; gap: 10px; align-items: flex-start;
    box-shadow: 0 4px 10px rgba(0,27,94,0.06);
    transition: transform .22s cubic-bezier(.2,.8,.2,1), box-shadow .22s, border-color .22s;
    font-family: inherit;
  }
  .stock-card:hover, .stock-card:focus-visible {
    transform: translateY(-5px);
    border-color: var(--accent);
    box-shadow: 0 0 0 3px var(--soft), 0 14px 28px rgba(0,27,94,0.16);
    outline: none;
  }
  .stock-card:active { transform: translateY(-2px) scale(.99); }
  .stock-card[aria-disabled="true"] { opacity: .55; cursor: not-allowed; }
  .stock-card[aria-disabled="true"]:hover { transform: none; border-color: #E5E7EB; box-shadow: 0 4px 10px rgba(0,27,94,0.06); }
  .stock-skel {
    background: linear-gradient(90deg, #E5E7EB 25%, #F3F4F6 50%, #E5E7EB 75%);
    background-size: 800px 100%; animation: stockShimmer 1.4s infinite linear; border-radius: 8px;
  }
  .stock-bar { animation: stockBarGrow .8s cubic-bezier(.2,.8,.2,1) both; }
  .stock-refresh-spin { animation: stockSpin .8s linear infinite; display: inline-block; }
  @media (prefers-reduced-motion: reduce) {
    .stock-anim, .stock-bar, .stock-skel, .stock-refresh-spin { animation: none !important; }
    .stock-card { transition: none; }
  }
`

export default function GestionStock({ setPantalla, rol, permisos = [] }) {
  const [vista, setVista] = useState('menu')
  const [sesion, setSesion] = useState(null)
  const [scrolled, setScrolled] = useState(false)
  const [cargandoResumen, setCargandoResumen] = useState(true)
  const [resumen, setResumen] = useState({ planta: 0, asesor: 0, bdc: 0, pendientes: 0 })
  const [distribucion, setDistribucion] = useState([])
  const [actividad, setActividad] = useState([])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSesion(data?.session || null))
  }, [])

  const cargarResumen = useCallback(async () => {
    setCargandoResumen(true)
    try {
      const [qPlanta, qAsesor, qBdc, qPend, qCuotas, qGrupos, qHist] = await Promise.allSettled([
        supabase.from('cuotas').select('id', { count: 'exact', head: true }).eq('tipo_registro', 'planta').eq('estado', 'activa'),
        supabase.from('cuotas').select('id', { count: 'exact', head: true }).eq('tipo_registro', 'asesor').eq('estado', 'activa'),
        supabase.from('bdc').select('id', { count: 'exact', head: true }).eq('estado', 'activo'),
        supabase.from('cuotas_solicitudes').select('id', { count: 'exact', head: true }).eq('estado', 'pendiente'),
        supabase.from('cuotas').select('id_grupo_producto, cantidad').eq('estado', 'activa'),
        supabase.from('grupos_productos').select('id, nombre, codigo').eq('activo', true),
        supabase.from('cuotas_historial').select('id, accion, detalle, created_at, usuarios:usuario_id ( nombre_completo )').order('created_at', { ascending: false }).limit(6),
      ])

      setResumen({
        planta: qPlanta.status === 'fulfilled' ? (qPlanta.value.count || 0) : 0,
        asesor: qAsesor.status === 'fulfilled' ? (qAsesor.value.count || 0) : 0,
        bdc: qBdc.status === 'fulfilled' ? (qBdc.value.count || 0) : 0,
        pendientes: qPend.status === 'fulfilled' ? (qPend.value.count || 0) : 0,
      })

      if (qCuotas.status === 'fulfilled' && qGrupos.status === 'fulfilled') {
        const grupos = qGrupos.value.data || []
        const filas = qCuotas.value.data || []
        const mapa = new Map()
        filas.forEach((f) => {
          const key = f.id_grupo_producto || 'sin-grupo'
          const prev = mapa.get(key) || { galones: 0, registros: 0 }
          mapa.set(key, { galones: prev.galones + Number(f.cantidad || 0), registros: prev.registros + 1 })
        })
        const lista = grupos
          .map((g, i) => ({
            id: g.id,
            nombre: g.nombre,
            color: GRUPO_COLORES[i % GRUPO_COLORES.length],
            ...(mapa.get(g.id) || { galones: 0, registros: 0 }),
          }))
          .filter((x) => x.registros > 0)
          .sort((a, b) => b.galones - a.galones)
        setDistribucion(lista)
      } else {
        setDistribucion([])
      }

      setActividad(qHist.status === 'fulfilled' ? (qHist.value.data || []) : [])
    } catch (e) {
      console.warn('Resumen de stock no disponible:', e?.message)
    } finally {
      setCargandoResumen(false)
    }
  }, [])

  useEffect(() => { cargarResumen() }, [cargarResumen])

  const volverAlMenu = useCallback(() => {
    setVista('menu')
    cargarResumen()
  }, [cargarResumen])

  const puede = (m) => m.roles.length === 0 || (m.permiso && permisos.includes(m.permiso)) || m.roles.includes(rol)

  const abrirModulo = (m) => {
    if (puede(m)) {
      setVista(m.id)
    } else {
      toast.error(`Tu rol (${rol || 'sin rol'}) no tiene acceso a "${m.titulo}". Roles permitidos: ${m.roles.join(', ')}.`)
    }
  }

  const Header = ({ titulo, onVolver, textoVolver }) => (
    <header
      style={{
        position: 'sticky', top: 0, zIndex: 50, width: '100%',
        padding: '18px 40px', display: 'flex', alignItems: 'center', gap: '15px',
        background: `linear-gradient(118deg, ${AZUL_PROFUNDO} 0%, ${AZUL_CORPORATIVO} 45%, ${AZUL_MEDIO} 78%, ${CYAN} 100%)`,
        borderBottom: `3px solid ${CYAN}`,
        boxShadow: scrolled ? '0 10px 26px rgba(0,27,94,0.35)' : '0 6px 18px rgba(0,27,94,0.25)',
        transition: 'box-shadow .25s',
      }}
    >
      <button
        onClick={onVolver}
        style={{
          background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.6)',
          color: BLANCO, padding: '6px 12px', borderRadius: '6px', cursor: 'pointer',
          fontSize: '13px', fontWeight: 'bold',
        }}
      >
        {textoVolver}
      </button>
      <div style={{
        width: '50px', height: '50px', display: 'grid', placeItems: 'center', fontSize: '25px',
        borderRadius: '14px', background: `linear-gradient(145deg, ${CYAN}, ${AZUL_MEDIO})`,
        border: '1px solid rgba(255,255,255,0.4)',
        boxShadow: '0 8px 20px rgba(0,27,94,0.45), inset 0 1px 0 rgba(255,255,255,0.45)',
      }}>📦</div>
      <h1 style={{ margin: 0, color: BLANCO, fontSize: '26px', fontWeight: 900, letterSpacing: '-0.3px' }}>{titulo}</h1>
      <span style={{
        marginLeft: 'auto', background: 'rgba(255,255,255,0.16)', border: '1px solid rgba(255,255,255,0.45)',
        color: BLANCO, padding: '5px 12px', borderRadius: '999px', fontSize: '12px', fontWeight: 'bold',
        textTransform: 'uppercase', letterSpacing: '0.4px',
      }}>
        {rol || 'sin rol'}
      </span>
    </header>
  )

  // ══════════ SUB-VISTAS ══════════
  if (vista !== 'menu') {
    const titulos = {
      registrar_cuota: 'Registrar Cuota',
      registrar_bdc: 'Registrar BDC',
      solicitar_ceder: 'Solicitar / Ceder Cuota',
      reasignar: 'Reasignar Cuota',
      historial: 'Historial de Cuotas',
    }
    return (
      <div className="stock-shell" style={{ height: '100vh', overflowY: 'auto', background: '#F3F4F6' }} onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 8)}>
        <style>{ESTILOS}</style>
        <Header titulo={titulos[vista]} onVolver={volverAlMenu} textoVolver="← Volver al Menú" />
        <div style={{ padding: '30px 40px' }} className="stock-anim">
          {vista === 'registrar_cuota' && <RegistrarCuota onVolver={volverAlMenu} rol={rol} />}
          {vista === 'registrar_bdc' && <RegistrarBDC onVolver={volverAlMenu} rol={rol} />}
          {vista === 'solicitar_ceder' && <SolicitarCederCuota onVolver={volverAlMenu} rol={rol} sesion={sesion} />}
          {vista === 'reasignar' && <ReasignarCuota onVolver={volverAlMenu} rol={rol} />}
          {vista === 'historial' && <HistorialCuotas onVolver={volverAlMenu} />}
        </div>
      </div>
    )
  }

  // ══════════ MENÚ PRINCIPAL ══════════
  const maxGalones = Math.max(1, ...distribucion.map((d) => d.galones))
  const totalGalones = distribucion.reduce((s, d) => s + d.galones, 0)

  const kpis = [
    { label: 'Cuotas de planta', valor: resumen.planta, color: AZUL_CORPORATIVO, icono: '🏭', sub: 'vigentes y activas' },
    { label: 'Cuotas de asesor', valor: resumen.asesor, color: CYAN, icono: '👤', sub: 'distribuidas en campo' },
    { label: 'Registros BDC', valor: resumen.bdc, color: PURPURA, icono: '📊', sub: 'contratos de suministro' },
    { label: 'Solicitudes pendientes', valor: resumen.pendientes, color: AMBAR, icono: '⏳', sub: 'esperando aprobación' },
  ]

  return (
    <div className="stock-shell" style={{ height: '100vh', overflowY: 'auto', background: '#F3F4F6' }} onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 8)}>
      <style>{ESTILOS}</style>
      <Header titulo="Control de Stock" onVolver={() => setPantalla('')} textoVolver="← SIGMO" />

      <main style={{ padding: '28px 40px 48px', maxWidth: '1280px', margin: '0 auto' }}>

        {/* ── Franja de KPIs en vivo ── */}
        <section style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }} className="stock-anim">
          <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: AZUL_PROFUNDO, textTransform: 'uppercase', letterSpacing: '0.6px' }}>
            Pulso del galonaje
          </h2>
          <div style={{ flex: 1, height: '2px', background: `linear-gradient(90deg, ${CYAN}, transparent)` }} />
          <button
            onClick={() => { cargarResumen(); toast.success('Resumen actualizado') }}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px', background: BLANCO,
              border: `1px solid ${AZUL_MEDIO}`, color: AZUL_MEDIO, padding: '6px 14px',
              borderRadius: '999px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold',
            }}
          >
            <span className={cargandoResumen ? 'stock-refresh-spin' : ''}>🔄</span> Actualizar
          </button>
        </section>

        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '30px' }}>
          {kpis.map((k, i) => (
            <div
              key={k.label}
              className="stock-anim"
              style={{
                animationDelay: `${i * 70}ms`, background: BLANCO, borderRadius: '14px',
                padding: '18px 20px', borderLeft: `5px solid ${k.color}`,
                boxShadow: '0 4px 10px rgba(0,27,94,0.06)', display: 'flex', alignItems: 'center', gap: '14px',
              }}
            >
              <div style={{
                width: '46px', height: '46px', borderRadius: '12px', display: 'grid', placeItems: 'center',
                fontSize: '22px', background: `${k.color}1A`, border: `1px solid ${k.color}33`,
              }}>{k.icono}</div>
              <div style={{ minWidth: 0 }}>
                {cargandoResumen ? (
                  <div className="stock-skel" style={{ width: '70px', height: '26px', marginBottom: '6px' }} />
                ) : (
                  <div style={{ fontSize: '26px', fontWeight: 900, color: k.color, lineHeight: 1.1 }}>{fmt.format(k.valor)}</div>
                )}
                <div style={{ fontSize: '12px', fontWeight: 'bold', color: '#374151' }}>{k.label}</div>
                <div style={{ fontSize: '11px', color: '#6B7280' }}>{k.sub}</div>
              </div>
            </div>
          ))}
        </section>

        {/* ── Tarjetas de módulos ── */}
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '18px', marginBottom: '30px' }}>
          {MODULOS.map((m, i) => {
            const habilitado = puede(m)
            return (
              <button
                key={m.id}
                type="button"
                className="stock-card stock-anim"
                aria-disabled={!habilitado}
                onClick={() => abrirModulo(m)}
                style={{ '--accent': m.accent, '--accent-soft': m.soft, animationDelay: `${120 + i * 80}ms` }}
              >
                <div style={{ display: 'flex', width: '100%', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{
                    width: '52px', height: '52px', borderRadius: '14px', display: 'grid', placeItems: 'center',
                    fontSize: '26px', background: m.soft, border: `1px solid ${m.accent}40`,
                  }}>{m.icono}</div>
                  {habilitado ? (
                    <span style={{ fontSize: '10px', fontWeight: 800, color: VERDE, background: '#DCFCE7', padding: '3px 9px', borderRadius: '999px', letterSpacing: '0.4px' }}>
                      DISPONIBLE
                    </span>
                  ) : (
                    <span style={{ fontSize: '10px', fontWeight: 800, color: '#991B1B', background: '#FEE2E2', padding: '3px 9px', borderRadius: '999px', letterSpacing: '0.4px' }}>
                      🔒 RESTRINGIDO
                    </span>
                  )}
                </div>
                <h3 style={{ margin: 0, color: habilitado ? m.accent : '#6B7280', fontSize: '17px', fontWeight: 800 }}>{m.titulo}</h3>
                <p style={{ margin: 0, color: '#6B7280', fontSize: '12.5px', lineHeight: 1.5 }}>{m.desc}</p>
                <span style={{ marginTop: 'auto', fontSize: '12px', fontWeight: 'bold', color: habilitado ? m.accent : '#9CA3AF' }}>
                  {habilitado ? 'Entrar al módulo →' : 'Sin permiso para tu rol'}
                </span>
              </button>
            )
          })}
        </section>

        {/* ── Paneles inferiores: distribución + actividad ── */}
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '18px' }}>

          {/* Distribución por grupo */}
          <div className="stock-anim" style={{ animationDelay: '480ms', background: BLANCO, borderRadius: '14px', padding: '22px', boxShadow: '0 4px 10px rgba(0,27,94,0.06)' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: AZUL_PROFUNDO }}>Galonaje activo por grupo</h3>
              <span style={{ fontSize: '12px', fontWeight: 'bold', color: AZUL_MEDIO }}>{fmt.format(totalGalones)} GLS</span>
            </div>
            {cargandoResumen ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {[0, 1, 2].map((i) => <div key={i} className="stock-skel" style={{ height: '30px' }} />)}
              </div>
            ) : distribucion.length === 0 ? (
              <p style={{ color: '#6B7280', fontSize: '13px', margin: '18px 0' }}>Aún no hay cuotas activas registradas. Registra la primera cuota para ver la distribución.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '13px' }}>
                {distribucion.map((d, i) => (
                  <div key={d.id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '5px' }}>
                      <span style={{ fontWeight: 'bold', color: '#374151' }}>
                        <span style={{ display: 'inline-block', width: '9px', height: '9px', borderRadius: '3px', background: d.color, marginRight: '7px' }} />
                        {d.nombre}
                      </span>
                      <span style={{ color: '#6B7280' }}>{fmt.format(d.galones)} GLS · {d.registros} reg.</span>
                    </div>
                    <div style={{ height: '10px', background: '#F3F4F6', borderRadius: '999px', overflow: 'hidden' }}>
                      <div
                        className="stock-bar"
                        style={{
                          height: '100%', width: `${Math.max(3, (d.galones / maxGalones) * 100)}%`,
                          background: `linear-gradient(90deg, ${d.color}, ${d.color}B3)`,
                          borderRadius: '999px', animationDelay: `${i * 90}ms`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Actividad reciente */}
          <div className="stock-anim" style={{ animationDelay: '560ms', background: BLANCO, borderRadius: '14px', padding: '22px', boxShadow: '0 4px 10px rgba(0,27,94,0.06)', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: '14px' }}>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: AZUL_PROFUNDO }}>Actividad reciente</h3>
              <button
                onClick={() => setVista('historial')}
                style={{ background: 'none', border: 'none', color: AZUL_MEDIO, fontSize: '12px', fontWeight: 'bold', cursor: 'pointer', padding: 0 }}
              >
                Ver historial →
              </button>
            </div>
            <div className="stock-inner-scroll" style={{ overflowY: 'auto', maxHeight: '260px', display: 'flex', flexDirection: 'column', gap: '10px', paddingRight: '6px' }}>
              {cargandoResumen ? (
                [0, 1, 2].map((i) => <div key={i} className="stock-skel" style={{ height: '44px' }} />)
              ) : actividad.length === 0 ? (
                <p style={{ color: '#6B7280', fontSize: '13px', margin: '18px 0' }}>Sin movimientos registrados todavía.</p>
              ) : (
                actividad.map((a) => {
                  const color = ACCION_COLORES[a.accion] || '#6B7280'
                  return (
                    <div key={a.id} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '10px', padding: '10px 12px' }}>
                      <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: color, marginTop: '5px', flexShrink: 0, boxShadow: `0 0 0 3px ${color}22` }} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '11px', fontWeight: 800, color, letterSpacing: '0.4px' }}>{(a.accion || '').replace(/_/g, ' ')}</div>
                        <div title={a.detalle} style={{ fontSize: '12px', color: '#374151', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.detalle}</div>
                        <div style={{ fontSize: '11px', color: '#9CA3AF' }}>
                          {a.usuarios?.nombre_completo || 'Sistema'} · {tiempoRelativo(a.created_at)}
                        </div>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </section>

        {/* ── Leyenda de permisos del rol actual ── */}
        <footer className="stock-anim" style={{ animationDelay: '640ms', marginTop: '26px', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#6B7280' }}>Tu rol puede:</span>
          {MODULOS.filter((m) => puede(m)).map((m) => (
            <span key={m.id} style={{ fontSize: '11px', fontWeight: 'bold', color: m.accent, background: m.soft, border: `1px solid ${m.accent}40`, padding: '4px 10px', borderRadius: '999px' }}>
              {m.icono} {m.titulo}
            </span>
          ))}
        </footer>
      </main>
    </div>
  )
}
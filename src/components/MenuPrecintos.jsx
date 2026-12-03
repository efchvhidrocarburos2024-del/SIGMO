// src/components/MenuPrecintos.jsx
import { Boton, Card, PageHeader } from './ui'
import { PERMISOS_PRECINTOS, tienePermiso } from '../utils/permisos'

// ══ PALETA CORPORATIVA PETROAMÉRICA — BANNER ═
const AZUL_PROFUNDO = '#001B5E'
const AZUL_CORPORATIVO = '#0033A0'
const AZUL_MEDIO = '#0057D8'
const CYAN = '#00AEEF'
const BLANCO = '#FFFFFF'

export default function MenuPrecintos({ setPantalla, rol, permisos }) {
  // ✅ Enfoque 1: Todo verbos de acción en imperativo
  const opciones = [
    { id: 'lotes',        titulo: 'Registrar Lotes',      icono: '📝', desc: 'Ingreso de nuevos lotes de precintos.',        roles: PERMISOS_PRECINTOS.LOTES,        permiso: 'lotes' },
    { id: 'admin',        titulo: 'Registrar Viajes',     icono: '🚚', desc: 'Asignación de precintos a viajes SCOP.',       roles: PERMISOS_PRECINTOS.VIAJES,       permiso: 'viajes' },
    { id: 'excepciones',  titulo: 'Gestionar Excepciones', icono: '⚠️', desc: 'Atención de casos especiales de viaje.',       roles: PERMISOS_PRECINTOS.EXCEPCIONES,  permiso: 'viajes' },
    { id: 'precintos',    titulo: 'Consultar Precintos',  icono: '🔎', desc: 'Revisa inventario y estado por correlativo.',  roles: PERMISOS_PRECINTOS.PRECINTOS,    permiso: 'precintos' },
    { id: 'dashboard',    titulo: 'Ver Dashboard',        icono: '📊', desc: 'Panel de control y métricas del módulo.',      roles: PERMISOS_PRECINTOS.DASHBOARD,    permiso: 'dashboard' },
    { id: 'reportes',     titulo: 'Exportar Reportes',    icono: '📑', desc: 'Descarga reportes a Excel y PDF.',              roles: PERMISOS_PRECINTOS.REPORTES,     permiso: 'dashboard' },
    { id: 'conciliacion', titulo: 'Conciliar Viajes',     icono: '⚖️', desc: 'Cruce de información SCOP vs físico.',          roles: PERMISOS_PRECINTOS.CONCILIACION, permiso: 'conciliacion' },
    { id: 'proyeccion',   titulo: 'Proyectar Demanda',    icono: '🔮', desc: 'Estima el uso futuro de precintos.',            roles: PERMISOS_PRECINTOS.PROYECCION,   permiso: 'proyeccion' },
    { id: 'bitacora',     titulo: 'Revisar Bitácora',     icono: '📜', desc: 'Historial de acciones del sistema.',            roles: PERMISOS_PRECINTOS.BITACORA,     permiso: 'bitacora' },
    { id: 'plantas',      titulo: 'Configurar Plantas',   icono: '🏭', desc: 'Administración de plantas y terminales.',       roles: PERMISOS_PRECINTOS.PLANTAS,      permiso: 'plantas' },
    { id: 'respaldos',    titulo: 'Gestionar Respaldos',  icono: '💾', desc: 'Copias de seguridad del sistema.',              roles: PERMISOS_PRECINTOS.RESPALDOS,    permiso: 'respaldos' },
    { id: 'visualizar_viajes', titulo: 'Visualizar Viajes',icono: '👁️', desc: 'Consulta detallada de viajes registrados.',    roles: PERMISOS_PRECINTOS.VISUALIZAR_VIAJES, permiso: 'visualizar_viajes' },
  ]

  return (
    <>
      {/* Banner */}
      <header
        style={{
          width: '100%',
          padding: '20px 40px',
          display: 'flex',
          alignItems: 'center',
          gap: '15px',
          background: `linear-gradient(118deg, ${AZUL_PROFUNDO} 0%, ${AZUL_CORPORATIVO} 45%, ${AZUL_MEDIO} 78%, ${CYAN} 100%)`,
          borderBottom: `3px solid ${CYAN}`,
          boxShadow: '0 6px 18px rgba(0,27,94,0.25)',
        }}
      >
        <Boton
          variante="outline"
          onClick={() => setPantalla('')}
          style={{
            background: 'rgba(255,255,255,0.14)',
            border: '1px solid rgba(255,255,255,0.6)',
            color: BLANCO,
            padding: '6px 12px',
            borderRadius: '6px',
            cursor: 'pointer',
            fontSize: '13px',
            fontWeight: 'bold',
          }}
        >
          ← SIGMO
        </Boton>

        <div style={{
          width: '52px',
          height: '52px',
          display: 'grid',
          placeItems: 'center',
          fontSize: '26px',
          borderRadius: '14px',
          background: `linear-gradient(145deg, ${CYAN}, ${AZUL_MEDIO})`,
          border: '1px solid rgba(255,255,255,0.4)',
          boxShadow: '0 8px 20px rgba(0,27,94,0.45), inset 0 1px 0 rgba(255,255,255,0.45)',
        }}>
          📦
        </div>

        <h1 style={{ margin: 0, color: BLANCO, fontSize: '28px', fontWeight: '900' }}>
          Gestión de Precintos
        </h1>
      </header>

      {/* Contenedor principal */}
      <div className="page-container" style={{ padding: '0 20px' }}>
        <PageHeader
          titulo="¿Qué deseas hacer hoy?"
          subtitulo="Selecciona una opción para comenzar"
        />

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '20px',
            marginTop: '30px',
          }}
        >
          {opciones.map(
            (opc) =>
              tienePermiso(rol, permisos, opc.roles, opc.permiso) && (
                <Card
                  key={opc.id}
                  onClick={() => setPantalla(opc.id)}
                  style={{
                    textAlign: 'center',
                    padding: '25px 20px',
                    cursor: 'pointer',
                    border: '2px solid transparent',
                    transition: 'all 0.2s',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = AZUL_CORPORATIVO
                    e.currentTarget.style.boxShadow = '0 0 0 3px rgba(0,51,160,0.15), 0 10px 24px rgba(0,51,160,0.18)'
                    e.currentTarget.style.transform = 'translateY(-2px)'
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = 'transparent'
                    e.currentTarget.style.boxShadow = ''
                    e.currentTarget.style.transform = 'translateY(0)'
                  }}
                >
                  <div style={{ fontSize: '40px', marginBottom: '15px', lineHeight: 1 }}>{opc.icono}</div>
                  <h3 style={{ color: AZUL_CORPORATIVO, marginBottom: '10px', fontSize: '18px' }}>{opc.titulo}</h3>
                  <p style={{ color: 'var(--text-light)', fontSize: '13px', margin: 0, lineHeight: '1.4' }}>{opc.desc}</p>
                </Card>
              )
          )}
        </div>
      </div>
    </>
  )
}
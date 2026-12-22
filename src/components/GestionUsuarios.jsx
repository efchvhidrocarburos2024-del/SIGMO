// src/components/GestionUsuarios.jsx
import { useState, useEffect, useMemo, useCallback } from 'react'
import { supabase } from '../supabase'
import toast from 'react-hot-toast'
import { Card, Input, Select, Boton } from './ui'
import {
  CATALOGO_PERMISOS,
  PERMISOS_POR_ROL,
  esRolSoloLectura,
  esSuperAdmin,
} from '../utils/permisos'

const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
const SUPABASE_FUNCTIONS_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`

// ══════════════════════════════════════════════════════════════════
// PALETA CORPORATIVA
// ══════════════════════════════════════════════════════════════════
const AZUL_PROFUNDO = '#001B5E'
const AZUL_CORPORATIVO = '#0033A0'
const AZUL_MEDIO = '#0057D8'
const CYAN = '#00AEEF'
const BLANCO = '#FFFFFF'
const VERDE = '#166534'
const ROJO = '#DC2626'
const AMARILLO = '#D97706'
const MORADO = '#7C3AED'
const GRIS = '#6b7280'
const GRIS_BORDE = '#E5E7EB'
const GRIS_FONDO = '#F9FAFB'

// ══════════════════════════════════════════════════════════════════
// CONFIGURACIÓN DE NEGOCIO
// ══════════════════════════════════════════════════════════════════
// Solo ADMIN_PLANTA exige terminal/planta asignada
const ROLES_REQUIEREN_TERMINAL = ['admin_planta']

// ══════════════════════════════════════════════════════════════════
// HELPERS PUROS
// ══════════════════════════════════════════════════════════════════
const normalizarPermisos = (extra) => {
  if (Array.isArray(extra)) return extra
  if (typeof extra === 'string') { try { return JSON.parse(extra) } catch { return [] } }
  return []
}

const fmtFechaHora = (iso) => {
  if (!iso) return null
  try { return new Date(iso).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' }) }
  catch { return String(iso) }
}

const diasDesde = (iso) => {
  if (!iso) return null
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)
}

const badgeRol = (codigo) => {
  const map = {
    admin_sistema:        { bg: '#EDE9FE', color: MORADO,            texto: 'Admin Sistema' },
    admin_planta:         { bg: '#DBEAFE', color: AZUL_CORPORATIVO,  texto: 'Admin Planta' },
    jefe_comercial:       { bg: '#E0E7FF', color: AZUL_MEDIO,        texto: 'Jefe Comercial' },
    jefe_operaciones:     { bg: '#CFFAFE', color: '#0E7490',         texto: 'Jefe Operaciones' },
    jefe_pricing:         { bg: '#F3E8FF', color: '#6D28D9',         texto: 'Jefe Pricing' },
    analista_comercial:   { bg: '#DBEAFE', color: AZUL_CORPORATIVO,  texto: 'Analista Comercial' },
    analista_operaciones: { bg: '#CFFAFE', color: '#0E7490',         texto: 'Analista de Operaciones' },
    asesor_comercial:     { bg: '#D1FAE5', color: VERDE,             texto: 'Asesor Comercial' },
    auditor:              { bg: '#F3F4F6', color: GRIS,              texto: 'Auditor' },
  }
  return map[(codigo || '').toLowerCase()] || { bg: '#F3F4F6', color: GRIS, texto: (codigo || 'SIN ROL').toUpperCase() }
}

// ══════════════════════════════════════════════════════════════════
// ESTILOS
// ══════════════════════════════════════════════════════════════════
const btnHeaderStyle = {
  background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.6)',
  color: BLANCO, padding: '6px 12px', borderRadius: '6px', cursor: 'pointer',
  fontSize: '13px', fontWeight: 'bold'
}
const inputFiltro = {
  width: '100%', padding: '10px 12px', borderRadius: '8px',
  border: `1px solid ${GRIS_BORDE}`, fontSize: '13px', background: 'white'
}
const overlayS = {
  position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
  backgroundColor: 'rgba(0,0,0,0.55)', display: 'flex',
  justifyContent: 'center', alignItems: 'center', zIndex: 1000, padding: '20px'
}
const modalS = {
  backgroundColor: 'white', borderRadius: '12px', width: '90%', maxWidth: '620px',
  maxHeight: '92vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.3)'
}
const labelS = { fontSize: '11px', fontWeight: 700, color: GRIS, display: 'block', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.5px' }

const MODULOS = [...new Set(CATALOGO_PERMISOS.map((g) => g.modulo))]

// ══════════════════════════════════════════════════════════════════
// COMPONENTE PRINCIPAL
// ══════════════════════════════════════════════════════════════════
export default function GestionUsuarios({ setPantalla }) {
  // ── Datos base ──
  const [usuarios, setUsuarios] = useState([])
  const [roles, setRoles] = useState([])
  const [plantas, setPlantas] = useState([])
  const [cargando, setCargando] = useState(true)

  // ── Filtros del directorio ──
  const [busqueda, setBusqueda] = useState('')
  const [filtroRol, setFiltroRol] = useState('todos')
  const [filtroEstado, setFiltroEstado] = useState('todos')
  const [filtroPlanta, setFiltroPlanta] = useState('')

  // ── Modal editar ──
  const [modalEditarAbierto, setModalEditarAbierto] = useState(false)
  const [usuarioEditando, setUsuarioEditando] = useState(null)
  const [formRol, setFormRol] = useState('')
  const [formPlanta, setFormPlanta] = useState('')
  const [formActivo, setFormActivo] = useState(true)
  const [formPermisos, setFormPermisos] = useState([])
  const [permisosAbierto, setPermisosAbierto] = useState(false)
  const [busquedaPermiso, setBusquedaPermiso] = useState('')
  const [moduloFiltro, setModuloFiltro] = useState('todos')
  const [verHeredados, setVerHeredados] = useState(false)
  const [confirmarBaja, setConfirmarBaja] = useState(false)
  const [guardando, setGuardando] = useState(false)

  // ── Modal crear ──
  const [modalCrearAbierto, setModalCrearAbierto] = useState(false)
  const [nuevoNombre, setNuevoNombre] = useState('')
  const [nuevoEmail, setNuevoEmail] = useState('')
  const [nuevaPassword, setNuevaPassword] = useState('')
  const [nuevoRol, setNuevoRol] = useState('')
  const [nuevaPlanta, setNuevaPlanta] = useState('')
  const [creando, setCreando] = useState(false)

  // ── Carga de datos ──
  const cargarDatos = useCallback(async () => {
    setCargando(true)
    const { data: usrs, error: errUsrs } = await supabase
      .from('usuarios')
      .select('*, roles(id_rol, codigo, nombre, permisos), plantas(id_planta, nombre, codigo)')
      .order('nombre_completo')

    const { data: rls } = await supabase.from('roles').select('*').order('nombre')
    const { data: plnts } = await supabase.from('plantas').select('*').eq('activo', true).order('nombre')

    if (errUsrs) { toast.error('Error al cargar usuarios'); console.error(errUsrs) }
    else setUsuarios(usrs || [])
    if (rls) setRoles(rls)
    if (plnts) setPlantas(plnts)
    setCargando(false)
  }, [])

  useEffect(() => { cargarDatos() }, [cargarDatos])

  // ── Derivados del directorio ──
  const rolesDisponibles = useMemo(() => {
    const set = new Set(usuarios.map((u) => u.roles?.codigo || 'SIN_ROL'))
    return Array.from(set)
  }, [usuarios])

  const usuariosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return usuarios.filter((u) => {
      const coincideTexto = !q ||
        (u.nombre_completo || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q)
      const coincideRol = filtroRol === 'todos' || (u.roles?.codigo || 'SIN_ROL') === filtroRol
      const coincideEstado = filtroEstado === 'todos' ||
        (filtroEstado === 'activo' ? u.activo !== false : u.activo === false)
      const coincidePlanta = !filtroPlanta || String(u.id_planta) === String(filtroPlanta)
      return coincideTexto && coincideRol && coincideEstado && coincidePlanta
    })
  }, [usuarios, busqueda, filtroRol, filtroEstado, filtroPlanta])

  const stats = useMemo(() => ({
    total: usuarios.length,
    activos: usuarios.filter((u) => u.activo !== false).length,
    inactivos: usuarios.filter((u) => u.activo === false).length,
    sinRol: usuarios.filter((u) => !u.roles?.codigo).length,
    dormidos: usuarios.filter((u) => {
      const d = diasDesde(u.ultimo_acceso || u.last_sign_in_at)
      return d !== null && d > 90
    }).length,
  }), [usuarios])

  // ── Derivados del modal ──
  const rolEdicionCodigo = useMemo(
    () => roles.find((r) => String(r.id_rol) === String(formRol))?.codigo,
    [roles, formRol]
  )
  const rolCreacionCodigo = useMemo(
    () => roles.find((r) => String(r.id_rol) === String(nuevoRol))?.codigo,
    [roles, nuevoRol]
  )

  const requiereTerminalEdicion = ROLES_REQUIEREN_TERMINAL.includes((rolEdicionCodigo || '').toLowerCase())
  const requiereTerminalCreacion = ROLES_REQUIEREN_TERMINAL.includes((rolCreacionCodigo || '').toLowerCase())

  // ✅ Permisos heredados: usa PERMISOS_POR_ROL de permisos.js
  const permisosHeredados = useMemo(() => {
    const rolObj = roles.find((r) => String(r.id_rol) === String(formRol))
    if (!rolObj) return []
    // Si la tabla roles tiene columna `permisos` (array) y está poblada, úsala
    if (Array.isArray(rolObj.permisos) && rolObj.permisos.length) {
      if (rolObj.permisos.includes('*')) return CATALOGO_PERMISOS.flatMap((g) => g.permisos)
      const set = new Set(rolObj.permisos)
      return CATALOGO_PERMISOS.flatMap((g) => g.permisos).filter((p) => set.has(p.key))
    }
    // Fallback: PERMISOS_POR_ROL del archivo permisos.js
    const claves = PERMISOS_POR_ROL[(rolObj.codigo || '').toLowerCase()] || []
    if (claves.includes('*')) return CATALOGO_PERMISOS.flatMap((g) => g.permisos)
    const set = new Set(claves)
    return CATALOGO_PERMISOS.flatMap((g) => g.permisos).filter((p) => set.has(p.key))
  }, [roles, formRol])

  const clavesHeredadas = useMemo(() => new Set(permisosHeredados.map((p) => p.key)), [permisosHeredados])

  const permisosFiltrados = useMemo(() => {
    const q = busquedaPermiso.trim().toLowerCase()
    return CATALOGO_PERMISOS
      .filter((g) => moduloFiltro === 'todos' || g.modulo === moduloFiltro)
      .map((g) => ({
        ...g,
        permisos: g.permisos.filter((p) =>
          !q || p.label.toLowerCase().includes(q) || (p.desc || '').toLowerCase().includes(q) || g.modulo.toLowerCase().includes(q)
        )
      }))
      .filter((g) => g.permisos.length > 0)
  }, [busquedaPermiso, moduloFiltro])

  const nPermisosExtra = useMemo(
    () => formPermisos.filter((k) => !clavesHeredadas.has(k)).length,
    [formPermisos, clavesHeredadas]
  )

  // ✅ Rol en edición es de solo lectura (AUDITOR)
  const esSoloLectura = esRolSoloLectura(rolEdicionCodigo)

  // ── Handlers modal editar ──
  const abrirModalEditar = (usuario) => {
    setUsuarioEditando(usuario)
    setFormRol(String(usuario.roles?.id_rol || ''))
    setFormPlanta(String(usuario.id_planta || usuario.plantas?.id_planta || ''))
    setFormActivo(usuario.activo !== false)
    setFormPermisos(normalizarPermisos(usuario.permisos))
    setPermisosAbierto(false)
    setVerHeredados(false)
    setBusquedaPermiso('')
    setModuloFiltro('todos')
    setConfirmarBaja(false)
    setModalEditarAbierto(true)
  }

  const cerrarModalEditar = () => {
    setModalEditarAbierto(false)
    setUsuarioEditando(null)
    setFormPermisos([])
    setPermisosAbierto(false)
    setConfirmarBaja(false)
  }

  const togglePermiso = (key) => {
    if (clavesHeredadas.has(key)) return
    if (esSoloLectura && CATALOGO_PERMISOS.flatMap((g) => g.permisos).find((p) => p.key === key)?.sensible) {
      return toast.error('Los permisos sensibles no se pueden otorgar a roles de solo lectura (Auditor)')
    }
    setFormPermisos((prev) => prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key])
  }

  const toggleTodosDelModulo = (grupo) => {
    const claves = grupo.permisos
      .map((p) => p.key)
      .filter((k) => !clavesHeredadas.has(k))
      .filter((k) => !(esSoloLectura && CATALOGO_PERMISOS.flatMap((g) => g.permisos).find((p) => p.key === k)?.sensible))
    if (!claves.length) return
    const todosOn = claves.every((c) => formPermisos.includes(c))
    setFormPermisos((prev) => todosOn
      ? prev.filter((k) => !claves.includes(k))
      : [...new Set([...prev, ...claves])])
  }

  const guardarCambiosEdicion = async (e) => {
    if (e) e.preventDefault()
    if (!formRol) return toast.error('Debes seleccionar un rol')
    if (requiereTerminalEdicion && !formPlanta) return toast.error('El rol Admin Planta requiere terminal asignada')
    if (formActivo === false && !confirmarBaja) { setConfirmarBaja(true); return }

    setGuardando(true)
    try {
      const idRolParsed = isNaN(Number(formRol)) ? formRol : Number(formRol)
      const idPlantaParsed = requiereTerminalEdicion && formPlanta
        ? (isNaN(Number(formPlanta)) ? formPlanta : Number(formPlanta))
        : (formPlanta ? (isNaN(Number(formPlanta)) ? formPlanta : Number(formPlanta)) : null)

      const { data, error } = await supabase
        .from('usuarios')
        .update({
          id_rol: idRolParsed,
          id_planta: idPlantaParsed,
          activo: formActivo,
          permisos: formPermisos.filter((k) => !clavesHeredadas.has(k)),
        })
        .eq('id_usuario', usuarioEditando.id_usuario)
        .select()

      if (error) throw error
      if (!data || data.length === 0) throw new Error('No se pudo actualizar. Revisa las políticas RLS en Supabase.')

      try {
        const { data: { user } } = await supabase.auth.getUser()
        await supabase.from('usuarios_auditoria').insert({
          id_usuario: usuarioEditando.id_usuario,
          accion: 'ACTUALIZACION',
          detalle: `Rol: ${usuarioEditando.roles?.codigo || 'SIN ROL'} → ${rolEdicionCodigo || 'SIN ROL'} · Activo: ${formActivo ? 'sí' : 'no'} · Permisos extra: ${formPermisos.filter((k) => !clavesHeredadas.has(k)).length}`,
          usuario_id: user?.id,
        })
      } catch (errAud) {
        console.warn('Auditoría de usuarios no disponible:', errAud?.message)
      }

      toast.success('Usuario y permisos actualizados correctamente')
      cerrarModalEditar()
      await cargarDatos()
    } catch (error) {
      toast.error('Error: ' + error.message)
    } finally {
      setGuardando(false)
    }
  }

  // ── Handlers modal crear ──
  const cerrarModalCrear = () => {
    setModalCrearAbierto(false)
    setNuevoNombre(''); setNuevoEmail(''); setNuevaPassword(''); setNuevoRol(''); setNuevaPlanta('')
  }

  const crearUsuario = async (e) => {
    e.preventDefault()
    if (!nuevoNombre || !nuevoEmail || !nuevaPassword || !nuevoRol) return toast.error('Completa los campos requeridos')
    if (nuevaPassword.length < 6) return toast.error('La contraseña debe tener al menos 6 caracteres')
    if (requiereTerminalCreacion && !nuevaPlanta) return toast.error('El rol Admin Planta requiere terminal asignada')
    if (!SUPABASE_PUBLISHABLE_KEY) return toast.error('Error de configuración. Revisa VITE_SUPABASE_ANON_KEY.')

    setCreando(true)
    try {
      const { data: { session }, error: errorSesion } = await supabase.auth.getSession()
      if (errorSesion || !session || !session.access_token) throw new Error('Tu sesión expiró. Cierra sesión e ingresa de nuevo.')

      const response = await fetch(`${SUPABASE_FUNCTIONS_URL}/crear-usuario`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
          'apikey': SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({
          nombre_completo: nuevoNombre,
          email: nuevoEmail,
          password: nuevaPassword,
          id_rol: isNaN(Number(nuevoRol)) ? nuevoRol : Number(nuevoRol),
          id_planta: nuevaPlanta ? (isNaN(Number(nuevaPlanta)) ? nuevaPlanta : Number(nuevaPlanta)) : null,
          activo: true,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || `Error HTTP ${response.status}`)
      if (result.error) throw new Error(result.error)

      toast.success('Usuario creado exitosamente')
      cerrarModalCrear()
      await cargarDatos()
    } catch (error) {
      console.error(error)
      toast.error('Error: ' + error.message)
    } finally {
      setCreando(false)
    }
  }

  // ── Render de una fila de permiso ──
  const renderPermiso = (p) => {
    const heredado = clavesHeredadas.has(p.key)
    const activo = formPermisos.includes(p.key)
    const bloqueado = heredado || (esSoloLectura && p.sensible)
    return (
      <div key={p.key} style={{
        display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '8px 10px',
        borderRadius: '8px', marginBottom: '6px',
        background: heredado ? '#F0FDF4' : activo ? '#EFF6FF' : 'white',
        border: `1px solid ${heredado ? '#BBF7D0' : activo ? '#BFDBFE' : GRIS_BORDE}`,
        opacity: bloqueado && !heredado ? 0.55 : 1,
      }}>
        <input
          type="checkbox"
          checked={heredado || activo}
          disabled={bloqueado}
          onChange={() => togglePermiso(p.key)}
          style={{ marginTop: '2px', width: '15px', height: '15px', cursor: bloqueado ? 'not-allowed' : 'pointer' }}
        />
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: '13px', fontWeight: 700, color: heredado ? VERDE : '#111827', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            {p.label}
            {p.sensible && !heredado && <span style={{ color: '#b91c1c', fontSize: '11px', fontWeight: 800 }}>(sensible)</span>}
            {heredado && <span style={{ background: '#DCFCE7', color: VERDE, padding: '1px 7px', borderRadius: '10px', fontSize: '9px', fontWeight: 800 }}>HEREDADO DEL ROL</span>}
            {esSoloLectura && p.sensible && !heredado && <span style={{ background: '#FEE2E2', color: ROJO, padding: '1px 7px', borderRadius: '10px', fontSize: '9px', fontWeight: 800 }}>BLOQUEADO</span>}
          </div>
          <div style={{ color: GRIS, fontSize: '11px' }}>{p.desc}</div>
        </div>
      </div>
    )
  }

  return (
    <div style={{ minHeight: '100vh', backgroundColor: GRIS_FONDO, display: 'flex', flexDirection: 'column' }}>
      {/* ═══ HEADER GRADIENTE ═══ */}
      <header style={{
        padding: '20px 40px', display: 'flex', alignItems: 'center', gap: '15px',
        background: `linear-gradient(118deg, ${AZUL_PROFUNDO} 0%, ${AZUL_CORPORATIVO} 45%, ${AZUL_MEDIO} 78%, ${CYAN} 100%)`,
        borderBottom: `3px solid ${CYAN}`, boxShadow: '0 6px 18px rgba(0,27,94,0.25)',
      }}>
        <button onClick={() => setPantalla('catalogos')} style={btnHeaderStyle}>← Volver a Catálogos</button>
        <div style={{
          width: '52px', height: '52px', display: 'grid', placeItems: 'center', fontSize: '26px',
          borderRadius: '14px', background: `linear-gradient(145deg, ${CYAN}, ${AZUL_MEDIO})`,
          border: '1px solid rgba(255,255,255,0.4)', boxShadow: '0 8px 20px rgba(0,27,94,0.45)',
        }}>👥</div>
        <div>
          <h1 style={{ margin: 0, color: BLANCO, fontSize: '28px', fontWeight: '900' }}>Gestión de Usuarios</h1>
          <p style={{ margin: '4px 0 0', color: 'rgba(255,255,255,0.85)', fontSize: '13px' }}>
            Administra los roles, permisos y accesos al sistema SIGMO.
          </p>
        </div>
      </header>

      <main style={{ flex: 1, padding: '24px 40px', maxWidth: '1200px', margin: '0 auto', width: '100%' }}>
        {/* ═══ STATS ═══ */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px', marginBottom: '20px' }}>
          {[
            { label: 'Total', valor: stats.total, color: AZUL_CORPORATIVO, icono: '👥' },
            { label: 'Activos', valor: stats.activos, color: VERDE, icono: '🟢' },
            { label: 'Inactivos', valor: stats.inactivos, color: ROJO, icono: '🔴' },
            { label: 'Sin rol', valor: stats.sinRol, color: stats.sinRol > 0 ? AMARILLO : GRIS, icono: '⚠️' },
            { label: 'Dormidos (>90d)', valor: stats.dormidos, color: stats.dormidos > 0 ? AMARILLO : GRIS, icono: '💤' },
          ].map((s) => (
            <div key={s.label} style={{
              background: 'white', borderRadius: '10px', padding: '14px 16px',
              border: `1px solid ${GRIS_BORDE}`, boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
            }}>
              <div style={{ fontSize: '11px', color: GRIS, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{s.icono} {s.label}</div>
              <div style={{ fontSize: '24px', fontWeight: 900, color: s.color, marginTop: '4px' }}>{s.valor}</div>
            </div>
          ))}
        </div>

        {/* ═══ FILTROS ═══ */}
        <div style={{ background: 'white', borderRadius: '12px', padding: '16px 20px', border: '1px solid #E5E7EB', marginBottom: '20px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr auto', gap: '12px', alignItems: 'end' }}>
            <div>
              <label style={labelS}>🔍 Buscar</label>
              <input type="text" placeholder="Nombre o email..." value={busqueda} onChange={(e) => setBusqueda(e.target.value)} style={inputFiltro} />
            </div>
            <div>
              <label style={labelS}>Rol</label>
              <select value={filtroRol} onChange={(e) => setFiltroRol(e.target.value)} style={inputFiltro}>
                <option value="todos">Todos los roles</option>
                {rolesDisponibles.map((r) => <option key={r} value={r}>{badgeRol(r).texto}</option>)}
              </select>
            </div>
            <div>
              <label style={labelS}>Estado</label>
              <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)} style={inputFiltro}>
                <option value="todos">Todos</option>
                <option value="activo">🟢 Activos</option>
                <option value="inactivo">🔴 Inactivos</option>
              </select>
            </div>
            <div>
              <label style={labelS}>📍 Terminal</label>
              <select value={filtroPlanta} onChange={(e) => setFiltroPlanta(e.target.value)} style={inputFiltro}>
                <option value="">Todas</option>
                {plantas.map((p) => <option key={p.id_planta} value={p.id_planta}>{p.nombre}</option>)}
              </select>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <Boton variante="outline" onClick={cargarDatos}>🔄</Boton>
              <Boton variante="primary" onClick={() => setModalCrearAbierto(true)}>+ Nuevo Usuario</Boton>
            </div>
          </div>
        </div>

        {/* ═══ TABLA ═══ */}
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {cargando ? (
            <p style={{ padding: '40px', textAlign: 'center', color: GRIS }}>Cargando usuarios...</p>
          ) : usuariosFiltrados.length === 0 ? (
            <p style={{ padding: '40px', textAlign: 'center', color: GRIS }}>No hay usuarios con los filtros aplicados.</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead style={{ backgroundColor: AZUL_CORPORATIVO, color: 'white' }}>
                  <tr style={{ textAlign: 'left' }}>
                    {['Usuario (Nombre / Email)', 'Rol', 'Planta / Terminal', 'Permisos Extra', 'Último Acceso', 'Estado', 'Acciones'].map((h) => (
                      <th key={h} style={{ padding: '14px', fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {usuariosFiltrados.map((u) => {
                    const rol = badgeRol(u.roles?.codigo)
                    const dias = diasDesde(u.ultimo_acceso || u.last_sign_in_at)
                    const esDormido = dias !== null && dias > 90
                    const nPermisos = normalizarPermisos(u.permisos).length
                    return (
                      <tr key={u.id_usuario} style={{ borderBottom: '1px solid #F1F5F9', background: u.activo === false ? '#FEF2F2' : 'white' }}>
                        <td style={{ padding: '14px' }}>
                          <div style={{ fontWeight: 'bold', color: '#111827' }}>{u.nombre_completo || 'Sin nombre'}</div>
                          <div style={{ fontSize: '12px', color: GRIS }}>{u.email}</div>
                        </td>
                        <td style={{ padding: '14px' }}>
                          <span style={{ background: rol.bg, color: rol.color, padding: '4px 10px', borderRadius: '12px', fontSize: '12px', fontWeight: 'bold', textTransform: 'uppercase' }}>{rol.texto}</span>
                        </td>
                        <td style={{ padding: '14px', color: '#374151' }}>{u.plantas?.nombre || <span style={{ color: GRIS }}>—</span>}</td>
                        <td style={{ padding: '14px' }}>
                          {nPermisos > 0 ? (
                            <span style={{ padding: '4px 10px', backgroundColor: '#f3e8ff', color: MORADO, borderRadius: '12px', fontSize: '12px', fontWeight: 'bold' }}>+{nPermisos}</span>
                          ) : <span style={{ color: GRIS, fontSize: '12px' }}>—</span>}
                        </td>
                        <td style={{ padding: '14px', fontSize: '11px' }}>
                          {u.ultimo_acceso || u.last_sign_in_at ? (
                            <div>
                              <div>{fmtFechaHora(u.ultimo_acceso || u.last_sign_in_at)}</div>
                              {esDormido && <div style={{ color: AMARILLO, fontWeight: 700, marginTop: '2px' }}>⚠️ {dias}d sin acceso</div>}
                            </div>
                          ) : <span style={{ color: GRIS }}>Nunca</span>}
                        </td>
                        <td style={{ padding: '14px' }}>
                          <span style={{
                            padding: '4px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 'bold',
                            backgroundColor: u.activo !== false ? '#DCFCE7' : '#FEE2E2',
                            color: u.activo !== false ? VERDE : '#991B1B',
                          }}>{u.activo !== false ? 'Activo' : 'Inactivo'}</span>
                        </td>
                        <td style={{ padding: '14px', textAlign: 'center' }}>
                          <Boton variante="outline" tamano="sm" onClick={() => abrirModalEditar(u)}>✏️ Editar</Boton>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <div style={{ marginTop: '12px', fontSize: '12px', color: GRIS, textAlign: 'right' }}>
          Mostrando <strong>{usuariosFiltrados.length}</strong> de <strong>{usuarios.length}</strong> usuarios
        </div>
      </main>

      {/* ════════════════════════════════════════════════════════════
          MODAL: EDITAR USUARIO
          ════════════════════════════════════════════════════════════ */}
      {modalEditarAbierto && usuarioEditando && (
        <div style={overlayS} onClick={cerrarModalEditar}>
          <div style={modalS} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '18px 24px', background: `linear-gradient(90deg, ${AZUL_PROFUNDO} 0%, ${AZUL_CORPORATIVO} 100%)`, color: 'white', borderRadius: '12px 12px 0 0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '20px', fontWeight: 800 }}>✏️ Editar Usuario</h3>
                  <div style={{ fontSize: '14px', fontWeight: 700, marginTop: '6px' }}>{usuarioEditando.nombre_completo || 'Sin nombre'}</div>
                  <div style={{ fontSize: '12px', opacity: 0.85 }}>{usuarioEditando.email}</div>
                </div>
                <button onClick={cerrarModalEditar} style={{ background: 'rgba(255,255,255,0.2)', border: 'none', color: 'white', borderRadius: '50%', width: '30px', height: '30px', cursor: 'pointer', fontSize: '15px' }}>✕</button>
              </div>
              <div style={{ display: 'flex', gap: '16px', marginTop: '10px', fontSize: '11px', opacity: 0.9, flexWrap: 'wrap' }}>
                <span>🕐 Último acceso: <strong>{fmtFechaHora(usuarioEditando.ultimo_acceso || usuarioEditando.last_sign_in_at) || 'Nunca'}</strong></span>
                <span>📅 Creado: <strong>{fmtFechaHora(usuarioEditando.created_at) || '—'}</strong></span>
                {esSuperAdmin(rolEdicionCodigo) && <span style={{ color: '#FDE68A', fontWeight: 700 }}>👑 SUPERADMIN</span>}
                {esSoloLectura && <span style={{ color: '#FCA5A5', fontWeight: 700 }}>🔒 SOLO LECTURA</span>}
              </div>
            </div>

            <form onSubmit={guardarCambiosEdicion} style={{ display: 'flex', flexDirection: 'column', gap: '15px', padding: '20px 24px' }}>
              <Select
                label="Rol del Usuario *"
                value={formRol}
                onChange={(e) => setFormRol(e.target.value)}
                required
                options={[{ value: '', label: 'Seleccione...' }, ...roles.map((r) => ({ value: String(r.id_rol), label: r.nombre }))]}
              />

              {requiereTerminalEdicion && (
                <div>
                  <label style={labelS}>📍 Planta / Terminal asignada <span style={{ color: ROJO }}>*</span></label>
                  <select
                    value={formPlanta}
                    onChange={(e) => setFormPlanta(e.target.value)}
                    required={requiereTerminalEdicion}
                    style={{ ...inputFiltro, borderColor: requiereTerminalEdicion && !formPlanta ? ROJO : GRIS_BORDE }}
                  >
                    <option value="">— Seleccione... —</option>
                    {plantas.map((p) => <option key={p.id_planta} value={String(p.id_planta)}>{p.nombre} ({p.codigo})</option>)}
                  </select>
                  {!formPlanta && (
                    <div style={{ fontSize: '11px', color: ROJO, marginTop: '4px' }}>⚠️ El rol Admin Planta requiere terminal asignada.</div>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <input type="checkbox" id="editActivo" checked={formActivo} onChange={(e) => { setFormActivo(e.target.checked); if (e.target.checked) setConfirmarBaja(false) }} style={{ width: '18px', height: '18px', cursor: 'pointer' }} />
                <label htmlFor="editActivo" style={{ fontSize: '14px', fontWeight: 'bold', color: formActivo ? VERDE : ROJO, cursor: 'pointer' }}>
                  {formActivo ? '🟢 Usuario Activo' : '🔴 Usuario Inactivo'}
                </label>
              </div>

              {/* Permisos heredados del rol (solo lectura, colapsable) */}
              <div style={{ border: '1px solid #BBF7D0', borderRadius: '10px', background: '#F0FDF4', overflow: 'hidden' }}>
                <button type="button" onClick={() => setVerHeredados((v) => !v)} style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'transparent', border: 'none', padding: '10px 14px', cursor: 'pointer', fontSize: '13px', fontWeight: 800, color: VERDE }}>
                  <span>🔒 Permisos heredados del rol ({permisosHeredados.length})</span>
                  <span>{verHeredados ? '▲' : '▼'}</span>
                </button>
                {verHeredados && (
                  <div style={{ padding: '0 14px 12px', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {permisosHeredados.length === 0 ? (
                      <span style={{ fontSize: '11px', color: GRIS }}>Este rol no otorga permisos heredados configurados.</span>
                    ) : permisosHeredados.map((p) => (
                      <span key={p.key} title={p.desc} style={{ background: 'white', border: '1px solid #BBF7D0', color: VERDE, padding: '3px 9px', borderRadius: '999px', fontSize: '11px', fontWeight: 700 }}>✓ {p.label}</span>
                    ))}
                  </div>
                )}
              </div>

              {/* Permisos adicionales con buscador + filtros */}
              <div style={{ border: '2px solid #E5E7EB', borderRadius: '10px', overflow: 'hidden' }}>
                <button type="button" onClick={() => setPermisosAbierto((v) => !v)} style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f9fafb', border: 'none', padding: '12px 14px', cursor: 'pointer', fontSize: '14px', fontWeight: 'bold', color: '#111827' }}>
                  <span>🔐 Permisos adicionales de acceso ({nPermisosExtra} activos)</span>
                  <span>{permisosAbierto ? '▲' : '▼'}</span>
                </button>

                {permisosAbierto && (
                  <div style={{ padding: '14px', background: 'white' }}>
                    <p style={{ margin: '0 0 12px 0', fontSize: '12px', color: '#92400E', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '6px', padding: '8px' }}>
                      Estos permisos se <strong>suman</strong> a los que ya otorga el rol. Desmarcar no quita accesos heredados del rol.
                    </p>

                    {esSoloLectura && (
                      <div style={{ marginBottom: '12px', padding: '8px 12px', borderRadius: '6px', background: '#FEE2E2', border: '1px solid #FECACA', fontSize: '12px', color: ROJO, fontWeight: 700 }}>
                        🔒 Este rol es de <strong>solo lectura</strong>. Los permisos sensibles (marcados con <em>(sensible)</em>) están bloqueados.
                      </div>
                    )}

                    <input type="text" placeholder="🔍 Buscar permiso..." value={busquedaPermiso} onChange={(e) => setBusquedaPermiso(e.target.value)} style={{ ...inputFiltro, marginBottom: '10px' }} />

                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '12px' }}>
                      <button type="button" onClick={() => setModuloFiltro('todos')} style={{ padding: '4px 10px', borderRadius: '14px', border: `1px solid ${moduloFiltro === 'todos' ? AZUL_CORPORATIVO : GRIS_BORDE}`, background: moduloFiltro === 'todos' ? AZUL_CORPORATIVO : 'white', color: moduloFiltro === 'todos' ? 'white' : '#374151', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}>Todos</button>
                      {MODULOS.map((m) => (
                        <button type="button" key={m} onClick={() => setModuloFiltro(m)} style={{ padding: '4px 10px', borderRadius: '14px', border: `1px solid ${moduloFiltro === m ? AZUL_CORPORATIVO : GRIS_BORDE}`, background: moduloFiltro === m ? AZUL_CORPORATIVO : 'white', color: moduloFiltro === m ? 'white' : '#374151', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}>{m}</button>
                      ))}
                    </div>

                    <div style={{ maxHeight: '280px', overflowY: 'auto', paddingRight: '4px' }}>
                      {permisosFiltrados.length === 0 ? (
                        <div style={{ textAlign: 'center', color: GRIS, fontSize: '12px', padding: '20px' }}>No hay permisos que coincidan.</div>
                      ) : permisosFiltrados.map((grupo) => (
                        <div key={grupo.modulo} style={{ marginBottom: '14px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                            <div style={{ fontSize: '13px', fontWeight: 'bold', color: AZUL_CORPORATIVO }}>{grupo.icono} {grupo.modulo}</div>
                            <button type="button" onClick={() => toggleTodosDelModulo(grupo)} style={{ background: 'transparent', border: 'none', color: AZUL_CORPORATIVO, fontSize: '10px', fontWeight: 700, cursor: 'pointer' }}>
                              {grupo.permisos.every((p) => formPermisos.includes(p.key) || clavesHeredadas.has(p.key)) ? 'Desmarcar todos' : 'Marcar todos'}
                            </button>
                          </div>
                          {grupo.permisos.map(renderPermiso)}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Confirmación de baja */}
              {confirmarBaja && (
                <div style={{ padding: '12px 14px', borderRadius: '8px', background: '#FEF2F2', border: '2px solid #FECACA' }}>
                  <div style={{ fontSize: '13px', fontWeight: 800, color: ROJO }}>⚠️ Confirmar desactivación</div>
                  <div style={{ fontSize: '12px', color: '#991B1B', marginTop: '4px' }}>
                    Vas a desactivar a <strong>{usuarioEditando.nombre_completo}</strong>. El usuario perderá acceso al sistema. ¿Continuar?
                  </div>
                  <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
                    <Boton variante="outline" onClick={() => { setFormActivo(true); setConfirmarBaja(false) }} style={{ flex: 1 }} type="button">Reactivar</Boton>
                    <Boton variante="primary" onClick={() => guardarCambiosEdicion()} style={{ flex: 1, background: ROJO }} type="button" disabled={guardando}>Sí, desactivar</Boton>
                  </div>
                </div>
              )}

              {!confirmarBaja && (
                <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                  <Boton variante="outline" onClick={cerrarModalEditar} style={{ flex: 1 }} disabled={guardando}>Cancelar</Boton>
                  <Boton tipo="submit" variante="primary" style={{ flex: 2 }} disabled={guardando}>{guardando ? 'Guardando...' : 'Guardar Cambios'}</Boton>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════
          MODAL: CREAR USUARIO
          ════════════════════════════════════════════════════════════ */}
      {modalCrearAbierto && (
        <div style={overlayS} onClick={cerrarModalCrear}>
          <div style={{ ...modalS, maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '18px 24px', background: `linear-gradient(90deg, ${AZUL_PROFUNDO} 0%, ${AZUL_CORPORATIVO} 100%)`, color: 'white', borderRadius: '12px 12px 0 0' }}>
              <h3 style={{ margin: 0, fontSize: '20px', fontWeight: 800 }}>+ Crear Nuevo Usuario</h3>
            </div>
            <form onSubmit={crearUsuario} style={{ display: 'flex', flexDirection: 'column', gap: '15px', padding: '20px 24px' }}>
              <Input label="Nombre Completo" type="text" value={nuevoNombre} onChange={(e) => setNuevoNombre(e.target.value)} placeholder="Ej. Luis Vilca" required />
              <Input label="Correo Electrónico" type="email" value={nuevoEmail} onChange={(e) => setNuevoEmail(e.target.value)} placeholder="ejemplo@petroamerica.com.pe" required />
              <Input label="Contraseña Temporal" type="text" value={nuevaPassword} onChange={(e) => setNuevaPassword(e.target.value)} placeholder="Mínimo 6 caracteres" required />
              <Select
                label="Rol del Usuario *"
                value={nuevoRol}
                onChange={(e) => setNuevoRol(e.target.value)}
                required
                options={[{ value: '', label: 'Seleccione un rol...' }, ...roles.map((r) => ({ value: String(r.id_rol), label: r.nombre }))]}
              />
              {requiereTerminalCreacion && (
                <Select
                  label="Planta Asignada (Requerido) *"
                  value={nuevaPlanta}
                  onChange={(e) => setNuevaPlanta(e.target.value)}
                  required
                  options={[{ value: '', label: 'Seleccione una planta...' }, ...plantas.map((p) => ({ value: String(p.id_planta), label: p.nombre }))]}
                />
              )}
              <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
                <Boton variante="outline" onClick={cerrarModalCrear} style={{ flex: 1 }} disabled={creando}>Cancelar</Boton>
                <Boton tipo="submit" variante="success" style={{ flex: 2 }} disabled={creando}>{creando ? 'Creando...' : 'Crear Usuario'}</Boton>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
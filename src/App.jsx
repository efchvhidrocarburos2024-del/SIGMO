import { useState, useEffect, useRef, useCallback, lazy, Suspense, Component } from 'react'
import { supabase } from './supabase'
import { Toaster } from 'react-hot-toast'
import toast from 'react-hot-toast'
import './App.css'

// SHELL
import Login from './components/Login'
import LobbyModulos from './components/LobbyModulos'
import MenuPrecintos from './components/MenuPrecintos'
import NavbarPrecintos from './components/NavbarPrecintos'
import ResetPassword from './components/ResetPassword'
import EnlaceInvalido from './components/EnlaceInvalido'
import { leerHashAuth, limpiarHashAuth } from './utils/authHash'

// MÓDULOS (lazy)
const RecuperarCodigo = lazy(() => import('./components/RecuperarCodigo'))
const RegistroLotes = lazy(() => import('./components/RegistroLotes'))
const RegistroViajes = lazy(() => import('./components/RegistroViajes'))
const Excepciones = lazy(() => import('./components/Excepciones'))
const ListadoPrecintos = lazy(() => import('./components/ListadoPrecintos'))
const Dashboard = lazy(() => import('./components/Dashboard'))
const Reportes = lazy(() => import('./components/Reportes'))
const VisualizarViajes = lazy(() => import('./components/VisualizarViajes'))
const Bitacora = lazy(() => import('./components/Bitacora'))
const Conciliacion = lazy(() => import('./components/Conciliacion'))
const ProyeccionDemanda = lazy(() => import('./components/ProyeccionDemanda'))
const CambiarPassword = lazy(() => import('./components/CambiarPassword'))
const GestionPlantas = lazy(() => import('./components/GestionPlantas'))
const PanelRespaldos = lazy(() => import('./components/PanelRespaldos'))
const GestionUsuarios = lazy(() => import('./components/GestionUsuarios'))
const GestionCatalogos = lazy(() => import('./components/GestionCatalogos'))
const RepositorioDocumental = lazy(() => import('./components/RepositorioDocumental'))
const GestionPrecios = lazy(() => import('./components/precios/GestionPrecios'))
const GestionStock = lazy(() => import('./components/stock/GestionStock'))

import { puedeAccederPantalla, PANTALLAS_CON_NAVBAR } from './utils/permisos'
import { throttle } from './utils/throttle'

const TIEMPO_INACTIVIDAD_TOTAL = 60 * 60 * 1000
const TIEMPO_DE_AVISO = TIEMPO_INACTIVIDAD_TOTAL - 2 * 60 * 1000
const STORAGE_KEY_PANTALLA = 'sigmo_pantalla'

function CargandoModulo({ texto = 'Cargando módulo…' }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '50vh', gap: 14 }}>
      <style>{'@keyframes sigmo-girar { to { transform: rotate(360deg); } }'}</style>
      <div style={{ width: 38, height: 38, borderRadius: '50%', border: '4px solid #e5e7eb', borderTopColor: '#0B5FA5', animation: 'sigmo-girar 0.8s linear infinite' }} />
      <p style={{ color: '#0B5FA5', fontWeight: 'bold', margin: 0 }}>{texto}</p>
    </div>
  )
}

class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }
  static getDerivedStateFromError(error) { return { error } }
  componentDidCatch(error, info) { console.error('SIGMO · Error en módulo:', error, info) }
  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const esErrorDeCarga = /dynamically imported module|Loading chunk|Importing a module script failed/i.test(String(error?.message || error))
    return (
      <div style={{ maxWidth: 480, margin: '60px auto', padding: 24, background: 'white', borderRadius: 8, boxShadow: '0 2px 10px rgba(0,0,0,0.08)', textAlign: 'center' }}>
        <h2 style={{ color: '#B91C1C', marginTop: 0 }}>⚠️ Ocurrió un error en este módulo</h2>
        <p style={{ color: '#374151', fontSize: 14 }}>
          {esErrorDeCarga ? 'No se pudo descargar el módulo. Recarga para obtener la última versión.' : String(error?.message || error)}
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 20 }}>
          <button onClick={() => window.location.reload()} style={{ padding: '10px 16px', background: '#0B5FA5', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer', fontWeight: 'bold' }}>Recargar aplicación</button>
          <button onClick={() => this.setState({ error: null })} style={{ padding: '10px 16px', background: '#6B7280', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer', fontWeight: 'bold' }}>Reintentar</button>
        </div>
      </div>
    )
  }
}

function App() {
  const [sesion, setSesion] = useState(null)
  const [pantalla, setPantalla] = useState(() => sessionStorage.getItem(STORAGE_KEY_PANTALLA) || '')
  const [rol, setRol] = useState(null)
  const [permisos, setPermisos] = useState([])
  const [cargandoRol, setCargandoRol] = useState(true)
  const [esRecuperacion, setEsRecuperacion] = useState(false)
  const [errorEnlace, setErrorEnlace] = useState(null)
  const [mostrarAviso, setMostrarAviso] = useState(false)
  const timerRef = useRef(null)
  const avisoTimerRef = useRef(null)

  useEffect(() => {
    if (pantalla) sessionStorage.setItem(STORAGE_KEY_PANTALLA, pantalla)
    else sessionStorage.removeItem(STORAGE_KEY_PANTALLA)
  }, [pantalla])

  // ── Bootstrap: enlace muerto / recuperación / PKCE ──
  useEffect(() => {
    const info = leerHashAuth()
    if (info.tipo === 'error') {
      setErrorEnlace({ codigo: info.codigo, descripcion: info.descripcion })
      limpiarHashAuth()
    } else if (info.tipo === 'recovery' || info.tipo === 'pkce') {
      setEsRecuperacion(true)
    }

    const hash = window.location.hash
    const searchParams = new URLSearchParams(window.location.search)
    const isRecoveryHash = hash.includes('access_token') && hash.includes('type=recovery')
    const isRecoverySearch = searchParams.get('type') === 'recovery'
    const isVerifyUrl = window.location.pathname.includes('/auth/v1/verify')
    if (isRecoveryHash || isRecoverySearch || isVerifyUrl) setEsRecuperacion(true)

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSesion(session)
      if (session && !pantalla) {
        const lastHash = sessionStorage.getItem('last_hash')
        if (lastHash && lastHash.includes('type=recovery')) {
          setEsRecuperacion(true)
          sessionStorage.removeItem('last_hash')
        }
      }
    })

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSesion(session)
      if (_event === 'PASSWORD_RECOVERY') {
        setEsRecuperacion(true)
        limpiarHashAuth()
      }
    })
    return () => authListener.subscription.unsubscribe()
  }, [])

  const salirDeRecuperacion = useCallback(() => {
    setEsRecuperacion(false)
    setErrorEnlace(null)
    limpiarHashAuth()
    sessionStorage.removeItem('last_hash')
  }, [])

  useEffect(() => {
    if (!sesion) {
      setRol(null); setPermisos([]); setCargandoRol(false)
      sessionStorage.removeItem('sigmo_rol'); sessionStorage.removeItem('sigmo_permisos')
      return
    }
    const cachedRol = sessionStorage.getItem('sigmo_rol')
    const cachedPermisos = sessionStorage.getItem('sigmo_permisos')
    if (cachedRol) {
      setRol(cachedRol); setPermisos(JSON.parse(cachedPermisos || '[]')); setCargandoRol(false)
      return
    }
    async function obtenerRolUsuario() {
      setCargandoRol(true)
      const { data, error } = await supabase.from('usuarios').select(`roles ( codigo ), permisos`).eq('id_usuario', sesion.user.id).single()
      if (error) {
        console.error('Error al obtener rol:', error)
        setRol('auditor'); setPermisos([])
      } else if (data) {
        const nuevoRol = data.roles?.codigo?.toLowerCase() || 'auditor'
        const nuevosPermisos = data.permisos || []
        setRol(nuevoRol); setPermisos(nuevosPermisos)
        sessionStorage.setItem('sigmo_rol', nuevoRol)
        sessionStorage.setItem('sigmo_permisos', JSON.stringify(nuevosPermisos))
      } else {
        setRol('auditor'); setPermisos([])
      }
      setCargandoRol(false)
    }
    obtenerRolUsuario()
  }, [sesion])

  useEffect(() => {
    if (cargandoRol || !sesion || !rol) return
    if (pantalla && !puedeAccederPantalla(pantalla, rol, permisos)) {
      setPantalla(''); sessionStorage.removeItem(STORAGE_KEY_PANTALLA)
    }
  }, [cargandoRol, sesion, rol, permisos, pantalla])

  const cerrarSesion = useCallback(async () => {
    await supabase.auth.signOut()
    setPantalla(''); setRol(null); setPermisos([]); setMostrarAviso(false)
    sessionStorage.removeItem('sigmo_rol'); sessionStorage.removeItem('sigmo_permisos'); sessionStorage.removeItem(STORAGE_KEY_PANTALLA)
  }, [])

  const reiniciarTemporizador = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
    if (avisoTimerRef.current) clearTimeout(avisoTimerRef.current)
    setMostrarAviso(false)
    avisoTimerRef.current = setTimeout(() => setMostrarAviso(true), TIEMPO_DE_AVISO)
    timerRef.current = setTimeout(() => {
      cerrarSesion()
      toast.error('Sesión cerrada por inactividad')
    }, TIEMPO_INACTIVIDAD_TOTAL)
  }, [cerrarSesion])

  useEffect(() => {
    if (!sesion) return
    const manejarActividad = throttle(() => { if (!mostrarAviso) reiniciarTemporizador() }, 1000)
    const eventos = ['mousemove', 'keydown', 'mousedown', 'touchstart', 'scroll']
    eventos.forEach((evento) => window.addEventListener(evento, manejarActividad))
    reiniciarTemporizador()
    return () => {
      eventos.forEach((evento) => window.removeEventListener(evento, manejarActividad))
      if (timerRef.current) clearTimeout(timerRef.current)
      if (avisoTimerRef.current) clearTimeout(avisoTimerRef.current)
    }
  }, [sesion, mostrarAviso, reiniciarTemporizador])

  // ── 1) Enlace muerto/expirado ──
  if (errorEnlace) {
    return (
      <>
        <Toaster position="top-right" />
        <EnlaceInvalido
          codigo={errorEnlace.codigo}
          descripcion={errorEnlace.descripcion}
          onReintentar={() => { setErrorEnlace(null); setPantalla('forgot') }}
          onLogin={() => { setErrorEnlace(null); setPantalla('') }}
        />
      </>
    )
  }

  // ── 2) Modo recuperación (código validado o enlace vivo): ResetPassword ──
  if (esRecuperacion) {
    return (
      <>
        <Toaster position="top-right" />
        <ResetPassword setPantalla={setPantalla} onFinRecuperacion={salirDeRecuperacion} />
      </>
    )
  }

  if (!sesion) {
    return (
      <ErrorBoundary key={pantalla || 'login'}>
        <Suspense fallback={<CargandoModulo texto="Cargando…" />}>
          {pantalla === 'forgot' && <RecuperarCodigo setPantalla={setPantalla} onVerificado={() => setEsRecuperacion(true)} />}
          {pantalla !== 'forgot' && <Login setPantalla={setPantalla} />}
        </Suspense>
      </ErrorBoundary>
    )
  }

  if (cargandoRol) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', backgroundColor: '#f3f4f6' }}>
        <h2 style={{ color: '#0B5FA5' }}>Cargando perfil...</h2>
      </div>
    )
  }

  const pantallaAccesible = pantalla && puedeAccederPantalla(pantalla, rol, permisos) ? pantalla : ''
  const mostrarNavbar = PANTALLAS_CON_NAVBAR.includes(pantallaAccesible)

  return (
    <div style={{ minHeight: '100vh', backgroundColor: 'var(--gray-bg)' }}>
      <Toaster position="top-right" toastOptions={{ duration: 4000, style: { fontWeight: 'bold' } }} />
      {mostrarAviso && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h2 style={{ color: 'var(--danger-red)', marginTop: 0 }}>⚠️ Sesión a punto de expirar</h2>
            <p style={{ color: 'var(--text-dark)', marginBottom: '25px', fontSize: '15px' }}>Tu sesión se cerrará en <strong>2 minutos</strong>.</p>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button onClick={() => reiniciarTemporizador()} style={{ padding: '10px', background: 'var(--primary-green)', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold', flex: 1 }}>Mantener sesión</button>
              <button onClick={() => cerrarSesion()} style={{ padding: '10px', background: '#6B7280', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold', flex: 1 }}>Cerrar ahora</button>
            </div>
          </div>
        </div>
      )}

      <ErrorBoundary key={pantallaAccesible || 'lobby'}>
        <Suspense fallback={<CargandoModulo />}>
          {pantallaAccesible === '' && <LobbyModulos sesion={sesion} cerrarSesion={cerrarSesion} setPantalla={setPantalla} rol={rol} permisos={permisos} />}
          {pantallaAccesible === 'precintos_menu' && <MenuPrecintos setPantalla={setPantalla} rol={rol} permisos={permisos} />}
          {pantallaAccesible === 'repositorio' && <RepositorioDocumental setPantalla={setPantalla} rol={rol} />}
          {pantallaAccesible === 'catalogos' && <GestionCatalogos setPantalla={setPantalla} />}
          {pantallaAccesible === 'usuarios' && <GestionUsuarios setPantalla={setPantalla} />}
          {pantallaAccesible === 'precios_menu' && <GestionPrecios setPantalla={setPantalla} rol={rol} permisos={permisos} />}
          {pantallaAccesible === 'stock_menu' && <GestionStock setPantalla={setPantalla} rol={rol} permisos={permisos} />}

          {pantallaAccesible === 'cambiar-password' && (
            <div>
              <header style={{ width: '100%', padding: '18px 40px', display: 'flex', alignItems: 'center', gap: '15px', background: 'linear-gradient(118deg,#001B5E 0%,#0033A0 45%,#0057D8 78%,#00AEEF 100%)', borderBottom: '3px solid #00AEEF' }}>
                <button onClick={() => setPantalla('')} style={{ background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.6)', color: 'white', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: 'bold' }}>← Volver</button>
                <div style={{ width: '46px', height: '46px', display: 'grid', placeItems: 'center', fontSize: '22px', borderRadius: '12px', background: 'linear-gradient(145deg,#00AEEF,#0057D8)' }}>🔒</div>
                <h1 style={{ margin: 0, color: 'white', fontSize: '24px', fontWeight: 900 }}>Mi Cuenta · Cambiar Contraseña</h1>
              </header>
              <div style={{ paddingTop: 20, paddingBottom: 40 }}>
                <CambiarPassword />
              </div>
            </div>
          )}
        </Suspense>
      </ErrorBoundary>

      {mostrarNavbar && (
        <div style={{ minHeight: '100vh' }}>
          <NavbarPrecintos sesion={sesion} cerrarSesion={cerrarSesion} setPantalla={setPantalla} />
          <div style={{ paddingTop: '20px', paddingBottom: '40px' }}>
            <ErrorBoundary key={pantallaAccesible}>
              <Suspense fallback={<CargandoModulo />}>
                {pantallaAccesible === 'lotes' && <RegistroLotes />}
                {pantallaAccesible === 'admin' && <RegistroViajes />}
                {pantallaAccesible === 'excepciones' && <Excepciones />}
                {/* ✅ CAMBIO: ahora recibe rol y permisos para habilitar el botón Eliminar */}
                {pantallaAccesible === 'precintos' && <ListadoPrecintos rol={rol} permisos={permisos} />}
                {pantallaAccesible === 'dashboard' && <Dashboard rol={rol} />}
                {pantallaAccesible === 'reportes' && <Reportes />}
                {pantallaAccesible === 'visualizar_viajes' && <VisualizarViajes rol={rol} permisos={permisos} />}
                {pantallaAccesible === 'bitacora' && <Bitacora />}
                {pantallaAccesible === 'conciliacion' && <Conciliacion />}
                {pantallaAccesible === 'proyeccion' && <ProyeccionDemanda />}
                {pantallaAccesible === 'plantas' && <GestionPlantas />}
                {pantallaAccesible === 'respaldos' && <PanelRespaldos />}
              </Suspense>
            </ErrorBoundary>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
import { useState, useEffect } from 'react'
import { supabase } from '../supabase'
import toast from 'react-hot-toast'
import { Card, Input, Select, Boton } from './ui'
import { CATALOGO_PERMISOS } from '../utils/permisos'

const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
const SUPABASE_FUNCTIONS_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`

const btnHeaderStyle = { background: '#f3f4f6', border: '1px solid #d1d5db', color: '#374151', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: 'bold' }

export default function GestionUsuarios({ setPantalla }) {
  const [usuarios, setUsuarios] = useState([])
  const [roles, setRoles] = useState([])
  const [plantas, setPlantas] = useState([])
  const [cargando, setCargando] = useState(true)

  const [modalEditarAbierto, setModalEditarAbierto] = useState(false)
  const [usuarioEditando, setUsuarioEditando] = useState(null)
  const [formRol, setFormRol] = useState('')
  const [formPlanta, setFormPlanta] = useState('')
  const [formActivo, setFormActivo] = useState(true)
  const [formPermisos, setFormPermisos] = useState([])
  const [permisosAbierto, setPermisosAbierto] = useState(false)

  const [modalCrearAbierto, setModalCrearAbierto] = useState(false)
  const [nuevoNombre, setNuevoNombre] = useState('')
  const [nuevoEmail, setNuevoEmail] = useState('')
  const [nuevaPassword, setNuevaPassword] = useState('')
  const [nuevoRol, setNuevoRol] = useState('')
  const [nuevaPlanta, setNuevaPlanta] = useState('')
  const [creando, setCreando] = useState(false)

  const [guardando, setGuardando] = useState(false)

  useEffect(() => { cargarDatos() }, [])

  async function cargarDatos() {
    setCargando(true)
    const { data: usrs, error: errUsrs } = await supabase
      .from('usuarios')
      .select(`
        id_usuario, email, nombre_completo, activo, permisos,
        roles ( id_rol, codigo, nombre ),
        plantas ( id_planta, nombre )
      `)
      .order('email')

    const { data: rls } = await supabase.from('roles').select('*').order('nombre')
    const { data: plnts } = await supabase.from('plantas').select('*').eq('activo', true).order('nombre')

    if (errUsrs) { toast.error('Error al cargar usuarios'); console.error(errUsrs) }
    else setUsuarios(usrs || [])
    if (rls) setRoles(rls)
    if (plnts) setPlantas(plnts)
    setCargando(false)
  }

  const abrirModalEditar = (usuario) => {
    setUsuarioEditando(usuario)
    setFormRol(String(usuario.roles?.id_rol || ''))
    setFormPlanta(String(usuario.plantas?.id_planta || ''))
    setFormActivo(usuario.activo !== false)
    setFormPermisos(Array.isArray(usuario.permisos) ? [...usuario.permisos] : [])
    setPermisosAbierto(false)
    setModalEditarAbierto(true)
  }

  const cerrarModalEditar = () => {
    setModalEditarAbierto(false)
    setUsuarioEditando(null)
    setFormPermisos([])
    setPermisosAbierto(false)
  }

  const togglePermiso = (key) => {
    setFormPermisos(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key])
  }

  async function guardarCambiosEdicion(e) {
    e.preventDefault()
    if (!formRol) return toast.error('Debes seleccionar un rol')

    setGuardando(true)
    try {
      const idRolParsed = isNaN(Number(formRol)) ? formRol : Number(formRol)
      const idPlantaParsed = formPlanta ? (isNaN(Number(formPlanta)) ? formPlanta : Number(formPlanta)) : null

      const { data, error } = await supabase
        .from('usuarios')
        .update({
          id_rol: idRolParsed,
          id_planta: idPlantaParsed,
          activo: formActivo,
          permisos: formPermisos,
        })
        .eq('id_usuario', usuarioEditando.id_usuario)
        .select()

      if (error) throw error
      if (!data || data.length === 0) throw new Error('No se pudo actualizar. Revisa las políticas RLS en Supabase.')

      toast.success('Usuario y permisos actualizados correctamente')
      cerrarModalEditar()
      await cargarDatos()
    } catch (error) {
      toast.error('Error: ' + error.message)
    } finally {
      setGuardando(false)
    }
  }

  const cerrarModalCrear = () => {
    setModalCrearAbierto(false)
    setNuevoNombre(''); setNuevoEmail(''); setNuevaPassword(''); setNuevoRol(''); setNuevaPlanta('')
  }

  async function crearUsuario(e) {
    e.preventDefault()
    if (!nuevoNombre || !nuevoEmail || !nuevaPassword || !nuevoRol) return toast.error('Completa los campos requeridos')
    if (nuevaPassword.length < 6) return toast.error('La contraseña debe tener al menos 6 caracteres')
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

  const rolEdicionCodigo = roles.find(r => String(r.id_rol) === formRol)?.codigo
  const rolCreacionCodigo = roles.find(r => String(r.id_rol) === nuevoRol)?.codigo

  return (
    <div style={{ minHeight: '100vh', backgroundColor: 'var(--gray-bg)', display: 'flex', flexDirection: 'column' }}>
      <header style={{ padding: '20px 40px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'white', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
          <button onClick={() => setPantalla('catalogos')} style={btnHeaderStyle}>← Volver a Catálogos</button>
          <h1 style={{ margin: 0, color: 'var(--primary-blue)', fontSize: '28px', fontWeight: '900' }}>Gestión de Usuarios</h1>
        </div>
      </header>

      <main style={{ flex: 1, padding: '40px 20px', maxWidth: '1100px', margin: '0 auto', width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <div>
            <h2 style={{ color: 'var(--text-dark)', fontSize: '22px', margin: 0 }}>Directorio de Usuarios</h2>
            <p style={{ color: 'var(--text-light)', margin: '5px 0 0 0', fontSize: '14px' }}>Administra los roles, permisos y accesos al sistema SIGMO.</p>
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <Boton variante="outline" onClick={cargarDatos}>🔄 Refrescar</Boton>
            <Boton variante="primary" onClick={() => setModalCrearAbierto(true)}>+ Nuevo Usuario</Boton>
          </div>
        </div>

        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {cargando ? (
            <p style={{ padding: '40px', textAlign: 'center', color: 'var(--text-light)' }}>Cargando usuarios...</p>
          ) : usuarios.length === 0 ? (
            <p style={{ padding: '40px', textAlign: 'center', color: 'var(--text-light)' }}>No hay usuarios registrados.</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                <thead style={{ backgroundColor: 'var(--primary-blue)', color: 'white' }}>
                  <tr style={{ textAlign: 'left' }}>
                    <th style={{ padding: '15px' }}>USUARIO (NOMBRE / EMAIL)</th>
                    <th style={{ padding: '15px' }}>ROL</th>
                    <th style={{ padding: '15px' }}>PLANTA / TERMINAL</th>
                    <th style={{ padding: '15px' }}>PERMISOS EXTRA</th>
                    <th style={{ padding: '15px' }}>ESTADO</th>
                    <th style={{ padding: '15px', textAlign: 'center' }}>ACCIONES</th>
                  </tr>
                </thead>
                <tbody>
                  {usuarios.map((u) => (
                    <tr key={u.id_usuario} style={{ borderBottom: '1px solid #eee' }}>
                      <td style={{ padding: '15px' }}>
                        <div style={{ fontWeight: 'bold', color: 'var(--text-dark)' }}>{u.nombre_completo || 'Sin nombre'}</div>
                        <div style={{ fontSize: '12px', color: 'var(--text-light)' }}>{u.email}</div>
                      </td>
                      <td style={{ padding: '15px' }}>
                        <span style={{ padding: '4px 10px', backgroundColor: '#e0f2fe', color: '#0369a1', borderRadius: '12px', fontSize: '12px', fontWeight: 'bold', textTransform: 'uppercase' }}>
                          {u.roles?.codigo || 'SIN ROL'}
                        </span>
                      </td>
                      <td style={{ padding: '15px', color: 'var(--text-light)' }}>{u.plantas?.nombre || '-'}</td>
                      <td style={{ padding: '15px' }}>
                        {Array.isArray(u.permisos) && u.permisos.length > 0 ? (
                          <span style={{ padding: '4px 10px', backgroundColor: '#f3e8ff', color: '#7e22ce', borderRadius: '12px', fontSize: '12px', fontWeight: 'bold' }}>
                            +{u.permisos.length}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-light)', fontSize: '12px' }}>—</span>
                        )}
                      </td>
                      <td style={{ padding: '15px' }}>
                        <span style={{
                          padding: '4px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 'bold',
                          backgroundColor: u.activo !== false ? '#DCFCE7' : '#FEE2E2',
                          color: u.activo !== false ? '#166534' : '#991B1B',
                        }}>
                          {u.activo !== false ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>
                      <td style={{ padding: '15px', textAlign: 'center' }}>
                        <Boton variante="outline" tamano="sm" onClick={() => abrirModalEditar(u)}>✏️ Editar</Boton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </main>

      {/* MODAL: EDITAR USUARIO + CHECKLIST DE PERMISOS */}
      {modalEditarAbierto && (
        <div className="modal-overlay" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 }}>
          <div style={{ backgroundColor: 'white', padding: '30px', borderRadius: '12px', width: '90%', maxWidth: '560px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 10px 25px rgba(0,0,0,0.1)' }}>
            <h3 style={{ margin: '0 0 5px 0', color: 'var(--text-dark)', fontSize: '20px' }}>Editar Usuario</h3>
            <p style={{ margin: '0 0 20px 0', color: 'var(--text-light)', fontSize: '14px' }}>{usuarioEditando?.email}</p>

            <form onSubmit={guardarCambiosEdicion} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <Select
                label="Rol del Usuario"
                value={formRol}
                onChange={(e) => setFormRol(e.target.value)}
                required
                options={[{ value: '', label: 'Seleccione...' }, ...roles.map(r => ({ value: String(r.id_rol), label: r.nombre }))]}
              />

              {rolEdicionCodigo === 'admin_planta' && (
                <Select
                  label="Planta Asignada (Requerido)"
                  value={formPlanta}
                  onChange={(e) => setFormPlanta(e.target.value)}
                  required
                  options={[{ value: '', label: 'Seleccione...' }, ...plantas.map(p => ({ value: String(p.id_planta), label: p.nombre }))]}
                />
              )}

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '5px' }}>
                <input type="checkbox" id="editActivo" checked={formActivo} onChange={(e) => setFormActivo(e.target.checked)} style={{ width: '18px', height: '18px', cursor: 'pointer' }} />
                <label htmlFor="editActivo" style={{ fontSize: '14px', fontWeight: 'bold', color: 'var(--text-dark)', cursor: 'pointer' }}>Usuario Activo</label>
              </div>

              {/* ── Checklist de permisos adicionales ── */}
              <div style={{ border: '1px solid #e5e7eb', borderRadius: '10px', overflow: 'hidden' }}>
                <button
                  type="button"
                  onClick={() => setPermisosAbierto(v => !v)}
                  style={{
                    width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    background: '#f9fafb', border: 'none', padding: '12px 14px', cursor: 'pointer',
                    fontSize: '14px', fontWeight: 'bold', color: 'var(--text-dark)',
                  }}
                >
                  <span>🔐 Permisos adicionales de acceso ({formPermisos.length})</span>
                  <span>{permisosAbierto ? '▲' : '▼'}</span>
                </button>

                {permisosAbierto && (
                  <div style={{ padding: '14px', maxHeight: '300px', overflowY: 'auto', background: 'white' }}>
                    <p style={{ margin: '0 0 12px 0', fontSize: '12px', color: '#6b7280', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '6px', padding: '8px' }}>
                      Estos permisos se <strong>suman</strong> a los que ya otorga el rol. Desmarcar no quita accesos heredados del rol.
                    </p>
                    {CATALOGO_PERMISOS.map(grupo => (
                      <div key={grupo.modulo} style={{ marginBottom: '14px' }}>
                        <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#0033A0', marginBottom: '6px' }}>
                          {grupo.icono} {grupo.modulo}
                        </div>
                        {grupo.permisos.map(p => (
                          <label key={p.key} style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', fontSize: '13px', marginTop: '6px', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={formPermisos.includes(p.key)}
                              onChange={() => togglePermiso(p.key)}
                              style={{ marginTop: '2px', width: '15px', height: '15px', cursor: 'pointer' }}
                            />
                            <span>
                              <strong>{p.label}</strong>
                              {p.sensible && <span style={{ color: '#b91c1c', fontSize: '11px', fontWeight: 'bold' }}> (sensible)</span>}
                              <div style={{ color: '#6b7280', fontSize: '11px' }}>{p.desc}</div>
                            </span>
                          </label>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                <Boton variante="outline" onClick={cerrarModalEditar} style={{ flex: 1 }} disabled={guardando}>Cancelar</Boton>
                <Boton tipo="submit" variante="primary" style={{ flex: 2 }} disabled={guardando}>{guardando ? 'Guardando...' : 'Guardar Cambios'}</Boton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREAR USUARIO */}
      {modalCrearAbierto && (
        <div className="modal-overlay" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 }}>
          <div style={{ backgroundColor: 'white', padding: '30px', borderRadius: '12px', width: '90%', maxWidth: '450px', boxShadow: '0 10px 25px rgba(0,0,0,0.1)' }}>
            <h3 style={{ margin: '0 0 20px 0', color: 'var(--text-dark)', fontSize: '20px' }}>Crear Nuevo Usuario</h3>
            <form onSubmit={crearUsuario} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <Input label="Nombre Completo" type="text" value={nuevoNombre} onChange={(e) => setNuevoNombre(e.target.value)} placeholder="Ej. Luis Vilca" required />
              <Input label="Correo Electrónico" type="email" value={nuevoEmail} onChange={(e) => setNuevoEmail(e.target.value)} placeholder="ejemplo@petroamerica.com.pe" required />
              <Input label="Contraseña Temporal" type="text" value={nuevaPassword} onChange={(e) => setNuevaPassword(e.target.value)} placeholder="Mínimo 6 caracteres" required />
              <Select
                label="Rol del Usuario"
                value={nuevoRol}
                onChange={(e) => setNuevoRol(e.target.value)}
                required
                options={[{ value: '', label: 'Seleccione un rol...' }, ...roles.map(r => ({ value: String(r.id_rol), label: r.nombre }))]}
              />
              {rolCreacionCodigo === 'admin_planta' && (
                <Select
                  label="Planta Asignada (Requerido)"
                  value={nuevaPlanta}
                  onChange={(e) => setNuevaPlanta(e.target.value)}
                  required
                  options={[{ value: '', label: 'Seleccione una planta...' }, ...plantas.map(p => ({ value: String(p.id_planta), label: p.nombre }))]}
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
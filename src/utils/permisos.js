// ============================================================
// Centralización de Roles, Permisos y Configuración de Pantallas
// Modelo ADITIVO: el ROL otorga el acceso al MÓDULO (tarjeta del
// lobby). Los MENÚS/funcionalidades internas se habilitan con los
// PERMISOS EXTRA del usuario (checklist de Gestión de Usuarios).
// ADMIN_SISTEMA es SUPERADMIN: acceso total por defecto, incluso a
// módulos/pantallas que se desarrollen en el futuro (cortocircuito).
// ============================================================

export const ROLES = {
  ADMIN_SISTEMA: 'admin_sistema',
  ADMIN_PLANTA: 'admin_planta',
  JEFE_OPERACIONES: 'jefe_operaciones',
  ANALISTA_OPERACIONES: 'analista_operaciones',
  ASESOR_COMERCIAL: 'asesor_comercial',
  ANALISTA_COMERCIAL: 'analista_comercial',
  JEFE_COMERCIAL: 'jefe_comercial',
  AUDITOR: 'auditor',
  JEFE_PROYECTO: 'jefe_proyecto', // legacy: sin acceso por defecto (no existe en tabla roles)
  JEFE_PRICING: 'jefe_pricing',
};

// ══════════════════════════════════════════════════════════════════
// 1) SUPERADMIN — cortocircuito global
// ══════════════════════════════════════════════════════════════════
export const esSuperAdmin = (rol) =>
  (rol || '').toLowerCase() === ROLES.ADMIN_SISTEMA;

// ══════════════════════════════════════════════════════════════════
// 2) ROLES DE SOLO LECTURA — el modal deshabilita permisos sensibles
// ══════════════════════════════════════════════════════════════════
export const ROLES_SOLO_LECTURA = [ROLES.AUDITOR];
export const esRolSoloLectura = (rol) =>
  ROLES_SOLO_LECTURA.includes((rol || '').toLowerCase());

// ══════════════════════════════════════════════════════════════════
// 3) ACCESO AL LOBBY (tarjetas de módulo) — REGLAS DEL USUARIO
//    ADMIN_SISTEMA está implícito en todas (por esSuperAdmin).
//    Precintos : admin_planta, jefe_operaciones, analista_operaciones
//    Repositorio/Precios/Stock : + asesor, analista_comercial,
//                                jefe_comercial, jefe_pricing, auditor
//    Catálogos/Usuarios : SOLO admin_sistema
// ══════════════════════════════════════════════════════════════════
export const ACCESO_LOBBY = {
  PRECINTOS: [
    ROLES.ADMIN_SISTEMA, ROLES.ADMIN_PLANTA, ROLES.JEFE_OPERACIONES,
    ROLES.ANALISTA_OPERACIONES,
  ],
  REPOSITORIO: [
    ROLES.ADMIN_SISTEMA, ROLES.ADMIN_PLANTA, ROLES.JEFE_OPERACIONES,
    ROLES.ANALISTA_OPERACIONES, ROLES.ASESOR_COMERCIAL, ROLES.ANALISTA_COMERCIAL,
    ROLES.JEFE_COMERCIAL, ROLES.JEFE_PRICING, ROLES.AUDITOR,
  ],
  CATALOGOS: [ROLES.ADMIN_SISTEMA],
  PRECIOS: [
    ROLES.ADMIN_SISTEMA, ROLES.ADMIN_PLANTA, ROLES.JEFE_OPERACIONES,
    ROLES.ANALISTA_OPERACIONES, ROLES.ASESOR_COMERCIAL, ROLES.ANALISTA_COMERCIAL,
    ROLES.JEFE_COMERCIAL, ROLES.JEFE_PRICING, ROLES.AUDITOR,
  ],
  STOCK: [
    ROLES.ADMIN_SISTEMA, ROLES.ADMIN_PLANTA, ROLES.JEFE_OPERACIONES,
    ROLES.ANALISTA_OPERACIONES, ROLES.ASESOR_COMERCIAL, ROLES.ANALISTA_COMERCIAL,
    ROLES.JEFE_COMERCIAL, ROLES.JEFE_PRICING, ROLES.AUDITOR,
  ],
};

// ══════════════════════════════════════════════════════════════════
// 4) PERMISOS HEREDADOS POR ROL (lo que el modal marca "HEREDADO")
//    = acceso a los MÓDULOS del rol. Los sub-menus NO se heredan:
//      se activan como permiso extra desde Gestión de Usuarios.
//    ADMIN_SISTEMA => '*' (acceso total, el modal lo trata aparte).
// ══════════════════════════════════════════════════════════════════
const MODS_OPERACION = ['mod_precintos', 'mod_repositorio', 'mod_precios', 'mod_stock'];
const MODS_COMERCIAL = ['mod_repositorio', 'mod_precios', 'mod_stock'];

export const PERMISOS_POR_ROL = {
  [ROLES.ADMIN_SISTEMA]:        ['*'],
  [ROLES.ADMIN_PLANTA]:         MODS_OPERACION,
  [ROLES.JEFE_OPERACIONES]:     MODS_OPERACION,
  [ROLES.ANALISTA_OPERACIONES]: MODS_OPERACION,
  [ROLES.ASESOR_COMERCIAL]:     MODS_COMERCIAL,
  [ROLES.ANALISTA_COMERCIAL]:   MODS_COMERCIAL,
  [ROLES.JEFE_COMERCIAL]:       MODS_COMERCIAL,
  [ROLES.JEFE_PRICING]:         MODS_COMERCIAL,
  [ROLES.AUDITOR]:              MODS_COMERCIAL, // solo lectura (ver ROLES_SOLO_LECTURA)
  [ROLES.JEFE_PROYECTO]:        [],
};

// ══════════════════════════════════════════════════════════════════
// 5) CATÁLOGO DE PERMISOS ADICIONALES (checklist del modal)
//    ADITIVOS: se suman al rol; nunca lo restringen.
//    'sensible': true => bloqueado en roles de solo lectura (AUDITOR).
// ══════════════════════════════════════════════════════════════════
export const CATALOGO_PERMISOS = [
  {
    modulo: 'Gestión de Precintos',
    icono: '📦',
    permisos: [
      { key: 'mod_precintos', label: 'Acceso al módulo Precintos', desc: 'Abre la tarjeta y el menú del módulo en el Lobby.' },
      { key: 'lotes', label: 'Registro de Lotes', desc: 'Pantalla de registro de lotes de precintos.' },
      { key: 'viajes', label: 'Viajes y Excepciones', desc: 'Registro de viajes y gestión de excepciones.' },
      { key: 'precintos', label: 'Listado de Precintos', desc: 'Consulta del inventario de precintos.' },
      { key: 'dashboard', label: 'Dashboard y Reportes', desc: 'Tableros y reportes del módulo.' },
      { key: 'visualizar_viajes', label: 'Visualizar Registro de Viajes', desc: 'Consulta dinámica del historial completo de viajes con filtros.' },
      { key: 'conciliacion', label: 'Conciliación', desc: 'Pantalla de conciliación de precintos.' },
      { key: 'proyeccion', label: 'Proyección de Demanda', desc: 'Pantalla de proyección de demanda.' },
      { key: 'bitacora', label: 'Bitácora', desc: 'Registro de eventos y auditoría operativa.' },
      { key: 'plantas', label: 'Gestión de Plantas', desc: 'Crear/editar plantas y terminales.', sensible: true },
      { key: 'respaldos', label: 'Panel de Respaldos', desc: 'Respaldos y restauración de datos.', sensible: true },
      { key: 'eliminar_precintos', label: 'Eliminar registros de precintos', desc: 'Borrado físico de precintos sin historial.', sensible: true },
    ],
  },
  {
    modulo: 'Control de Stock',
    icono: '📊',
    permisos: [
      { key: 'mod_stock', label: 'Acceso al módulo Stock', desc: 'Abre la tarjeta y el menú de Control de Stock.' },
      { key: 'consultar_stock', label: 'Consultar y Editar registros', desc: 'Pantalla de consulta, edición y expediente de cuotas/BDC.' },
      { key: 'registrar_stock', label: 'Registrar Cuota / BDC', desc: 'Crear cuotas por planta/asesor y registros BDC.' },
      { key: 'editar_stock', label: 'Editar registros existentes', desc: 'Modificar cantidades, fechas y compensaciones.', sensible: true },
      { key: 'otorgar_stock', label: 'Otorgar Adicional / Adelanto', desc: 'Aplicar y anular otorgamientos del proveedor.', sensible: true },
      { key: 'solicitar_stock', label: 'Solicitar / Ceder', desc: 'Solicitar más cuota o ceder parte a otro asesor.' },
      { key: 'reasignar_stock', label: 'Reasignar Cuota', desc: 'Mover galones entre asesores sin aprobación.', sensible: true },
      { key: 'anular_stock', label: 'Anular registros', desc: 'Soft-delete de cuotas y BDC con motivo.', sensible: true },
      { key: 'dashboard_stock', label: 'Dashboard de Stock', desc: 'Acceso a los dashboards (ventas y cuotas vs. ventas).' },
      { key: 'dashboard_stock_global', label: 'Dashboard con visión global', desc: 'Ver todas las plantas y asesores (no solo los propios).', sensible: true },
    ],
  },
  {
    modulo: 'Precios, Topes y Cotización',
    icono: '💰',
    permisos: [
      { key: 'mod_precios', label: 'Acceso al módulo Precios', desc: 'Listas de precios, topes y cotizaciones.' },
    ],
  },
  {
    modulo: 'Repositorio Documental',
    icono: '📁',
    permisos: [
      { key: 'mod_repositorio', label: 'Acceso al Repositorio', desc: 'Archivos técnicos y operativos por categoría.' },
    ],
  },
  {
    modulo: 'Catálogos Maestros',
    icono: '⚙️',
    permisos: [
      { key: 'mod_catalogos', label: 'Acceso a Catálogos', desc: 'Proveedores, productos y plantas.', sensible: true },
      { key: 'mod_usuarios', label: 'Administrar Usuarios', desc: 'Crear/editar usuarios y sus permisos.', sensible: true },
    ],
  },
];

// ══════════════════════════════════════════════════════════════════
// 6) PANTALLAS INTERNAS — cada una declara su MÓDULO PADRE.
//    Regla de acceso: superadmin => todo. Para el resto se exige:
//      (a) acceso al módulo padre (rol en ACCESO_LOBBY o permiso mod_*)
//      (b) Y (rol en config.roles  OR  permiso extra config.permiso).
//    Las sub-pantallas de Precintos usan roles=[ADMIN_SISTEMA] para que
//    solo se habiliten vía permiso extra (tu regla de negocio).
// ══════════════════════════════════════════════════════════════════
const PANTALLAS_ACCESO = {
  // ── Tarjetas del lobby ──
  precintos_menu: { modulo: 'PRECINTOS',   roles: ACCESO_LOBBY.PRECINTOS,   permiso: 'mod_precintos' },
  repositorio:    { modulo: 'REPOSITORIO', roles: ACCESO_LOBBY.REPOSITORIO, permiso: 'mod_repositorio' },
  catalogos:      { modulo: 'CATALOGOS',   roles: ACCESO_LOBBY.CATALOGOS,   permiso: 'mod_catalogos' },
  usuarios:       { modulo: 'CATALOGOS',   roles: ACCESO_LOBBY.CATALOGOS,   permiso: 'mod_usuarios' },
  precios_menu:   { modulo: 'PRECIOS',     roles: ACCESO_LOBBY.PRECIOS,     permiso: 'mod_precios' },
  stock_menu:     { modulo: 'STOCK',       roles: ACCESO_LOBBY.STOCK,       permiso: 'mod_stock' },
  'cambiar-password': { roles: [] }, // siempre accesible

  // ── Sub-pantallas de Precintos (solo admin por rol; resto por permiso extra) ──
  lotes:             { modulo: 'PRECINTOS', roles: [ROLES.ADMIN_SISTEMA], permiso: 'lotes' },
  admin:             { modulo: 'PRECINTOS', roles: [ROLES.ADMIN_SISTEMA], permiso: 'viajes' },
  excepciones:       { modulo: 'PRECINTOS', roles: [ROLES.ADMIN_SISTEMA], permiso: 'viajes' },
  precintos:         { modulo: 'PRECINTOS', roles: [ROLES.ADMIN_SISTEMA], permiso: 'precintos' },
  dashboard:         { modulo: 'PRECINTOS', roles: [ROLES.ADMIN_SISTEMA], permiso: 'dashboard' },
  reportes:          { modulo: 'PRECINTOS', roles: [ROLES.ADMIN_SISTEMA], permiso: 'dashboard' },
  visualizar_viajes: { modulo: 'PRECINTOS', roles: [ROLES.ADMIN_SISTEMA], permiso: 'visualizar_viajes' },
  conciliacion:      { modulo: 'PRECINTOS', roles: [ROLES.ADMIN_SISTEMA], permiso: 'conciliacion' },
  proyeccion:        { modulo: 'PRECINTOS', roles: [ROLES.ADMIN_SISTEMA], permiso: 'proyeccion' },
  bitacora:          { modulo: 'PRECINTOS', roles: [ROLES.ADMIN_SISTEMA], permiso: 'bitacora' },
  plantas:           { modulo: 'PRECINTOS', roles: [ROLES.ADMIN_SISTEMA], permiso: 'plantas' },
  respaldos:         { modulo: 'PRECINTOS', roles: [ROLES.ADMIN_SISTEMA], permiso: 'respaldos' },
};

export const PANTALLAS_CON_NAVBAR = [
  'lotes', 'admin', 'excepciones', 'precintos', 'dashboard',
  'reportes', 'visualizar_viajes', 'bitacora', 'conciliacion', 'proyeccion',
  'plantas', 'respaldos',
];

// ══════════════════════════════════════════════════════════════════
// 7) FUNCIONES DE CONTROL (blindadas + cortocircuito superadmin)
// ══════════════════════════════════════════════════════════════════
export const puedeAccederPantalla = (pantalla, rol, permisos = []) => {
  if (!pantalla) return true;
  if (esSuperAdmin(rol)) return true;                 // acceso total, incluso futuro
  const config = PANTALLAS_ACCESO[pantalla];
  if (!config) return false;
  const perms = permisos || [];

  // (a) el módulo padre debe estar habilitado para el rol (o por permiso mod_*)
  if (config.modulo) {
    const listaModulo = ACCESO_LOBBY[config.modulo] || [];
    const tieneModulo =
      listaModulo.includes(rol) ||
      perms.includes('mod_' + config.modulo.toLowerCase());
    if (!tieneModulo) return false;
  }
  // (b) acceso a la pantalla concreta
  if ((config.roles || []).includes(rol)) return true;
  if (config.permiso && perms.includes(config.permiso)) return true;
  return false;
};

export const tienePermiso = (rol, permisos, rolesPermitidos, permisoExtra = '') => {
  if (esSuperAdmin(rol)) return true;
  if ((rolesPermitidos || []).includes(rol)) return true;
  if (permisoExtra && (permisos || []).includes(permisoExtra)) return true;
  return false;
};
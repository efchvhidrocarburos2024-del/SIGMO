// ============================================================
// Centralización de Roles, Permisos y Configuración de Pantallas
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
  JEFE_PROYECTO: 'jefe_proyecto',
  JEFE_PRICING: 'jefe_pricing',
};

export const ACCESO_LOBBY = {
  PRECINTOS: [
    ROLES.ADMIN_SISTEMA, ROLES.ADMIN_PLANTA, ROLES.JEFE_OPERACIONES,
    ROLES.ANALISTA_OPERACIONES, ROLES.AUDITOR,
  ],
  REPOSITORIO: [
    ROLES.ADMIN_SISTEMA, ROLES.ADMIN_PLANTA, ROLES.JEFE_OPERACIONES,
    ROLES.ANALISTA_OPERACIONES, ROLES.ASESOR_COMERCIAL, ROLES.AUDITOR,
  ],
  CATALOGOS: [ROLES.ADMIN_SISTEMA],
  PRECIOS: [
    ROLES.ADMIN_SISTEMA, ROLES.ADMIN_PLANTA, ROLES.JEFE_OPERACIONES,
    ROLES.ANALISTA_OPERACIONES, ROLES.ANALISTA_COMERCIAL, ROLES.JEFE_PRICING,
    ROLES.ASESOR_COMERCIAL, ROLES.AUDITOR,
  ],
  STOCK: [
    ROLES.ADMIN_SISTEMA, ROLES.ADMIN_PLANTA, ROLES.JEFE_OPERACIONES,
    ROLES.ANALISTA_OPERACIONES, ROLES.ASESOR_COMERCIAL, ROLES.ANALISTA_COMERCIAL,
    ROLES.JEFE_COMERCIAL, ROLES.JEFE_PRICING, ROLES.AUDITOR,
  ],
};

export const PERMISOS_PRECINTOS = {
  LOTES: [ROLES.ADMIN_SISTEMA, ROLES.ANALISTA_OPERACIONES, ROLES.JEFE_OPERACIONES, ROLES.JEFE_PROYECTO],
  VIAJES: [ROLES.ADMIN_SISTEMA, ROLES.ADMIN_PLANTA],
  EXCEPCIONES: [ROLES.ADMIN_SISTEMA, ROLES.ADMIN_PLANTA],
  PRECINTOS: [ROLES.ADMIN_SISTEMA, ROLES.ADMIN_PLANTA, ROLES.ANALISTA_OPERACIONES, ROLES.JEFE_OPERACIONES, ROLES.AUDITOR, ROLES.JEFE_PROYECTO],
  DASHBOARD: [ROLES.ADMIN_SISTEMA, ROLES.AUDITOR, ROLES.ANALISTA_OPERACIONES, ROLES.JEFE_OPERACIONES, ROLES.JEFE_PROYECTO, ROLES.ADMIN_PLANTA],
  REPORTES: [ROLES.ADMIN_SISTEMA, ROLES.AUDITOR, ROLES.ANALISTA_OPERACIONES, ROLES.JEFE_OPERACIONES, ROLES.JEFE_PROYECTO, ROLES.ADMIN_PLANTA],
  VISUALIZAR_VIAJES: [ROLES.ADMIN_SISTEMA, ROLES.AUDITOR, ROLES.ANALISTA_OPERACIONES, ROLES.JEFE_OPERACIONES, ROLES.JEFE_PROYECTO, ROLES.ADMIN_PLANTA],
  CONCILIACION: [ROLES.ADMIN_SISTEMA, ROLES.JEFE_PROYECTO, ROLES.ANALISTA_OPERACIONES, ROLES.JEFE_OPERACIONES],
  PROYECCION: [ROLES.ADMIN_SISTEMA, ROLES.JEFE_PROYECTO, ROLES.JEFE_OPERACIONES, ROLES.ANALISTA_OPERACIONES],
  BITACORA: [ROLES.ADMIN_SISTEMA, ROLES.AUDITOR, ROLES.JEFE_OPERACIONES, ROLES.JEFE_PROYECTO],
  PLANTAS: [ROLES.ADMIN_SISTEMA],
  RESPALDOS: [ROLES.ADMIN_SISTEMA],
};

// ============================================================
// CATÁLOGO DE PERMISOS ADICIONALES (para el checklist de edición)
// modelo ADITIVO: se suman al rol, nunca lo restringen
// ============================================================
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
      { key: 'eliminar_precintos', label: 'Eliminar registros de precintos', desc: 'Borrado físico de precintos sin historial. Solo admin por defecto.', sensible: true },
    ],
  },
  {
    modulo: 'Control de Stock',
    icono: '📊',
    permisos: [
      { key: 'mod_stock', label: 'Acceso al módulo Stock', desc: 'Abre la tarjeta y el menú de Control de Stock.' },
      { key: 'consultar_stock', label: 'Consultar y Editar registros', desc: 'Pantalla de consulta, edición y expediente de cuotas/BDC.' },
      { key: 'registrar_stock', label: 'Registrar Cuota / BDC', desc: 'Crear cuotas por planta/asesor y registros BDC.' },
      { key: 'editar_stock', label: 'Editar registros existentes', desc: 'Modificar cantidades, fechas y compensaciones.' },
      { key: 'otorgar_stock', label: 'Otorgar Adicional / Adelanto', desc: 'Aplicar y anular otorgamientos del proveedor.', sensible: true },
      { key: 'solicitar_stock', label: 'Solicitar / Ceder', desc: 'Solicitar más cuota o ceder parte a otro asesor.' },
      { key: 'reasignar_stock', label: 'Reasignar Cuota', desc: 'Mover galones entre asesores sin aprobación.', sensible: true },
      { key: 'anular_stock', label: 'Anular registros', desc: 'Soft-delete de cuotas y BDC con motivo.', sensible: true },
      // ✅ NUEVOS: permisos para los 2 dashboards
      { key: 'dashboard_stock', label: 'Dashboard de Stock', desc: 'Acceso a los 2 dashboards (ventas y cuotas vs. ventas).' },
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

const PANTALLAS_ACCESO = {
  precintos_menu:     { roles: ACCESO_LOBBY.PRECINTOS,   permiso: 'mod_precintos' },
  repositorio:        { roles: ACCESO_LOBBY.REPOSITORIO, permiso: 'mod_repositorio' },
  catalogos:          { roles: ACCESO_LOBBY.CATALOGOS,   permiso: 'mod_catalogos' },
  usuarios:           { roles: ACCESO_LOBBY.CATALOGOS,   permiso: 'mod_usuarios' },
  precios_menu:       { roles: ACCESO_LOBBY.PRECIOS,     permiso: 'mod_precios' },
  stock_menu:         { roles: ACCESO_LOBBY.STOCK,       permiso: 'mod_stock' },
  'cambiar-password': { roles: [] },
  lotes:              { roles: PERMISOS_PRECINTOS.LOTES,             permiso: 'lotes' },
  admin:              { roles: PERMISOS_PRECINTOS.VIAJES,            permiso: 'viajes' },
  excepciones:        { roles: PERMISOS_PRECINTOS.EXCEPCIONES,       permiso: 'viajes' },
  precintos:          { roles: PERMISOS_PRECINTOS.PRECINTOS,         permiso: 'precintos' },
  dashboard:          { roles: PERMISOS_PRECINTOS.DASHBOARD,         permiso: 'dashboard' },
  reportes:           { roles: PERMISOS_PRECINTOS.REPORTES,          permiso: 'dashboard' },
  visualizar_viajes:  { roles: PERMISOS_PRECINTOS.VISUALIZAR_VIAJES, permiso: 'visualizar_viajes' },
  conciliacion:       { roles: PERMISOS_PRECINTOS.CONCILIACION,      permiso: 'conciliacion' },
  proyeccion:         { roles: PERMISOS_PRECINTOS.PROYECCION,        permiso: 'proyeccion' },
  bitacora:           { roles: PERMISOS_PRECINTOS.BITACORA,          permiso: 'bitacora' },
  plantas:            { roles: PERMISOS_PRECINTOS.PLANTAS,           permiso: 'plantas' },
  respaldos:          { roles: PERMISOS_PRECINTOS.RESPALDOS,         permiso: 'respaldos' },
};

export const PANTALLAS_CON_NAVBAR = [
  'lotes', 'admin', 'excepciones', 'precintos', 'dashboard',
  'reportes', 'visualizar_viajes', 'bitacora', 'conciliacion', 'proyeccion',
  'plantas', 'respaldos',
];

// ✅ BLINDAJE DEFENSIVO: una pantalla mal registrada ya no tumbará el módulo
export const puedeAccederPantalla = (pantalla, rol, permisos = []) => {
  if (!pantalla) return true;
  const config = PANTALLAS_ACCESO[pantalla];
  if (!config) return false;
  const roles = config.roles || [];        // ← anti-undefined
  if (roles.length === 0) return true;
  if (roles.includes(rol)) return true;
  if (config.permiso && (permisos || []).includes(config.permiso)) return true;
  return false;
};

// ✅ BLINDAJE DEFENSIVO: protege contra listas de roles faltantes
export const tienePermiso = (rol, permisos, rolesPermitidos, permisoExtra = '') => {
  if ((rolesPermitidos || []).includes(rol)) return true;
  if (permisoExtra && (permisos || []).includes(permisoExtra)) return true;
  return false;
};
// ============================================================
// src/utils/stock.js
// Utilidades compartidas del módulo Control de Stock
//
// Modelo ADITIVO:
//   - El ROL otorga acceso al MÓDULO (tarjeta del lobby).
//   - Los PERMISOS SENSIBLES (editar/otorgar/anular/reasignar/global)
//     se activan SOLO vía permiso extra del usuario (checklist de
//     Gestión de Usuarios).
//   - ADMIN_SISTEMA es superadmin: acceso total por cortocircuito.
//
// Este archivo NO debe eliminar exports existentes: otros módulos
// (TablaRegistros, AvisoAdelantosPendientes, ModalEditarBDC, etc.)
// dependen de ellos.
// ============================================================

import { supabase } from '../supabase'
import { esSuperAdmin, ROLES, ROLES_SOLO_LECTURA } from './permisos'

// ══════════════════════════════════════════════════════════════════
// 1) ROLES CON PERMISOS SENSIBLES DE STOCK (por defecto)
//    Por diseño ADITIVO: solo ADMIN_SISTEMA los tiene por rol.
//    El resto de roles accede a estas acciones ÚNICAMENTE si el
//    usuario tiene el permiso extra correspondiente.
// ══════════════════════════════════════════════════════════════════
export const ROLES_EDICION_STOCK   = [ROLES.ADMIN_SISTEMA]
export const ROLES_OTORGA_STOCK    = [ROLES.ADMIN_SISTEMA]
export const ROLES_ANULA_STOCK     = [ROLES.ADMIN_SISTEMA]
export const ROLES_REASIGNA_STOCK  = [ROLES.ADMIN_SISTEMA]
export const ROLES_DASHBOARD_GLOBAL = [ROLES.ADMIN_SISTEMA, ROLES.ANALISTA_OPERACIONES]

// ══════════════════════════════════════════════════════════════════
// 2) CHECK DE PERMISOS (cortocircuito superadmin)
//    puedeStock(permisosUsuario, rolUsuario, permisoClave, rolesBase)
//    → true si: es ADMIN_SISTEMA, o rol ∈ rolesBase, o permisoClave ∈ permisos
// ══════════════════════════════════════════════════════════════════
export const puedeStock = (permisos, rol, permisoClave = '', rolesBase = []) => {
  if (esSuperAdmin(rol)) return true
  if ((rolesBase || []).includes(rol)) return true
  if (permisoClave && (permisos || []).includes(permisoClave)) return true
  return false
}

// ══════════════════════════════════════════════════════════════════
// 3) HELPERS DE FORMATO
// ══════════════════════════════════════════════════════════════════
export const fmtGLS = (v) => {
  if (v === null || v === undefined) return '0'
  const n = Number(v)
  if (Number.isNaN(n)) return '0'
  return n.toLocaleString('es-PE', { maximumFractionDigits: 0 })
}

export const fmtFecha = (iso) => {
  if (!iso) return '—'
  try {
    const [y, m, d] = String(iso).slice(0, 10).split('-')
    return `${d}/${m}/${y}`
  } catch { return String(iso) }
}

export const fmtFechaCorta = (iso) => {
  if (!iso) return '—'
  try {
    const [y, m, d] = String(iso).slice(0, 10).split('-')
    return `${d}/${m}/${y.slice(2)}`
  } catch { return String(iso) }
}

// ══════════════════════════════════════════════════════════════════
// 4) BADGES DE ESTADO
// ══════════════════════════════════════════════════════════════════
export const badgeEstado = (estado) => {
  const e = (estado || '').toLowerCase()
  if (e.startsWith('cancel')) return { texto: 'Cancelada', bg: '#FEE2E2', color: '#991B1B' }
  if (e.startsWith('venc'))   return { texto: 'Vencida',   bg: '#FEF3C7', color: '#92400E' }
  if (e.startsWith('activ'))  return { texto: 'Activa',    bg: '#DCFCE7', color: '#166534' }
  return { texto: estado || '—', bg: '#F3F4F6', color: '#6b7280' }
}

// ══════════════════════════════════════════════════════════════════
// 5) CÁLCULO DE DISPONIBLE DE CUOTA
//    disponible = cantidad + reasignada + adicional + adelanto
// ══════════════════════════════════════════════════════════════════
export const calcularDisponible = (cuota) => {
  if (!cuota) return 0
  return (
    Number(cuota.cantidad || 0) +
    Number(cuota.cantidad_reasignada || 0) +
    Number(cuota.cantidad_adicional || 0) +
    Number(cuota.cantidad_adelanto || 0)
  )
}

// ══════════════════════════════════════════════════════════════════
// 6) CÁLCULO DE BDO (legacy — usado por ModalEditarBDC.jsx)
//    BDO = BDC × (días_operativos / días_calendario)
//    ⚠️ Fórmula estimada. Confirmar con la regla de negocio real.
// ══════════════════════════════════════════════════════════════════
export const calcularBDO = (bdc, diasOperativos, diasCalendario) => {
  const b = Number(bdc || 0)
  const op = Number(diasOperativos || 0)
  const cal = Number(diasCalendario || 0)
  if (cal === 0 || op === 0) return 0
  return Math.round((b * op) / cal)
}

// ══════════════════════════════════════════════════════════════════
// 7) AJUSTE DE FECHAS POR TIPO DE CUOTA
// ══════════════════════════════════════════════════════════════════
export const ajustarFechasPorTipo = (tipo, inicio, fin) => {
  if (tipo === 'Diaria' && inicio) return { inicio, fin: inicio }
  return { inicio, fin }
}

export const validarRangoFechas = (inicio, fin) => {
  if (!inicio || !fin) return false
  return new Date(inicio) <= new Date(fin)
}

// ══════════════════════════════════════════════════════════════════
// 8) DETECCIÓN DE SOLAPAMIENTO DE PERIODOS
// ══════════════════════════════════════════════════════════════════
export const solapan = (aInicio, aFin, bInicio, bFin) => {
  const a1 = new Date(aInicio), a2 = new Date(aFin)
  const b1 = new Date(bInicio), b2 = new Date(bFin)
  return a1 <= b2 && b1 <= a2
}

// ══════════════════════════════════════════════════════════════════
// 9) DIFF DE CAMPOS (para auditoría de edición)
// ══════════════════════════════════════════════════════════════════
export const diffCampos = (original, nuevo, campos) => {
  const diffs = []
  ;(campos || []).forEach((k) => {
    const a = original?.[k]
    const b = nuevo?.[k]
    if (String(a ?? '') !== String(b ?? '')) {
      diffs.push(`${k}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`)
    }
  })
  return diffs.join(' | ') || 'sin cambios'
}

// ══════════════════════════════════════════════════════════════════
// 10) EXPORTACIÓN CSV
// ══════════════════════════════════════════════════════════════════
export const exportarCSV = (nombre, columnas, filas) => {
  const header = columnas.map((c) => c.label).join(',')
  const rows = (filas || []).map((f) =>
    columnas.map((c) => {
      const v = typeof c.valor === 'function' ? c.valor(f) : f[c.key]
      const s = v === null || v === undefined ? '' : String(v).replace(/"/g, '""')
      return /[",\n;]/.test(s) ? `"${s}"` : s
    }).join(',')
  )
  const csv = '\ufeff' + [header, ...rows].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${nombre}_${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

// ══════════════════════════════════════════════════════════════════
// 11) ADELANTOS PENDIENTES (legacy — usado por AvisoAdelantosPendientes.jsx)
//     Devuelve los movimientos de tipo ADELANTO aún no aplicados.
//     ⚠️ Ajustar estados ('pendiente'/'aprobado') a tu flujo real.
// ══════════════════════════════════════════════════════════════════
export const obtenerAdelantosPendientes = async (idCuota) => {
  if (!idCuota) return []
  try {
    const { data, error } = await supabase
      .from('cuotas_movimientos_proveedor')
      .select('*')
      .eq('id_cuota', idCuota)
      .eq('tipo', 'ADELANTO')
      .neq('estado', 'aplicado')
      .order('created_at', { ascending: false })
    if (error) throw error
    return data || []
  } catch (e) {
    console.error('Error al obtener adelantos pendientes:', e?.message)
    return []
  }
}

// ══════════════════════════════════════════════════════════════════
// 12) ESTILOS UI COMPARTIDOS (inputs, labels, overlays, modales)
// ══════════════════════════════════════════════════════════════════
export const inputS = {
  width: '100%', padding: '9px 12px', borderRadius: '8px',
  border: '1px solid #d1d5db', fontSize: '13px', background: 'white',
  color: 'black', boxSizing: 'border-box'
}

export const labelS = {
  fontSize: '11px', fontWeight: 700, color: '#6b7280',
  display: 'block', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.5px'
}

export const overlayS = {
  position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
  backgroundColor: 'rgba(0,0,0,0.55)', display: 'flex',
  justifyContent: 'center', alignItems: 'center', zIndex: 1000, padding: '20px'
}

export const modalS = {
  backgroundColor: 'white', borderRadius: '12px', width: '90%', maxWidth: '620px',
  maxHeight: '92vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.3)'
}

export const selectStyle = {
  width: '100%', padding: '10px', borderRadius: '8px',
  border: '1px solid #d1d5db', fontSize: '14px',
  backgroundColor: 'white', color: 'black'
}

export const optionStyle = { backgroundColor: 'white', color: 'black' }

// ══════════════════════════════════════════════════════════════════
// 13) ESTILOS DE TABLA (legacy — usados por TablaRegistros.jsx)
// ══════════════════════════════════════════════════════════════════
export const thS = {
  padding: '14px',
  fontSize: '11px',
  fontWeight: 800,
  textTransform: 'uppercase',
  letterSpacing: '0.5px',
  textAlign: 'left',
}

export const tdS = {
  padding: '14px',
  fontSize: '13px',
}
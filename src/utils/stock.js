// src/utils/stock.js — lógica compartida del módulo Control de Stock

export const ROLES_EDICION_STOCK = ['admin_sistema','admin_planta','jefe_operaciones','analista_operaciones','jefe_comercial','analista_comercial']
export const ROLES_OTORGA_STOCK  = ['admin_sistema','jefe_comercial','analista_comercial']
export const ROLES_ANULA_STOCK   = ['admin_sistema','jefe_operaciones','jefe_comercial']
export const ROLES_CONSULTA_STOCK = ['admin_sistema','admin_planta','jefe_operaciones','analista_operaciones','asesor_comercial','analista_comercial','jefe_comercial','jefe_pricing','auditor']

export const puedeStock = (permisos = [], rol, clave, roles) =>
  permisos.includes(clave) || roles.includes(rol)

// ── Fórmula única de disponible ──
export const calcularDisponible = (c) =>
  Number(c?.cantidad || 0) +
  Number(c?.cantidad_reasignada || 0) +
  Number(c?.cantidad_adicional || 0) +
  Number(c?.cantidad_adelanto || 0)

// ── BDO ──
export const calcularBDO = (bdc, diasCal, diasOp) => {
  const b = Number(bdc), dc = Number(diasCal), dop = Number(diasOp)
  if (!b || !dc || !dop || dop <= 0) return 0
  return Math.round(b * (dc / dop) * 100) / 100
}

// ── Fechas según tipo de cuota ──
export const ajustarFechasPorTipo = (tipo, inicio, fin) => {
  if (!inicio) return { inicio, fin }
  const f = new Date(inicio + 'T00:00:00')
  if (tipo === 'Diaria') return { inicio, fin: inicio }
  if (tipo === 'Paquete') {
    const primero = new Date(f.getFullYear(), f.getMonth(), 1)
    const ultimo = new Date(f.getFullYear(), f.getMonth() + 1, 0)
    const iso = (d) => d.toISOString().split('T')[0]
    return { inicio: iso(primero), fin: iso(ultimo) }
  }
  return { inicio, fin }
}

export const validarRangoFechas = (inicio, fin) =>
  !!inicio && !!fin && new Date(fin) >= new Date(inicio)

export const solapan = (aIni, aFin, bIni, bFin) =>
  !!aIni && !!aFin && !!bIni && !!bFin &&
  new Date(aIni) <= new Date(bFin) && new Date(aFin) >= new Date(bIni)

// ── Diff para auditoría ──
export const diffCampos = (antes, despues, campos) => {
  const diff = {}
  campos.forEach((k) => {
    const a = antes?.[k] ?? null
    const b = despues?.[k] ?? null
    if (String(a ?? '') !== String(b ?? '')) diff[k] = { antes: a, despues: b }
  })
  return diff
}

// ── Formatos ──
export const fmtGLS = (n) => new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 }).format(Number(n || 0))
export const fmtFecha = (iso) => (iso ? String(iso).slice(0, 10) : '—')

export const badgeEstado = (estado) => {
  const e = (estado || '').toLowerCase()
  if (e.startsWith('cancel')) return { texto: 'Anulada', bg: '#FEE2E2', color: '#991B1B' }
  if (e.startsWith('venc'))   return { texto: 'Vencida', bg: '#FEF3C7', color: '#92400E' }
  if (e.startsWith('activ'))  return { texto: 'Activa',  bg: '#DCFCE7', color: '#166534' }
  return { texto: estado || '—', bg: '#F3F4F6', color: '#374151' }
}

// ── Adelantos pendientes que cargan a un período ──
export async function obtenerAdelantosPendientes(supabase, idPlanta, inicio, fin) {
  if (!idPlanta || !inicio || !fin) return []
  const { data, error } = await supabase
    .from('cuotas_movimientos_proveedor')
    .select('id, cantidad, referencia_proveedor, periodo_cargo_inicio, periodo_cargo_fin, id_cuota, cuotas:cuota_id ( id_planta )')
    .eq('tipo', 'ADELANTO')
    .eq('estado', 'aplicado')
  if (error || !data) return []
  return data.filter((m) =>
    m.cuotas?.id_planta === idPlanta && solapan(m.periodo_cargo_inicio, m.periodo_cargo_fin, inicio, fin)
  )
}

// ── Exportar CSV ──
export function exportarCSV(nombreArchivo, columnas, filas) {
  const head = columnas.map((c) => `"${c.label}"`).join(',')
  const body = filas.map((f) =>
    columnas.map((c) => `"${String(c.valor ? c.valor(f) : f[c.key] ?? '').replace(/"/g, '""')}"`).join(',')
  ).join('\n')
  const blob = new Blob(['\ufeff' + head + '\n' + body], { type: 'text/csv;charset=utf-8;' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${nombreArchivo}_${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}

// ── Estilos compartidos ──
export const thS = { padding: '12px 14px', textAlign: 'left', fontSize: '12px', fontWeight: 800, letterSpacing: '0.4px', cursor: 'pointer', whiteSpace: 'nowrap', userSelect: 'none' }
export const tdS = { padding: '12px 14px', fontSize: '13px', color: '#374151', whiteSpace: 'nowrap' }
export const inputS = { width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '14px', backgroundColor: 'white', color: 'black', boxSizing: 'border-box' }
export const labelS = { display: 'block', marginBottom: '6px', fontWeight: 700, fontSize: '13px', color: '#374151' }
export const overlayS = { position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000, padding: '20px' }
export const modalS = { backgroundColor: 'white', padding: '28px', borderRadius: '12px', width: '100%', maxWidth: '640px', maxHeight: '92vh', overflowY: 'auto', boxShadow: '0 10px 25px rgba(0,0,0,0.15)' }
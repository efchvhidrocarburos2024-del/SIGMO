import { inputS, labelS } from '../../../utils/stock'

const CHIPS = [
  { id: '', label: 'Todas' },
  { id: 'vigentes', label: 'Vigentes hoy' },
  { id: 'por_vencer', label: 'Por vencer (7d)' },
  { id: 'vencidas', label: 'Vencidas' },
  { id: 'anuladas', label: 'Anuladas' },
]

export default function FiltrosRegistros({ filtros, setFiltros, plantas, proveedores, grupos, estados }) {
  const set = (k, v) => setFiltros((f) => ({ ...f, [k]: v }))
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
  const en7 = new Date(hoy); en7.setDate(en7.getDate() + 7)

  const pasaChip = (f) => {
    const ini = new Date(f.fecha_inicio), fin = new Date(f.fecha_fin)
    const e = (f.estado || '').toLowerCase()
    switch (filtros.chip) {
      case 'vigentes': return ini <= hoy && fin >= hoy && !e.startsWith('cancel')
      case 'por_vencer': return fin >= hoy && fin <= en7 && !e.startsWith('cancel')
      case 'vencidas': return fin < hoy && !e.startsWith('cancel')
      case 'anuladas': return e.startsWith('cancel')
      default: return true
    }
  }

  return (
    <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '10px', padding: '16px', marginBottom: '16px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px' }}>
        <div>
          <label style={labelS}>Planta</label>
          <select style={inputS} value={filtros.planta} onChange={(e) => set('planta', e.target.value)}>
            <option value="">Todas</option>
            {plantas.map((p) => <option key={p.id_planta} value={p.id_planta}>{p.nombre}</option>)}
          </select>
        </div>
        <div>
          <label style={labelS}>Proveedor</label>
          <select style={inputS} value={filtros.proveedor} onChange={(e) => set('proveedor', e.target.value)}>
            <option value="">Todos</option>
            {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </div>
        <div>
          <label style={labelS}>Grupo</label>
          <select style={inputS} value={filtros.grupo} onChange={(e) => set('grupo', e.target.value)}>
            <option value="">Todos</option>
            {grupos.map((g) => <option key={g.id} value={g.id}>{g.nombre}</option>)}
          </select>
        </div>
        <div>
          <label style={labelS}>Estado</label>
          <select style={inputS} value={filtros.estado} onChange={(e) => set('estado', e.target.value)}>
            <option value="">Todos</option>
            {estados.map((e) => <option key={e} value={e}>{e}</option>)}
          </select>
        </div>
        <div>
          <label style={labelS}>Desde</label>
          <input type="date" style={inputS} value={filtros.desde} onChange={(e) => set('desde', e.target.value)} />
        </div>
        <div>
          <label style={labelS}>Hasta</label>
          <input type="date" style={inputS} value={filtros.hasta} onChange={(e) => set('hasta', e.target.value)} />
        </div>
        <div style={{ gridColumn: 'span 2' }}>
          <label style={labelS}>Buscar (producto / asesor / referencia)</label>
          <input style={inputS} placeholder="Escribe para filtrar…" value={filtros.texto} onChange={(e) => set('texto', e.target.value)} />
        </div>
      </div>
      <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
        {CHIPS.map((c) => (
          <button key={c.id} onClick={() => set('chip', c.id)}
            style={{
              padding: '5px 12px', borderRadius: '999px', fontSize: '12px', fontWeight: 700, cursor: 'pointer',
              border: filtros.chip === c.id ? '1px solid #0033A0' : '1px solid #d1d5db',
              background: filtros.chip === c.id ? '#0033A0' : 'white',
              color: filtros.chip === c.id ? 'white' : '#374151',
            }}>{c.label}</button>
        ))}
      </div>
      <span style={{ display: 'none' }}>{pasaChip({})}</span>
    </div>
  )
}

export { CHIPS }
export function aplicarFiltrosCliente(filas, filtros) {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
  const en7 = new Date(hoy); en7.setDate(en7.getDate() + 7)
  const texto = (filtros.texto || '').toLowerCase()
  return filas.filter((f) => {
    const ini = new Date(f.fecha_inicio), fin = new Date(f.fecha_fin)
    const e = (f.estado || '').toLowerCase()
    if (filtros.chip === 'vigentes' && !(ini <= hoy && fin >= hoy && !e.startsWith('cancel'))) return false
    if (filtros.chip === 'por_vencer' && !(fin >= hoy && fin <= en7 && !e.startsWith('cancel'))) return false
    if (filtros.chip === 'vencidas' && !(fin < hoy && !e.startsWith('cancel'))) return false
    if (filtros.chip === 'anuladas' && !e.startsWith('cancel')) return false
    if (texto) {
      const blob = [f.producto_nombre, f.asesor_nombre, f.planta_nombre, f.proveedor_nombre, f.grupo_producto_nombre, f.referencia_proveedor]
        .filter(Boolean).join(' ').toLowerCase()
      if (!blob.includes(texto)) return false
    }
    return true
  })
}
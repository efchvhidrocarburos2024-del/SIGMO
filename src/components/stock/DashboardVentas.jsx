// src/components/stock/DashboardVentas.jsx
import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../supabase'
import toast from 'react-hot-toast'
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts'
import { Card, Boton, Badge } from '../ui'
import { fmtGLS } from '../../utils/stock'

const AZUL = '#0033A0'
const CYAN = '#00AEEF'
const VERDE = '#166534'
const ROJO = '#DC2626'
const AMARILLO = '#D97706'
const MORADO = '#7C3AED'
const COLORES_PRODUCTO = [AZUL, CYAN, AMARILLO, VERDE, MORADO, ROJO, '#0057D8']

const fmtMoneda = (n) => new Intl.NumberFormat('es-PE', {
  style: 'currency', currency: 'PEN', maximumFractionDigits: 0
}).format(Number(n || 0))

const fmtFechaCorta = (iso) => iso ? String(iso).slice(8, 10) + '/' + String(iso).slice(5, 7) : '—'

export default function DashboardVentas({ rol, permisos, onVolver }) {
  const [kpis, setKpis] = useState(null)
  const [porPlanta, setPorPlanta] = useState([])
  const [porProducto, setPorProducto] = useState([])
  const [porAsesor, setPorAsesor] = useState([])
  const [tendencia, setTendencia] = useState([])
  const [detalle, setDetalle] = useState([])
  const [cargando, setCargando] = useState(true)
  const [fecha, setFecha] = useState(new Date().toISOString().slice(0, 10))
  const [filtroPlanta, setFiltroPlanta] = useState('')
  const [filtroAsesor, setFiltroAsesor] = useState('')

  const esAsesor = rol === 'asesor_comercial' && !permisos?.includes('dashboard_stock_global')

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      // KPIs
      const { data: k } = await supabase.rpc('fn_kpis_ventas', { p_fecha: fecha })
      setKpis(k)

      // Base filtrada (RLS ya aplica si es asesor)
      let q = supabase.from('vw_dashboard_ventas').select('*').eq('fecha_dia', fecha)
      if (esAsesor) {
        const { data: u } = await supabase.auth.getUser()
        if (u?.user?.email) q = q.eq('asesor', u.user.email)
      }
      const { data: rows } = await q
      const filas = rows || []

      // Agrupaciones client-side (rápido, <1000 filas)
      const porPlantaMap = {}
      const porProdMap = {}
      const porAsesorMap = {}
      filas.forEach((f) => {
        porPlantaMap[f.planta_codigo] = (porPlantaMap[f.planta_codigo] || 0) + Number(f.galones || 0)
        porProdMap[f.producto] = (porProdMap[f.producto] || 0) + Number(f.galones || 0)
        porAsesorMap[f.asesor] = (porAsesorMap[f.asesor] || 0) + Number(f.galones || 0)
      })
      setPorPlanta(Object.entries(porPlantaMap).map(([k, v]) => ({ planta: k, galones: v }))
        .sort((a, b) => b.galones - a.galones).slice(0, 10))
      setPorProducto(Object.entries(porProdMap).map(([k, v]) => ({ producto: k, galones: v }))
        .sort((a, b) => b.galones - a.galones).slice(0, 6))
      setPorAsesor(Object.entries(porAsesorMap).map(([k, v]) => ({ asesor: k, galones: v }))
        .sort((a, b) => b.galones - a.galones).slice(0, 5))

      // Detalle
      setDetalle(filas.sort((a, b) => b.galones - a.galones).slice(0, 50))

      // Tendencia 30 días
      const desde = new Date(fecha); desde.setDate(desde.getDate() - 30)
      let qT = supabase.from('vw_dashboard_ventas')
        .select('fecha_dia, galones, monto_venta')
        .gte('fecha_dia', desde.toISOString().slice(0, 10))
        .lte('fecha_dia', fecha)
      if (esAsesor) {
        const { data: u } = await supabase.auth.getUser()
        if (u?.user?.email) qT = qT.eq('asesor', u.user.email)
      }
      const { data: t } = await qT.order('fecha_dia')
      const agrupado = {}
      ;(t || []).forEach((r) => {
        agrupado[r.fecha_dia] = (agrupado[r.fecha_dia] || 0) + Number(r.galones || 0)
      })
      setTendencia(Object.entries(agrupado).map(([d, g]) => ({ dia: fmtFechaCorta(d), galones: g }))
        .sort((a, b) => a.dia.localeCompare(b.dia)))
    } catch (e) {
      toast.error('Error: ' + e.message)
    } finally { setCargando(false) }
  }, [fecha, esAsesor])

  useEffect(() => { cargar() }, [cargar])

  const kpiCard = (titulo, valor, sub, color = AZUL) => (
    <Card style={{ padding: '18px', textAlign: 'center', borderTop: `3px solid ${color}` }}>
      <div style={{ fontSize: '11px', fontWeight: 800, color: '#6b7280', letterSpacing: '0.5px' }}>{titulo}</div>
      <div style={{ fontSize: '26px', fontWeight: 900, color, margin: '6px 0' }}>{valor}</div>
      <div style={{ fontSize: '11px', color: '#9ca3af' }}>{sub}</div>
    </Card>
  )

  if (cargando) return <div style={{ padding: 40, textAlign: 'center', color: '#6b7280' }}>Cargando dashboard…</div>

  return (
    <div style={{ maxWidth: '100%', margin: '0 auto' }}>
      {/* Header con filtros */}
      <div style={{ display: 'flex', gap: '12px', marginBottom: '20px', flexWrap: 'wrap', alignItems: 'end' }}>
        <div>
          <label style={{ fontSize: '12px', fontWeight: 700, color: '#374151', display: 'block', marginBottom: '4px' }}>Fecha</label>
          <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)}
            style={{ padding: '8px', borderRadius: '8px', border: '1px solid #d1d5db' }} />
        </div>
        <Boton variante="outline" onClick={cargar}>🔄 Actualizar</Boton>
        <Boton variante="primary" onClick={() => {
          const csv = ['Planta,Asesor,Producto,Galones,Monto,Documento',
            ...detalle.map(d => `${d.planta_codigo},${d.asesor},${d.producto},${d.galones},${d.monto_venta},${d.documento}`)
          ].join('\n')
          const blob = new Blob(['\ufeff' + csv], { type: 'text/csv' })
          const a = document.createElement('a'); a.href = URL.createObjectURL(blob)
          a.download = `ventas_${fecha}.csv`; a.click()
          toast.success('CSV exportado')
        }}>📥 Exportar CSV</Boton>
        {esAsesor && <Badge variante="info">Vista personal (solo tus ventas)</Badge>}
      </div>

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '20px' }}>
        {kpiCard('GALONAJE', fmtGLS(kpis?.galones || 0), 'glones vendidos', AZUL)}
        {kpiCard('MONTO', fmtMoneda(kpis?.monto || 0), 'total facturado', VERDE)}
        {kpiCard('OPERACIONES', kpis?.operaciones || 0, `${kpis?.asesores || 0} asesores`, CYAN)}
        {kpiCard('CLIENTES', kpis?.clientes || 0, `ticket ${fmtMoneda(kpis?.ticket_promedio || 0)}`, MORADO)}
      </div>

      {/* Gráficos 2x2 */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '16px', marginBottom: '20px' }}>
        <Card style={{ padding: '16px' }}>
          <h4 style={{ margin: '0 0 12px', color: AZUL, fontSize: '14px' }}>📈 Tendencia 30 días (galones)</h4>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={tendencia}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis dataKey="dia" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip formatter={(v) => fmtGLS(v)} />
              <Line type="monotone" dataKey="galones" stroke={AZUL} strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </Card>

        <Card style={{ padding: '16px' }}>
          <h4 style={{ margin: '0 0 12px', color: AZUL, fontSize: '14px' }}>🏭 Galonaje por Planta</h4>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={porPlanta} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis type="number" tick={{ fontSize: 10 }} />
              <YAxis type="category" dataKey="planta" tick={{ fontSize: 10 }} width={50} />
              <Tooltip formatter={(v) => fmtGLS(v)} />
              <Bar dataKey="galones" fill={AZUL} radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <Card style={{ padding: '16px' }}>
          <h4 style={{ margin: '0 0 12px', color: AZUL, fontSize: '14px' }}>⛽ Distribución por Producto</h4>
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie data={porProducto} dataKey="galones" nameKey="producto" cx="50%" cy="50%" outerRadius={80} label={(e) => e.producto?.slice(0, 12)}>
                {porProducto.map((_, i) => <Cell key={i} fill={COLORES_PRODUCTO[i % COLORES_PRODUCTO.length]} />)}
              </Pie>
              <Tooltip formatter={(v) => fmtGLS(v)} />
            </PieChart>
          </ResponsiveContainer>
        </Card>

        <Card style={{ padding: '16px' }}>
          <h4 style={{ margin: '0 0 12px', color: AZUL, fontSize: '14px' }}>🏆 Top 5 Asesores</h4>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={porAsesor}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis dataKey="asesor" tick={{ fontSize: 9 }} angle={-20} textAnchor="end" height={50} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip formatter={(v) => fmtGLS(v)} />
              <Bar dataKey="galones" fill={VERDE} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>

      {/* Tabla detalle */}
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '14px 16px', borderBottom: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between' }}>
          <h4 style={{ margin: 0, color: AZUL, fontSize: '14px' }}>📋 Detalle de operaciones ({detalle.length})</h4>
        </div>
        <div style={{ overflowX: 'auto', maxHeight: '400px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
            <thead style={{ position: 'sticky', top: 0, background: AZUL, color: 'white' }}>
              <tr>
                {['Planta', 'Asesor', 'Documento', 'Producto', 'Galones', 'Monto', 'Ticket'].map((h) => (
                  <th key={h} style={{ padding: '10px', textAlign: 'left', fontSize: '11px', fontWeight: 800 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {detalle.map((d, i) => (
                <tr key={i} style={{ borderBottom: '1px solid #f1f5f9', background: i % 2 ? '#fafbfc' : 'white' }}>
                  <td style={{ padding: '8px 10px', fontWeight: 700 }}>{d.planta_codigo}</td>
                  <td style={{ padding: '8px 10px' }}>{d.asesor || '—'}</td>
                  <td style={{ padding: '8px 10px', fontFamily: 'monospace', fontSize: '11px' }}>{d.documento}</td>
                  <td style={{ padding: '8px 10px' }}>{d.producto}</td>
                  <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700, color: AZUL }}>{fmtGLS(d.galones)}</td>
                  <td style={{ padding: '8px 10px', textAlign: 'right' }}>{fmtMoneda(d.monto_venta)}</td>
                  <td style={{ padding: '8px 10px' }}>
                    <Badge variante={d.ticket_size === 'Grande' ? 'success' : d.ticket_size === 'Mediano' ? 'info' : 'secondary'}>
                      {d.ticket_size}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
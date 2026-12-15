// src/components/stock/DashboardCuotas.jsx
import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../supabase'
import toast from 'react-hot-toast'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, ComposedChart, Line, Cell
} from 'recharts'
import { Card, Boton, Badge } from '../ui'
import { fmtGLS } from '../../utils/stock'

const AZUL = '#0033A0'
const CYAN = '#00AEEF'
const VERDE = '#166534'
const ROJO = '#DC2626'
const AMARILLO = '#D97706'
const GRIS = '#6b7280'

const COLOR_RIESGO = {
  en_riesgo: ROJO,
  normal: AMARILLO,
  adelantado: VERDE,
  sin_cuota: GRIS,
}

const LABEL_RIESGO = {
  en_riesgo: '🔴 En riesgo',
  normal: '🟡 Normal',
  adelantado: '🟢 Adelantado',
  sin_cuota: '⚪ Sin cuota',
}

const fmtMoneda = (n) => new Intl.NumberFormat('es-PE', { maximumFractionDigits: 0 }).format(Number(n || 0))

export default function DashboardCuotas({ rol, permisos }) {
  const [kpis, setKpis] = useState(null)
  const [filas, setFilas] = useState([])
  const [cargando, setCargando] = useState(true)
  const [mes, setMes] = useState(new Date().toISOString().slice(0, 7))
  const [filtroTerminal, setFiltroTerminal] = useState('')

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const { data: k } = await supabase.rpc('fn_kpis_cuotas_vs_ventas', { p_mes: mes + '-01' })
      setKpis(k)

      let q = supabase.from('vw_dashboard_cuotas_vs_ventas')
        .select('*')
        .gte('fecha_inicio', mes + '-01')
        .lt('fecha_inicio', new Date(mes + '-01T00:00:00').setMonth(new Date(mes + '-01T00:00:00').getMonth() + 1) &&
          new Date(new Date(mes + '-01T00:00:00').setMonth(new Date(mes + '-01T00:00:00').getMonth() + 1)).toISOString().slice(0, 10))
      if (filtroTerminal) q = q.eq('terminal_codigo', filtroTerminal)
      const { data, error } = await q
      if (error) throw error
      setFilas(data || [])
    } catch (e) {
      toast.error('Error: ' + e.message)
    } finally { setCargando(false) }
  }, [mes, filtroTerminal])

  useEffect(() => { cargar() }, [cargar])

  // Agrupar por terminal para gráfico
  const porTerminal = {}
  filas.forEach((f) => {
    porTerminal[f.terminal] = porTerminal[f.terminal] || { terminal: f.terminal, cuota: 0, venta: 0 }
    porTerminal[f.terminal].cuota += Number(f.cuota_total || 0)
    porTerminal[f.terminal].venta += Number(f.venta_total || 0)
  })
  const datosGrafico = Object.values(porTerminal).map((t) => ({
    ...t,
    restante: t.cuota - t.venta,
    pct: t.cuota > 0 ? Math.round((t.venta / t.cuota) * 100) : 0,
  })).sort((a, b) => b.cuota - a.cuota)

  const kpiCard = (titulo, valor, sub, color) => (
    <Card style={{ padding: '18px', textAlign: 'center', borderTop: `3px solid ${color}` }}>
      <div style={{ fontSize: '11px', fontWeight: 800, color: GRIS, letterSpacing: '0.5px' }}>{titulo}</div>
      <div style={{ fontSize: '26px', fontWeight: 900, color, margin: '6px 0' }}>{valor}</div>
      <div style={{ fontSize: '11px', color: '#9ca3af' }}>{sub}</div>
    </Card>
  )

  if (cargando) return <div style={{ padding: 40, textAlign: 'center', color: GRIS }}>Cargando…</div>

  return (
    <div style={{ maxWidth: '100%', margin: '0 auto' }}>
      {/* Filtros */}
      <div style={{ display: 'flex', gap: '12px', marginBottom: '20px', flexWrap: 'wrap', alignItems: 'end' }}>
        <div>
          <label style={{ fontSize: '12px', fontWeight: 700, color: '#374151', display: 'block', marginBottom: '4px' }}>Mes</label>
          <input type="month" value={mes} onChange={(e) => setMes(e.target.value)}
            style={{ padding: '8px', borderRadius: '8px', border: '1px solid #d1d5db' }} />
        </div>
        <div>
          <label style={{ fontSize: '12px', fontWeight: 700, color: '#374151', display: 'block', marginBottom: '4px' }}>Terminal</label>
          <select value={filtroTerminal} onChange={(e) => setFiltroTerminal(e.target.value)}
            style={{ padding: '8px', borderRadius: '8px', border: '1px solid #d1d5db' }}>
            <option value="">Todos</option>
            {[...new Set(filas.map((f) => f.terminal_codigo))].map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
        <Boton variante="outline" onClick={cargar}>🔄 Actualizar</Boton>
        <Boton variante="primary" onClick={() => {
          const csv = ['Terminal,Producto,Cuota,Venta,Restante,%Avance,Estado',
            ...filas.map(f => `${f.terminal},${f.producto},${f.cuota_total},${f.venta_total},${f.stock_restante},${f.pct_avance},${f.estado_riesgo}`)
          ].join('\n')
          const blob = new Blob(['\ufeff' + csv], { type: 'text/csv' })
          const a = document.createElement('a'); a.href = URL.createObjectURL(blob)
          a.download = `cuotas_vs_ventas_${mes}.csv`; a.click()
          toast.success('CSV exportado')
        }}>📥 Exportar CSV</Boton>
      </div>

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '20px' }}>
        {kpiCard('CUOTA TOTAL', fmtGLS(kpis?.cuota_total || 0), `${kpis?.terminales || 0} terminales`, AZUL)}
        {kpiCard('VENTA TOTAL', fmtGLS(kpis?.venta_total || 0), 'facturado', VERDE)}
        {kpiCard('STOCK RESTANTE', fmtGLS(kpis?.stock_restante || 0), 'disponible', CYAN)}
        {kpiCard('% AVANCE', (kpis?.pct_avance || 0) + '%', `${kpis?.en_riesgo || 0} en riesgo`,
          (kpis?.pct_avance || 0) < 40 ? ROJO : (kpis?.pct_avance || 0) < 80 ? AMARILLO : VERDE)}
      </div>

      {/* Gráfico Cuota vs Venta */}
      <Card style={{ padding: '16px', marginBottom: '20px' }}>
        <h4 style={{ margin: '0 0 12px', color: AZUL, fontSize: '14px' }}>📊 Cuota vs. Venta por Terminal</h4>
        <ResponsiveContainer width="100%" height={280}>
          <ComposedChart data={datosGrafico}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
            <XAxis dataKey="terminal" tick={{ fontSize: 11 }} angle={-15} textAnchor="end" height={60} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip formatter={(v, n) => n === 'pct' ? v + '%' : fmtGLS(v)} />
            <Legend />
            <Bar dataKey="cuota" name="Cuota" fill="#dbeafe" radius={[4, 4, 0, 0]} />
            <Bar dataKey="venta" name="Venta" fill={AZUL} radius={[4, 4, 0, 0]} />
            <Line type="monotone" dataKey="pct" name="% Avance" stroke={ROJO} strokeWidth={2} yAxisId={0} hide />
          </ComposedChart>
        </ResponsiveContainer>
      </Card>

      {/* Tabla con semáforo */}
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '14px 16px', borderBottom: '1px solid #e5e7eb' }}>
          <h4 style={{ margin: 0, color: AZUL, fontSize: '14px' }}>📋 Cuotas vs. Ventas ({filas.length})</h4>
        </div>
        <div style={{ overflowX: 'auto', maxHeight: '500px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
            <thead style={{ position: 'sticky', top: 0, background: AZUL, color: 'white' }}>
              <tr>
                {['Terminal', 'Producto', 'Período', 'Cuota', 'Venta', 'Restante', '% Avance', 'Estado'].map((h) => (
                  <th key={h} style={{ padding: '10px', textAlign: 'left', fontSize: '11px', fontWeight: 800 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filas.map((f, i) => (
                <tr key={i} style={{ borderBottom: '1px solid #f1f5f9', background: i % 2 ? '#fafbfc' : 'white' }}>
                  <td style={{ padding: '8px 10px', fontWeight: 700 }}>{f.terminal}</td>
                  <td style={{ padding: '8px 10px' }}>{f.producto}</td>
                  <td style={{ padding: '8px 10px', fontSize: '11px', color: GRIS }}>
                    {String(f.fecha_inicio).slice(0, 10)} → {String(f.fecha_fin).slice(0, 10)}
                  </td>
                  <td style={{ padding: '8px 10px', textAlign: 'right' }}>{fmtGLS(f.cuota_total)}</td>
                  <td style={{ padding: '8px 10px', textAlign: 'right', color: VERDE, fontWeight: 700 }}>{fmtGLS(f.venta_total)}</td>
                  <td style={{ padding: '8px 10px', textAlign: 'right', color: AZUL, fontWeight: 700 }}>{fmtGLS(f.stock_restante)}</td>
                  <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <div style={{ flex: 1, height: '6px', background: '#e5e7eb', borderRadius: '3px', overflow: 'hidden', minWidth: '50px' }}>
                        <div style={{ height: '100%', width: Math.min(100, f.pct_avance || 0) + '%', background: COLOR_RIESGO[f.estado_riesgo] || GRIS }} />
                      </div>
                      <span style={{ fontWeight: 800, color: COLOR_RIESGO[f.estado_riesgo] || GRIS, fontSize: '11px', minWidth: '35px' }}>
                        {f.pct_avance || 0}%
                      </span>
                    </div>
                  </td>
                  <td style={{ padding: '8px 10px' }}>
                    <span style={{
                      background: (COLOR_RIESGO[f.estado_riesgo] || GRIS) + '22',
                      color: COLOR_RIESGO[f.estado_riesgo] || GRIS,
                      padding: '3px 8px', borderRadius: '999px', fontSize: '10px', fontWeight: 800
                    }}>
                      {LABEL_RIESGO[f.estado_riesgo] || f.estado_riesgo}
                    </span>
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
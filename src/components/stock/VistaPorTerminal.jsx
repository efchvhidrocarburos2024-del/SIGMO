// src/components/stock/VistaPorTerminal.jsx
import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../supabase'
import toast from 'react-hot-toast'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts'
import { Card, Boton } from '../ui'
import { fmtGLS } from '../../utils/stock'

const AZUL = '#0033A0', CYAN = '#00AEEF', VERDE = '#166534'
const ROJO = '#DC2626', AMARILLO = '#D97706', GRIS = '#6b7280'

const fmtFecha = (d) => { if (!d) return ''; const [y,m,dd]=String(d).slice(0,10).split('-'); return `${dd}/${m}/${y}` }
const barColor = (p) => p >= 80 ? VERDE : p >= 40 ? AMARILLO : ROJO

export default function VistaPorTerminal({ rol, permisos }) {
  const [filas, setFilas] = useState([])
  const [cargando, setCargando] = useState(true)
  const hoy = new Date().toISOString().slice(0,10)
  const [desde, setDesde] = useState(hoy.slice(0,8) + '01')
  const [hasta, setHasta] = useState(hoy)
  const [filtroTerminal, setFiltroTerminal] = useState('')
  const [filtroProveedor, setFiltroProveedor] = useState('')

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      let q = supabase.from('vw_dashboard_cuotas_vs_ventas').select('*')
        .gte('fecha_inicio', desde).lte('fecha_inicio', hasta)
      if (filtroTerminal) q = q.eq('terminal_codigo', filtroTerminal)
      const { data, error } = await q
      if (error) throw error
      setFilas(data || [])
    } catch (e) { toast.error('Error: ' + e.message) }
    finally { setCargando(false) }
  }, [desde, hasta, filtroTerminal])

  useEffect(() => { cargar() }, [cargar])

  // KPIs calculados desde las filas (responden a TODOS los filtros)
  const totales = filas.reduce((a, f) => ({
    cuota: a.cuota + Number(f.cuota_total || 0),
    venta: a.venta + Number(f.venta_total || 0),
    restante: a.restante + Number(f.stock_restante || 0),
    riesgo: a.riesgo + (f.estado_riesgo === 'en_riesgo' ? 1 : 0),
  }), { cuota:0, venta:0, restante:0, riesgo:0 })
  const pctGlobal = totales.cuota > 0 ? Math.round((totales.venta / totales.cuota) * 100) : 0
  const terminales = [...new Set(filas.map(f => f.terminal))].length

  // Gráfico por terminal
  const porTerminal = {}
  filas.forEach(f => {
    porTerminal[f.terminal] = porTerminal[f.terminal] || { terminal: f.terminal, cuota: 0, venta: 0 }
    porTerminal[f.terminal].cuota += Number(f.cuota_total || 0)
    porTerminal[f.terminal].venta += Number(f.venta_total || 0)
  })
  const datosGrafico = Object.values(porTerminal).sort((a,b) => b.cuota - a.cuota)

  const kpiCard = (t, v, sub, color) => (
    <Card style={{ padding: '18px', textAlign: 'center', borderTop: `3px solid ${color}` }}>
      <div style={{ fontSize: '11px', fontWeight: 800, color: GRIS, letterSpacing: '0.5px' }}>{t}</div>
      <div style={{ fontSize: '26px', fontWeight: 900, color, margin: '6px 0' }}>{v}</div>
      <div style={{ fontSize: '11px', color: '#9ca3af' }}>{sub}</div>
    </Card>
  )

  if (cargando) return <div style={{ padding: 40, textAlign: 'center', color: GRIS }}>Cargando…</div>

  return (
    <div>
      {/* Filtros */}
      <Card style={{ padding: '16px', marginBottom: '20px' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'end' }}>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700, color: '#374151', display: 'block', marginBottom: '4px' }}>Desde</label>
            <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)}
              style={{ padding: '8px', borderRadius: '8px', border: '1px solid #d1d5db' }} />
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700, color: '#374151', display: 'block', marginBottom: '4px' }}>Hasta</label>
            <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)}
              style={{ padding: '8px', borderRadius: '8px', border: '1px solid #d1d5db' }} />
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700, color: '#374151', display: 'block', marginBottom: '4px' }}>Terminal</label>
            <select value={filtroTerminal} onChange={(e) => setFiltroTerminal(e.target.value)}
              style={{ padding: '8px', borderRadius: '8px', border: '1px solid #d1d5db' }}>
              <option value="">Todos</option>
              {[...new Set(filas.map(f => f.terminal_codigo))].map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700, color: '#374151', display: 'block', marginBottom: '4px' }}>Proveedor</label>
            <select value={filtroProveedor} onChange={(e) => setFiltroProveedor(e.target.value)}
              style={{ padding: '8px', borderRadius: '8px', border: '1px solid #d1d5db' }}>
              <option value="">Todos</option>
              <option value="RELAPASA">RELAPASA</option>
              <option value="MARATHON">MARATHON</option>
              <option value="VALERO">VALERO</option>
            </select>
          </div>
          <Boton variante="outline" onClick={cargar}>🔄 Actualizar</Boton>
          <Boton variante="primary" onClick={() => {
            const csv = ['Terminal,Producto,Cuota,Venta,Restante,%Avance',
              ...filas.map(f => `${f.terminal},${f.producto},${f.cuota_total},${f.venta_total},${f.stock_restante},${f.pct_avance}`)
            ].join('\n')
            const blob = new Blob(['\ufeff' + csv], { type: 'text/csv' })
            const a = document.createElement('a'); a.href = URL.createObjectURL(blob)
            a.download = `cuotas_vs_ventas_${desde}_${hasta}.csv`; a.click()
            toast.success('CSV exportado')
          }}>📥 Exportar CSV</Boton>
        </div>
      </Card>

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '20px' }}>
        {kpiCard('CUOTA TOTAL', fmtGLS(totales.cuota), `${terminales} terminales`, AZUL)}
        {kpiCard('VENTA TOTAL', fmtGLS(totales.venta), 'facturado', VERDE)}
        {kpiCard('STOCK RESTANTE', fmtGLS(totales.restante), 'disponible', CYAN)}
        {kpiCard('% AVANCE', pctGlobal + '%', `${totales.riesgo} en riesgo`, barColor(pctGlobal))}
      </div>

      {/* Tabla: sin (6), sin Período, sin Estado */}
      <Card style={{ padding: 0, overflow: 'hidden', marginBottom: '20px' }}>
        <div style={{ padding: '14px 16px', borderBottom: '1px solid #e5e7eb' }}>
          <h4 style={{ margin: 0, color: AZUL, fontSize: '15px' }}>📋 Cuotas vs. Ventas</h4>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
            <thead style={{ background: AZUL, color: 'white' }}>
              <tr>
                {['Terminal','Producto','Cuota','Venta','Restante','% Avance'].map(h => (
                  <th key={h} style={{ padding: '10px', textAlign: h === 'Terminal' || h === 'Producto' ? 'left' : 'right', fontSize: '11px', fontWeight: 800 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filas.map((f, i) => (
                <tr key={i} style={{ borderBottom: '1px solid #f1f5f9', background: i % 2 ? '#fafbfc' : 'white' }}>
                  <td style={{ padding: '8px 10px', fontWeight: 700 }}>{f.terminal}</td>
                  <td style={{ padding: '8px 10px' }}>{f.producto}</td>
                  <td style={{ padding: '8px 10px', textAlign: 'right' }}>{fmtGLS(f.cuota_total)}</td>
                  <td style={{ padding: '8px 10px', textAlign: 'right', color: VERDE, fontWeight: 700 }}>{fmtGLS(f.venta_total)}</td>
                  <td style={{ padding: '8px 10px', textAlign: 'right', color: AZUL, fontWeight: 700 }}>{fmtGLS(f.stock_restante)}</td>
                  <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'flex-end' }}>
                      <div style={{ height: '6px', width: '60px', background: '#e5e7eb', borderRadius: '3px', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: Math.min(100, f.pct_avance || 0) + '%', background: barColor(f.pct_avance || 0) }} />
                      </div>
                      <span style={{ fontWeight: 800, color: barColor(f.pct_avance || 0), fontSize: '11px' }}>{f.pct_avance || 0}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Gráfico al final */}
      <Card style={{ padding: '16px' }}>
        <h4 style={{ margin: '0 0 12px', color: AZUL, fontSize: '14px' }}>📊 Cuota vs. Venta por Terminal</h4>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={datosGrafico}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
            <XAxis dataKey="terminal" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip formatter={(v) => fmtGLS(v)} />
            <Legend />
            <Bar dataKey="cuota" name="Cuota" fill="#dbeafe" radius={[4,4,0,0]} />
            <Bar dataKey="venta" name="Venta" fill={AZUL} radius={[4,4,0,0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>
    </div>
  )
}
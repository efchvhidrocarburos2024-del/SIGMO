// src/components/stock/VistaPorAsesor.jsx
import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../supabase'
import toast from 'react-hot-toast'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts'
import { Card, Boton } from '../ui'
import { fmtGLS } from '../../utils/stock'
import React from 'react'

const AZUL = '#0033A0', CYAN = '#00AEEF', VERDE = '#166534'
const ROJO = '#DC2626', AMARILLO = '#D97706', GRIS = '#6b7280'

const PRODUCTOS = [
  { codigo: 'PREMIUM', label: 'GASOLINA PREMIUM' },
  { codigo: 'REGULAR', label: 'GASOLINA REGULAR' },
  { codigo: 'DIESEL', label: 'DIESEL' },
]

const fmtFecha = (d) => { if (!d) return ''; const [y,m,dd]=String(d).slice(0,10).split('-'); return `${dd}/${m}/${y}` }
const barColor = (p) => p >= 80 ? VERDE : p >= 40 ? AMARILLO : ROJO

export default function VistaPorAsesor({ rol, permisos }) {
  const [filas, setFilas] = useState([])
  const [cargando, setCargando] = useState(true)
  const hoy = new Date().toISOString().slice(0,10)
  const [desde, setDesde] = useState(hoy)
  const [hasta, setHasta] = useState(hoy)
  const [filtroAsesor, setFiltroAsesor] = useState('')
  const [filtroTerminal, setFiltroTerminal] = useState('')
  const [filtroProveedor, setFiltroProveedor] = useState('')

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      let q = supabase.from('vw_dashboard_cuotas_asesor').select('*')
        .gte('fecha_inicio', desde).lte('fecha_inicio', hasta)
      if (filtroAsesor) q = q.eq('asesor_nombre', filtroAsesor)
      if (filtroTerminal) q = q.eq('terminal_codigo', filtroTerminal)
      if (filtroProveedor) q = q.eq('proveedor_nombre', filtroProveedor)
      const { data, error } = await q
      if (error) throw error
      setFilas(data || [])
    } catch (e) { toast.error('Error: ' + e.message) }
    finally { setCargando(false) }
  }, [desde, hasta, filtroAsesor, filtroTerminal, filtroProveedor])

  useEffect(() => { cargar() }, [cargar])

  // KPIs
  const totales = filas.reduce((a, f) => ({
    cuota: a.cuota + Number(f.cuota || 0),
    venta: a.venta + Number(f.venta || 0),
    saldo: a.saldo + Number(f.saldo || 0),
  }), { cuota:0, venta:0, saldo:0 })
  const pctGlobal = totales.cuota > 0 ? Math.round((totales.venta / totales.cuota) * 100) : 0

  // Opciones de filtros
  const asesores = [...new Set(filas.map(f => f.asesor_nombre))].sort()
  const terminales = [...new Set(filas.map(f => f.terminal_codigo))].sort()
  const proveedores = [...new Set(filas.map(f => f.proveedor_nombre))].sort()

  // Agrupar: Terminal → Proveedor → Asesor → Producto
  const agrupado = {}
  filas.forEach(f => {
    const k = `${f.terminal_codigo}|${f.proveedor_nombre}`
    if (!agrupado[k]) agrupado[k] = { terminal: f.terminal, proveedor: f.proveedor_nombre, asesores: {} }
    if (!agrupado[k].asesores[f.asesor_nombre]) agrupado[k].asesores[f.asesor_nombre] = {}
    agrupado[k].asesores[f.asesor_nombre][f.producto_codigo] = f
  })

  // Gráfico avance por producto
  const porProd = {}
  filas.forEach(f => {
    porProd[f.producto_codigo] = porProd[f.producto_codigo] || { producto: f.producto_codigo, venta: 0, saldo: 0 }
    porProd[f.producto_codigo].venta += Number(f.venta || 0)
    porProd[f.producto_codigo].saldo += Number(f.saldo || 0)
  })
  const chartData = Object.values(porProd).map(d => {
    const t = d.venta + d.saldo
    return { producto: d.producto, 'Venta %': t ? Math.round(d.venta / t * 100) : 0, 'Saldo %': t ? Math.round(d.saldo / t * 100) : 0 }
  })

  const kpiCard = (t, v, sub, color) => (
    <Card style={{ padding: '18px', textAlign: 'center', borderTop: `3px solid ${color}` }}>
      <div style={{ fontSize: '11px', fontWeight: 800, color: GRIS, letterSpacing: '0.5px' }}>{t}</div>
      <div style={{ fontSize: '26px', fontWeight: 900, color, margin: '6px 0' }}>{v}</div>
      <div style={{ fontSize: '11px', color: '#9ca3af' }}>{sub}</div>
    </Card>
  )

  const celda = (f) => {
    if (!f) return <td style={{ padding: '6px 8px', textAlign: 'right', color: '#d1d5db' }}>—</td>
    const p = Number(f.pct_avance || 0)
    return (
      <>
        <td style={{ padding: '6px 8px', textAlign: 'right' }}>{fmtGLS(f.cuota)}</td>
        <td style={{ padding: '6px 8px', textAlign: 'right', color: VERDE, fontWeight: 700 }}>{fmtGLS(f.venta)}</td>
        <td style={{ padding: '6px 8px', textAlign: 'right', color: AZUL, fontWeight: 700 }}>{fmtGLS(f.saldo)}</td>
        <td style={{ padding: '6px 8px', textAlign: 'right' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', justifyContent: 'flex-end' }}>
            <div style={{ height: '5px', width: '34px', background: '#e5e7eb', borderRadius: '3px', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: Math.min(100, p) + '%', background: barColor(p) }} />
            </div>
            <span style={{ fontWeight: 800, color: barColor(p), fontSize: '10px' }}>{p}%</span>
          </div>
        </td>
      </>
    )
  }

  if (cargando) return <div style={{ padding: 40, textAlign: 'center', color: GRIS }}>Cargando…</div>

  return (
    <div>
      {/* Filtros */}
      <Card style={{ padding: '16px', marginBottom: '20px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px', alignItems: 'end' }}>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700, color: '#374151', display: 'block', marginBottom: '4px' }}>👤 Asesor</label>
            <select value={filtroAsesor} onChange={(e) => setFiltroAsesor(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #d1d5db' }}>
              <option value="">Todos</option>
              {asesores.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700, color: '#374151', display: 'block', marginBottom: '4px' }}>Desde</label>
            <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #d1d5db' }} />
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700, color: '#374151', display: 'block', marginBottom: '4px' }}>Hasta</label>
            <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #d1d5db' }} />
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700, color: '#374151', display: 'block', marginBottom: '4px' }}>🏭 Terminal</label>
            <select value={filtroTerminal} onChange={(e) => setFiltroTerminal(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #d1d5db' }}>
              <option value="">Todos</option>
              {terminales.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700, color: '#374151', display: 'block', marginBottom: '4px' }}>🏢 Proveedor</label>
            <select value={filtroProveedor} onChange={(e) => setFiltroProveedor(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #d1d5db' }}>
              <option value="">Todos</option>
              {proveedores.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <Boton variante="outline" onClick={cargar}>🔄</Boton>
            <Boton variante="primary" onClick={() => {
              const csv = ['Terminal,Proveedor,Asesor,Producto,Cuota,Venta,Saldo,%Avance',
                ...filas.map(f => `${f.terminal},${f.proveedor_nombre},${f.asesor_nombre},${f.producto_nombre},${f.cuota},${f.venta},${f.saldo},${f.pct_avance}`)
              ].join('\n')
              const blob = new Blob(['\ufeff' + csv], { type: 'text/csv' })
              const a = document.createElement('a'); a.href = URL.createObjectURL(blob)
              a.download = `cuotas_asesor_${desde}_${hasta}.csv`; a.click()
              toast.success('CSV exportado')
            }}>📥 CSV</Boton>
          </div>
        </div>
      </Card>

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '20px' }}>
        {kpiCard('CUOTA TOTAL', fmtGLS(totales.cuota), `${asesores.length} asesores`, AZUL)}
        {kpiCard('VENTA TOTAL', fmtGLS(totales.venta), 'facturado', VERDE)}
        {kpiCard('STOCK RESTANTE', fmtGLS(totales.saldo), 'disponible', CYAN)}
        {kpiCard('% AVANCE', pctGlobal + '%', 'cumplimiento', barColor(pctGlobal))}
      </div>

      {/* Tabla con columnas anidadas */}
      <Card style={{ padding: 0, overflow: 'hidden', marginBottom: '20px' }}>
        <div style={{ padding: '14px 16px', borderBottom: '1px solid #e5e7eb' }}>
          <h4 style={{ margin: 0, color: AZUL, fontSize: '15px' }}>📋 Detalle de Cuotas vs. Ventas por Asesor</h4>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
            <thead>
              <tr style={{ background: AZUL, color: 'white' }}>
                <th rowSpan={2} style={{ padding: '8px', textAlign: 'left', fontSize: '10px', fontWeight: 800, borderRight: '1px solid rgba(255,255,255,0.2)' }}>Terminal</th>
                <th rowSpan={2} style={{ padding: '8px', textAlign: 'left', fontSize: '10px', fontWeight: 800, borderRight: '1px solid rgba(255,255,255,0.2)' }}>Asesor</th>
                {PRODUCTOS.map(p => (
                  <th key={p.codigo} colSpan={4} style={{ padding: '8px', textAlign: 'center', fontSize: '10px', fontWeight: 800, borderRight: '1px solid rgba(255,255,255,0.2)' }}>{p.label}</th>
                ))}
              </tr>
              <tr style={{ background: '#1e40af', color: 'white' }}>
                {PRODUCTOS.map(p => (
                  <React.Fragment key={p.codigo}>
                    {['Cuota','Venta','Saldo','%'].map(h => <th key={`${p.codigo}-${h}`} style={{ padding: '6px 8px', textAlign: 'right', fontSize: '9px', fontWeight: 700 }}>{h}</th>)}
                  </React.Fragment>
                ))}
              </tr>
            </thead>
            <tbody>
              {Object.entries(agrupado).map(([key, g]) => {
                const lista = Object.entries(g.asesores)
                return lista.map(([asesor, prods], idx) => (
                  <tr key={`${key}-${asesor}`} style={{ borderBottom: '1px solid #f1f5f9', background: idx % 2 ? '#fafbfc' : 'white' }}>
                    {idx === 0 && (
                      <td rowSpan={lista.length} style={{ padding: '8px', fontWeight: 800, verticalAlign: 'top', borderRight: '1px solid #e5e7eb' }}>📍 {g.terminal}</td>
                    )}
                    <td style={{ padding: '8px', fontWeight: 700, borderRight: '1px solid #e5e7eb' }}>{asesor}</td>
                    {PRODUCTOS.map(p => <React.Fragment key={p.codigo}>{celda(prods[p.codigo])}</React.Fragment>)}
                  </tr>
                ))
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Historial + Gráfico */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '16px' }}>
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '14px 16px', borderBottom: '1px solid #e5e7eb' }}>
            <h4 style={{ margin: 0, color: AZUL, fontSize: '14px' }}>📚 Historial de Asignación</h4>
          </div>
          <div style={{ overflowX: 'auto', maxHeight: '300px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
              <thead style={{ position: 'sticky', top: 0, background: AZUL, color: 'white' }}>
                <tr>{['Terminal','Proveedor','Producto','Tipo','Inicio','Fin'].map(h => <th key={h} style={{ padding: '8px', textAlign: 'left', fontSize: '10px', fontWeight: 800 }}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {filas.slice(0, 25).map((f, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid #f1f5f9', background: i % 2 ? '#fafbfc' : 'white' }}>
                    <td style={{ padding: '6px 8px' }}>{f.terminal}</td>
                    <td style={{ padding: '6px 8px' }}>{f.proveedor_nombre}</td>
                    <td style={{ padding: '6px 8px' }}>{f.producto_nombre}</td>
                    <td style={{ padding: '6px 8px' }}>{f.tipo_cuota || '—'}</td>
                    <td style={{ padding: '6px 8px' }}>{fmtFecha(f.fecha_inicio)}</td>
                    <td style={{ padding: '6px 8px' }}>{fmtFecha(f.fecha_fin)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card style={{ padding: '16px' }}>
          <h4 style={{ margin: '0 0 12px', color: AZUL, fontSize: '14px' }}>📊 Avance de Ventas y Saldo % por Producto</h4>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis dataKey="producto" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} domain={[0, 100]} />
              <Tooltip formatter={(v) => v + '%'} />
              <Legend />
              <Bar dataKey="Venta %" stackId="a" fill={AZUL} />
              <Bar dataKey="Saldo %" stackId="a" fill={CYAN} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>
    </div>
  )
}
// src/components/stock/VistaPorAsesor.jsx
import React, { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../supabase'
import toast from 'react-hot-toast'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts'
import { Card, Boton } from '../ui'
import { fmtGLS } from '../../utils/stock'

const AZUL = '#0033A0'
const AZUL_MEDIO = '#0057D8'
const CYAN = '#00AEEF'
const VERDE = '#166534'
const ROJO = '#DC2626'
const AMARILLO = '#D97706'
const GRIS = '#6b7280'

// ✅ Columnas anidadas: usa producto_codigo (grupo) para agrupar
const PRODUCTOS = [
  { codigo: 'PREMIUM', label: 'PREMIUM' },
  { codigo: 'REGULAR', label: 'REGULAR' },
  { codigo: 'DIESEL', label: 'DIESEL' },
]

const fmtFecha = (d) => {
  if (!d) return '—'
  const [y, m, dd] = String(d).slice(0, 10).split('-')
  return `${dd}/${m}/${y}`
}

const barColor = (p) => {
  if (p >= 80) return VERDE
  if (p >= 40) return AMARILLO
  return ROJO
}

export default function VistaPorAsesor({ rol, permisos }) {
  const [filas, setFilas] = useState([])
  const [kpis, setKpis] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [expandidos, setExpandidos] = useState({})

  const hoy = new Date().toISOString().slice(0, 10)
  const [desde, setDesde] = useState(hoy)
  const [hasta, setHasta] = useState(hoy)
  const [filtroAsesor, setFiltroAsesor] = useState('')
  const [filtroTerminal, setFiltroTerminal] = useState('')
  const [filtroProveedor, setFiltroProveedor] = useState('')
  const [filtroProducto, setFiltroProducto] = useState('')
  const [filtroTipoCuota, setFiltroTipoCuota] = useState('')

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      // KPIs
      const { data: k } = await supabase.rpc('fn_kpis_cuotas_asesor', {
        p_mes: desde,
        p_asesor: filtroAsesor || null,
        p_terminal: filtroTerminal || null
      })
      setKpis(k)

      // Datos
      let q = supabase
        .from('vw_dashboard_cuotas_asesor')
        .select('*')
        .gte('fecha_inicio', desde)
        .lte('fecha_inicio', hasta)

      if (filtroAsesor) q = q.eq('asesor_nombre', filtroAsesor)
      if (filtroTerminal) q = q.eq('terminal_codigo', filtroTerminal)
      if (filtroProveedor) q = q.eq('proveedor_nombre', filtroProveedor)
      if (filtroProducto) q = q.eq('producto_codigo', filtroProducto)
      if (filtroTipoCuota) q = q.eq('tipo_cuota', filtroTipoCuota)

      const { data, error } = await q
      if (error) throw error
      setFilas(data || [])
    } catch (e) {
      toast.error('Error: ' + e.message)
    } finally {
      setCargando(false)
    }
  }, [desde, hasta, filtroAsesor, filtroTerminal, filtroProveedor, filtroProducto, filtroTipoCuota])

  useEffect(() => {
    cargar()
  }, [cargar])

  // Agrupar jerárquico: Terminal → Proveedor → Asesor → Producto
  const jerarquia = {}
  filas.forEach((f) => {
    const keyT = f.terminal
    const keyP = f.proveedor_nombre
    const keyA = f.asesor_nombre

    if (!jerarquia[keyT]) {
      jerarquia[keyT] = {
        total: { cuota: 0, venta: 0, saldo: 0 },
        proveedores: {}
      }
    }
    if (!jerarquia[keyT].proveedores[keyP]) {
      jerarquia[keyT].proveedores[keyP] = {
        total: { cuota: 0, venta: 0, saldo: 0 },
        asesores: {}
      }
    }
    if (!jerarquia[keyT].proveedores[keyP].asesores[keyA]) {
      jerarquia[keyT].proveedores[keyP].asesores[keyA] = {
        total: { cuota: 0, venta: 0, saldo: 0 },
        productos: {}
      }
    }

    const prodCodigo = f.producto_codigo // 'REGULAR', 'PREMIUM', 'DIESEL'
    const asesor = jerarquia[keyT].proveedores[keyP].asesores[keyA]

    // Guardar producto específico (puede haber varios productos dentro del mismo grupo)
    if (!asesor.productos[prodCodigo]) {
      asesor.productos[prodCodigo] = []
    }
    asesor.productos[prodCodigo].push(f)

    // Acumular totales
    const cuota = Number(f.cuota || 0)
    const venta = Number(f.venta || 0)
    const saldo = Number(f.saldo || 0)

    asesor.total.cuota += cuota
    asesor.total.venta += venta
    asesor.total.saldo += saldo
    jerarquia[keyT].proveedores[keyP].total.cuota += cuota
    jerarquia[keyT].proveedores[keyP].total.venta += venta
    jerarquia[keyT].proveedores[keyP].total.saldo += saldo
    jerarquia[keyT].total.cuota += cuota
    jerarquia[keyT].total.venta += venta
    jerarquia[keyT].total.saldo += saldo
  })

  const toggle = (key) =>
    setExpandidos((prev) => ({ ...prev, [key]: !prev[key] }))

  // Expandir todos por defecto
  useEffect(() => {
    const keysToExpand = {}
    Object.keys(jerarquia).forEach((t) => {
      keysToExpand[`T-${t}`] = true
      Object.keys(jerarquia[t].proveedores).forEach((p) => {
        keysToExpand[`P-${t}-${p}`] = true
        Object.keys(jerarquia[t].proveedores[p].asesores).forEach((a) => {
          keysToExpand[`A-${t}-${p}-${a}`] = true
        })
      })
    })
    setExpandidos(keysToExpand)
  }, [filas])

  // Opciones de filtros
  const asesores = [...new Set(filas.map((f) => f.asesor_nombre))].sort()
  const terminales = [...new Set(filas.map((f) => f.terminal_codigo))].sort()
  const proveedores = [...new Set(filas.map((f) => f.proveedor_nombre))].sort()

  // KPIs calculados localmente
  const totales = filas.reduce(
    (a, f) => ({
      cuota: a.cuota + Number(f.cuota || 0),
      venta: a.venta + Number(f.venta || 0),
      saldo: a.saldo + Number(f.saldo || 0)
    }),
    { cuota: 0, venta: 0, saldo: 0 }
  )
  const pctGlobal = totales.cuota > 0 ? Math.round((totales.venta / totales.cuota) * 100) : 0

  // Gráfico avance por producto (agrupado por producto_codigo)
  const porProd = {}
  filas.forEach((f) => {
    const key = f.producto_codigo
    if (!porProd[key]) {
      porProd[key] = { producto: key, venta: 0, saldo: 0 }
    }
    porProd[key].venta += Number(f.venta || 0)
    porProd[key].saldo += Number(f.saldo || 0)
  })
  const chartData = Object.values(porProd)
    .map((d) => {
      const t = d.venta + d.saldo
      return {
        producto: d.producto,
        'Venta %': t ? Math.round((d.venta / t) * 100) : 0,
        'Saldo %': t ? Math.round((d.saldo / t) * 100) : 0
      }
    })
    .sort((a, b) => b['Venta %'] - a['Venta %'])

  const kpiCard = (t, v, sub, color) => (
    <Card style={{ padding: '18px', textAlign: 'center', borderTop: `3px solid ${color}` }}>
      <div style={{ fontSize: '11px', fontWeight: 800, color: GRIS, letterSpacing: '0.5px' }}>{t}</div>
      <div style={{ fontSize: '26px', fontWeight: 900, color, margin: '6px 0' }}>{v}</div>
      <div style={{ fontSize: '11px', color: '#9ca3af' }}>{sub}</div>
    </Card>
  )

  if (cargando) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: GRIS }}>
        <div style={{ fontSize: '48px', marginBottom: '16px' }}>👤</div>
        <div style={{ fontSize: '16px', fontWeight: 600 }}>Cargando datos por asesor…</div>
      </div>
    )
  }

  return (
    <div>
      {/* Filtros */}
      <Card style={{ padding: '16px', marginBottom: '20px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px', alignItems: 'end' }}>
          <div>
            <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>
              📅 Desde
            </label>
            <input
              type="date"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
              style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }}
            />
          </div>
          <div>
            <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>
              📅 Hasta
            </label>
            <input
              type="date"
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
              style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }}
            />
          </div>
          <div>
            <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>
              👤 Asesor
            </label>
            <select
              value={filtroAsesor}
              onChange={(e) => setFiltroAsesor(e.target.value)}
              style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }}
            >
              <option value="">Todos</option>
              {asesores.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>
              🏭 Terminal
            </label>
            <select
              value={filtroTerminal}
              onChange={(e) => setFiltroTerminal(e.target.value)}
              style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }}
            >
              <option value="">Todas</option>
              {terminales.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>
              🏢 Proveedor
            </label>
            <select
              value={filtroProveedor}
              onChange={(e) => setFiltroProveedor(e.target.value)}
              style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }}
            >
              <option value="">Todos</option>
              {proveedores.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>
              ⛽ Producto
            </label>
            <select
              value={filtroProducto}
              onChange={(e) => setFiltroProducto(e.target.value)}
              style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }}
            >
              <option value="">Todos</option>
              <option value="DIESEL">DIESEL</option>
              <option value="REGULAR">REGULAR</option>
              <option value="PREMIUM">PREMIUM</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: '11px', fontWeight: 700, color: AZUL, display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>
              📦 Tipo Cuota
            </label>
            <select
              value={filtroTipoCuota}
              onChange={(e) => setFiltroTipoCuota(e.target.value)}
              style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '13px' }}
            >
              <option value="">Todos</option>
              <option value="Bolsa">Bolsa</option>
              <option value="Diaria">Diaria</option>
            </select>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <Boton variante="outline" onClick={cargar}>
              🔄 Actualizar
            </Boton>
            <Boton
              variante="primary"
              onClick={() => {
                const csv = [
                  'Terminal,Proveedor,Asesor,Producto,Cuota,Venta,Saldo,%Avance',
                  ...filas.map(
                    (f) =>
                      `${f.terminal},${f.proveedor_nombre},${f.asesor_nombre},${f.producto_nombre},${f.cuota},${f.venta},${f.saldo},${f.pct_avance}`
                  )
                ].join('\n')
                const blob = new Blob(['\ufeff' + csv], { type: 'text/csv' })
                const a = document.createElement('a')
                a.href = URL.createObjectURL(blob)
                a.download = `cuotas_asesor_${desde}_${hasta}.csv`
                a.click()
                toast.success('CSV exportado')
              }}
            >
              📥 CSV
            </Boton>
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

      {/* Tabla jerárquica con columnas anidadas por producto */}
      <Card style={{ padding: 0, overflow: 'hidden', marginBottom: '20px' }}>
        <div style={{ padding: '14px 16px', borderBottom: '1px solid #e5e7eb' }}>
          <h4 style={{ margin: 0, color: AZUL, fontSize: '15px' }}>📋 Detalle de Cuotas vs. Ventas por Asesor</h4>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
            <thead>
              <tr style={{ background: AZUL, color: 'white' }}>
                <th rowSpan={2} style={{ padding: '10px', textAlign: 'left', fontSize: '11px', fontWeight: 800, borderRight: '1px solid rgba(255,255,255,0.2)' }}>
                  Terminal
                </th>
                <th rowSpan={2} style={{ padding: '10px', textAlign: 'left', fontSize: '11px', fontWeight: 800, borderRight: '1px solid rgba(255,255,255,0.2)' }}>
                  Proveedor
                </th>
                <th rowSpan={2} style={{ padding: '10px', textAlign: 'left', fontSize: '11px', fontWeight: 800, borderRight: '1px solid rgba(255,255,255,0.2)' }}>
                  Asesor
                </th>
                {PRODUCTOS.map((p) => (
                  <th
                    key={p.codigo}
                    colSpan={4}
                    style={{
                      padding: '10px',
                      textAlign: 'center',
                      fontSize: '11px',
                      fontWeight: 800,
                      borderRight: '1px solid rgba(255,255,255,0.2)'
                    }}
                  >
                    {p.label}
                  </th>
                ))}
              </tr>
              <tr style={{ background: '#1e40af', color: 'white' }}>
                {PRODUCTOS.map((p) => (
                  <React.Fragment key={p.codigo}>
                    {['Cuota', 'Venta', 'Saldo', '%'].map((h) => (
                      <th
                        key={`${p.codigo}-${h}`}
                        style={{
                          padding: '8px',
                          textAlign: 'right',
                          fontSize: '10px',
                          fontWeight: 700,
                          borderRight: h === '%' && p.codigo !== PRODUCTOS[PRODUCTOS.length - 1].codigo ? '1px solid rgba(255,255,255,0.2)' : 'none'
                        }}
                      >
                        {h}
                      </th>
                    ))}
                  </React.Fragment>
                ))}
              </tr>
            </thead>
            <tbody>
              {Object.entries(jerarquia).map(([terminal, t]) => {
                const kT = `T-${terminal}`
                return (
                  <React.Fragment key={kT}>
                    {Object.entries(t.proveedores).map(([prov, pr]) => {
                      const kP = `P-${terminal}-${prov}`
                      return (
                        <React.Fragment key={kP}>
                          {Object.entries(pr.asesores).map(([asesor, as], idxAsesor) => {
                            const kA = `A-${terminal}-${prov}-${asesor}`
                            const esPrimero = idxAsesor === 0
                            const productosList = PRODUCTOS.map((p) => ({
                              ...p,
                              items: as.productos[p.codigo] || []
                            }))

                            return (
                              <React.Fragment key={kA}>
                                <tr
                                  onClick={() => toggle(kA)}
                                  style={{
                                    background: expandidos[kA] ? '#F1F5F9' : '#FAFBFC',
                                    cursor: 'pointer',
                                    borderBottom: '1px solid #E5E7EB'
                                  }}
                                >
                                  {esPrimero && (
                                    <td
                                      rowSpan={Object.keys(pr.asesores).length}
                                      style={{
                                        padding: '10px',
                                        fontWeight: 800,
                                        verticalAlign: 'top',
                                        borderRight: '1px solid #E5E7EB',
                                        color: AZUL,
                                        fontSize: '12px'
                                      }}
                                    >
                                      📍 {terminal}
                                    </td>
                                  )}
                                  {esPrimero && (
                                    <td
                                      rowSpan={Object.keys(pr.asesores).length}
                                      style={{
                                        padding: '10px',
                                        fontWeight: 700,
                                        verticalAlign: 'top',
                                        borderRight: '1px solid #E5E7EB',
                                        fontSize: '11px'
                                      }}
                                    >
                                      {prov}
                                    </td>
                                  )}
                                  <td style={{ padding: '10px', fontWeight: 700, borderRight: '1px solid #E5E7EB', fontSize: '11px' }}>
                                    {expandidos[kA] ? '▼' : '▶'} {asesor}
                                  </td>
                                  {productosList.map((p) => {
                                    const totalCuota = p.items.reduce((a, f) => a + Number(f.cuota || 0), 0)
                                    const totalVenta = p.items.reduce((a, f) => a + Number(f.venta || 0), 0)
                                    const totalSaldo = p.items.reduce((a, f) => a + Number(f.saldo || 0), 0)
                                    const pct = totalCuota > 0 ? Math.round((totalVenta / totalCuota) * 100) : 0
                                    return (
                                      <React.Fragment key={p.codigo}>
                                        <td style={{ padding: '8px', textAlign: 'right', borderRight: '1px solid #F1F5F9' }}>
                                          {totalCuota > 0 ? fmtGLS(totalCuota) : '—'}
                                        </td>
                                        <td style={{ padding: '8px', textAlign: 'right', color: VERDE, fontWeight: 700, borderRight: '1px solid #F1F5F9' }}>
                                          {totalVenta > 0 ? fmtGLS(totalVenta) : '—'}
                                        </td>
                                        <td style={{ padding: '8px', textAlign: 'right', color: AZUL, fontWeight: 700, borderRight: '1px solid #F1F5F9' }}>
                                          {totalSaldo !== 0 ? fmtGLS(totalSaldo) : '—'}
                                        </td>
                                        <td style={{ padding: '8px', textAlign: 'right', borderRight: '1px solid #F1F5F9' }}>
                                          {totalCuota > 0 && (
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', justifyContent: 'flex-end' }}>
                                              <div
                                                style={{
                                                  height: '5px',
                                                  width: '40px',
                                                  background: '#E5E7EB',
                                                  borderRadius: '3px',
                                                  overflow: 'hidden'
                                                }}
                                              >
                                                <div
                                                  style={{
                                                    height: '100%',
                                                    width: Math.min(100, pct) + '%',
                                                    background: barColor(pct)
                                                  }}
                                                />
                                              </div>
                                              <span style={{ fontWeight: 800, color: barColor(pct), fontSize: '10px', minWidth: '32px' }}>
                                                {pct}%
                                              </span>
                                            </div>
                                          )}
                                          {totalCuota === 0 && <span style={{ color: '#D1D5DB' }}>—</span>}
                                        </td>
                                      </React.Fragment>
                                    )
                                  })}
                                </tr>
                                {/* Filas de productos específicos dentro del asesor */}
                                {expandidos[kA] &&
                                  productosList
                                    .filter((p) => p.items.length > 0)
                                    .flatMap((p) =>
                                      p.items.map((f, idx) => (
                                        <tr
                                          key={`${kA}-${p.codigo}-${idx}`}
                                          style={{
                                            borderBottom: '1px solid #F1F5F9',
                                            background: idx % 2 ? '#FAFBFC' : 'white',
                                            fontSize: '11px'
                                          }}
                                        >
                                          <td style={{ padding: '6px 10px 6px 80px', color: GRIS, fontStyle: 'italic' }}>
                                            ↳ {f.producto_nombre}
                                          </td>
                                          <td colSpan={2} style={{ padding: '6px 10px', color: GRIS, fontSize: '10px' }}>
                                            {f.tipo_cuota} · {fmtFecha(f.fecha_inicio)} → {fmtFecha(f.fecha_fin)}
                                          </td>
                                          <td style={{ padding: '6px 10px', textAlign: 'right' }}>{fmtGLS(f.cuota)}</td>
                                          <td style={{ padding: '6px 10px', textAlign: 'right', color: VERDE }}>{fmtGLS(f.venta)}</td>
                                          <td style={{ padding: '6px 10px', textAlign: 'right', color: AZUL }}>{fmtGLS(f.saldo)}</td>
                                          <td style={{ padding: '6px 10px', textAlign: 'right', fontWeight: 700, color: barColor(f.pct_avance) }}>
                                            {f.pct_avance}%
                                          </td>
                                          {/* Celdas vacías para los otros productos */}
                                          {PRODUCTOS.filter((pp) => pp.codigo !== p.codigo).map((pp) => (
                                            <React.Fragment key={pp.codigo}>
                                              <td style={{ padding: '6px 10px', textAlign: 'right', color: '#D1D5DB' }}>—</td>
                                              <td style={{ padding: '6px 10px', textAlign: 'right', color: '#D1D5DB' }}>—</td>
                                              <td style={{ padding: '6px 10px', textAlign: 'right', color: '#D1D5DB' }}>—</td>
                                              <td style={{ padding: '6px 10px', textAlign: 'right', color: '#D1D5DB' }}>—</td>
                                            </React.Fragment>
                                          ))}
                                        </tr>
                                      ))
                                    )}
                              </React.Fragment>
                            )
                          })}
                        </React.Fragment>
                      )
                    })}
                  </React.Fragment>
                )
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
              <thead style={{ background: AZUL, color: 'white', position: 'sticky', top: 0 }}>
                <tr>
                  {['Terminal', 'Proveedor', 'Producto', 'Asesor', 'Tipo', 'Inicio', 'Fin'].map((h) => (
                    <th key={h} style={{ padding: '8px', textAlign: 'left', fontSize: '10px', fontWeight: 800 }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filas.slice(0, 25).map((f, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid #F1F5F9', background: i % 2 ? '#FAFBFC' : 'white' }}>
                    <td style={{ padding: '6px 8px' }}>{f.terminal}</td>
                    <td style={{ padding: '6px 8px' }}>{f.proveedor_nombre}</td>
                    <td style={{ padding: '6px 8px' }}>{f.producto_nombre}</td>
                    <td style={{ padding: '6px 8px' }}>{f.asesor_nombre}</td>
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
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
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
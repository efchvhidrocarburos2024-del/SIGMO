// src/components/stock/DashboardControlStock.jsx
import React, { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../supabase'
import toast from 'react-hot-toast'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts'
import { Card, Boton } from '../ui'
import { fmtGLS } from '../../utils/stock'

const AZUL_PROF = '#001B5E'
const AZUL = '#0033A0'
const AZUL_MEDIO = '#0057D8'
const CYAN = '#00AEEF'
const VERDE = '#166534'
const ROJO = '#DC2626'
const AMARILLO = '#D97706'
const GRIS = '#6b7280'
const GRIS_CLARO = '#F1F5F9'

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

export default function DashboardControlStock({ rol, permisos, onVolver }) {
  const [filas, setFilas] = useState([])
  const [kpis, setKpis] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [expandidos, setExpandidos] = useState({})
  const [ultimaActualizacion, setUltimaActualizacion] = useState(null)

  const hoy = new Date().toISOString().slice(0, 10)
  const [desde, setDesde] = useState(hoy.slice(0, 8) + '01')
  const [hasta, setHasta] = useState(hoy)
  const [filtroTerminal, setFiltroTerminal] = useState('')
  const [filtroProveedor, setFiltroProveedor] = useState('')
  const [filtroProducto, setFiltroProducto] = useState('')

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const { data: k } = await supabase.rpc('fn_kpis_control_stock', {
        p_desde: desde,
        p_hasta: hasta
      })
      setKpis(k)

      let q = supabase
        .from('vw_dashboard_control_stock')
        .select('*')
        .gte('fecha_inicio', desde)
        .lte('fecha_inicio', hasta)

      if (filtroTerminal) q = q.eq('terminal_codigo', filtroTerminal)
      if (filtroProveedor) q = q.eq('proveedor', filtroProveedor)
      if (filtroProducto) q = q.eq('producto_codigo', filtroProducto)

      const { data, error } = await q
      if (error) throw error
      setFilas(data || [])
      setUltimaActualizacion(new Date())
    } catch (e) {
      toast.error('Error: ' + e.message)
    } finally {
      setCargando(false)
    }
  }, [desde, hasta, filtroTerminal, filtroProveedor, filtroProducto])

  useEffect(() => {
    cargar()
  }, [cargar])

  // Agrupar jerárquico: Terminal → Proveedor → Producto
  const jerarquia = {}
  filas.forEach((f) => {
    if (!jerarquia[f.terminal]) {
      jerarquia[f.terminal] = {
        total: { cuota: 0, venta: 0, stock: 0, pvo: 0, final: 0 },
        proveedores: {}
      }
    }
    if (!jerarquia[f.terminal].proveedores[f.proveedor]) {
      jerarquia[f.terminal].proveedores[f.proveedor] = {
        total: { cuota: 0, venta: 0, stock: 0, pvo: 0, final: 0 },
        productos: []
      }
    }
    jerarquia[f.terminal].proveedores[f.proveedor].productos.push(f)
    jerarquia[f.terminal].proveedores[f.proveedor].total.cuota += Number(f.cuota_total || 0)
    jerarquia[f.terminal].proveedores[f.proveedor].total.venta += Number(f.ventas_totales || 0)
    jerarquia[f.terminal].proveedores[f.proveedor].total.stock += Number(f.stock_disponible || 0)
    jerarquia[f.terminal].proveedores[f.proveedor].total.pvo += Number(f.galonaje_pvo || 0)
    jerarquia[f.terminal].proveedores[f.proveedor].total.final += Number(f.stock_final || 0)
    jerarquia[f.terminal].total.cuota += Number(f.cuota_total || 0)
    jerarquia[f.terminal].total.venta += Number(f.ventas_totales || 0)
    jerarquia[f.terminal].total.stock += Number(f.stock_disponible || 0)
    jerarquia[f.terminal].total.pvo += Number(f.galonaje_pvo || 0)
    jerarquia[f.terminal].total.final += Number(f.stock_final || 0)
  })

  const toggle = (key) =>
    setExpandidos((prev) => ({ ...prev, [key]: !prev[key] }))

  // Gráfico avance por producto
  const porProd = {}
  filas.forEach((f) => {
    porProd[f.producto] = porProd[f.producto] || { producto: f.producto, venta: 0, saldo: 0 }
    porProd[f.producto].venta += Number(f.ventas_totales || 0)
    porProd[f.producto].saldo += Number(f.stock_disponible || 0)
  })
  const chartData = Object.values(porProd).map((d) => {
    const t = d.venta + d.saldo
    return {
      producto: d.producto,
      'Ventas %': t ? Math.round((d.venta / t) * 100) : 0,
      'Saldo %': t ? Math.round((d.saldo / t) * 100) : 0
    }
  })

  const kpiCard = (t, v, sub, color, icono) => (
    <Card
      style={{
        padding: '20px',
        textAlign: 'center',
        background: `linear-gradient(135deg, ${color} 0%, ${color}dd 100%)`,
        color: 'white',
        boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
        border: 'none',
        transition: 'transform 0.2s',
        cursor: 'default'
      }}
    >
      <div style={{ fontSize: '32px', marginBottom: '8px' }}>{icono}</div>
      <div style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '1px', opacity: 0.9, marginBottom: '8px' }}>
        {t}
      </div>
      <div style={{ fontSize: '28px', fontWeight: 900, margin: '8px 0' }}>{v}</div>
      <div style={{ fontSize: '11px', opacity: 0.85 }}>{sub}</div>
    </Card>
  )

  if (cargando) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: GRIS }}>
        <div style={{ fontSize: '48px', marginBottom: '16px' }}>📦</div>
        <div style={{ fontSize: '16px', fontWeight: 600 }}>Cargando Control de Stock…</div>
      </div>
    )
  }

  return (
    <div style={{ minHeight: '100vh', backgroundColor: GRIS_CLARO }}>
      {/* Header corporativo estilo Power BI */}
      <header
        style={{
          background: `linear-gradient(118deg, ${AZUL_PROF} 0%, ${AZUL} 45%, ${AZUL_MEDIO} 78%, ${CYAN} 100%)`,
          padding: '20px 40px',
          boxShadow: '0 4px 12px rgba(0,27,94,0.3)',
          borderBottom: `3px solid ${CYAN}`
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            maxWidth: '1400px',
            margin: '0 auto'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <button
              onClick={onVolver}
              style={{
                background: 'rgba(255,255,255,0.15)',
                border: '1px solid rgba(255,255,255,0.3)',
                color: 'white',
                padding: '8px 16px',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: 600,
                transition: 'all 0.2s'
              }}
            >
              ← Volver al Menú
            </button>
            <div
              style={{
                width: '48px',
                height: '48px',
                display: 'grid',
                placeItems: 'center',
                fontSize: '24px',
                borderRadius: '12px',
                background: 'rgba(255,255,255,0.2)',
                border: '1px solid rgba(255,255,255,0.3)'
              }}
            >
              📦
            </div>
            <div>
              <h1
                style={{
                  margin: 0,
                  color: 'white',
                  fontSize: '24px',
                  fontWeight: 900,
                  letterSpacing: '0.5px'
                }}
              >
                CONTROL GENERAL DE STOCK
              </h1>
              <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: '12px', marginTop: '4px' }}>
                {ultimaActualizacion && `🕐 Actualizado: ${ultimaActualizacion.toLocaleString('es-PE')}`}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                width: '10px',
                height: '10px',
                borderRadius: '50%',
                background: '#10B981',
                boxShadow: '0 0 8px rgba(16,185,129,0.6)',
                animation: 'pulse 2s infinite'
              }}
            />
            <span style={{ color: 'white', fontSize: '12px', fontWeight: 600 }}>En vivo</span>
          </div>
        </div>
      </header>

      <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '24px 40px' }}>
        {/* Filtros */}
        <Card
          style={{
            padding: '20px',
            marginBottom: '24px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
            border: '1px solid #E5E7EB'
          }}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '16px',
              alignItems: 'end'
            }}
          >
            <div>
              <label
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: AZUL,
                  display: 'block',
                  marginBottom: '6px',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px'
                }}
              >
                📅 Desde
              </label>
              <input
                type="date"
                value={desde}
                onChange={(e) => setDesde(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px',
                  borderRadius: '8px',
                  border: '1px solid #D1D5DB',
                  fontSize: '13px'
                }}
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: AZUL,
                  display: 'block',
                  marginBottom: '6px',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px'
                }}
              >
                📅 Hasta
              </label>
              <input
                type="date"
                value={hasta}
                onChange={(e) => setHasta(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px',
                  borderRadius: '8px',
                  border: '1px solid #D1D5DB',
                  fontSize: '13px'
                }}
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: AZUL,
                  display: 'block',
                  marginBottom: '6px',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px'
                }}
              >
                🏭 Terminal
              </label>
              <select
                value={filtroTerminal}
                onChange={(e) => setFiltroTerminal(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px',
                  borderRadius: '8px',
                  border: '1px solid #D1D5DB',
                  fontSize: '13px'
                }}
              >
                <option value="">Todas</option>
                {[...new Set(filas.map((f) => f.terminal_codigo))].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: AZUL,
                  display: 'block',
                  marginBottom: '6px',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px'
                }}
              >
                🏢 Proveedor
              </label>
              <select
                value={filtroProveedor}
                onChange={(e) => setFiltroProveedor(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px',
                  borderRadius: '8px',
                  border: '1px solid #D1D5DB',
                  fontSize: '13px'
                }}
              >
                <option value="">Todos</option>
                {[...new Set(filas.map((f) => f.proveedor))].map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: AZUL,
                  display: 'block',
                  marginBottom: '6px',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px'
                }}
              >
                ⛽ Producto
              </label>
              <select
                value={filtroProducto}
                onChange={(e) => setFiltroProducto(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px',
                  borderRadius: '8px',
                  border: '1px solid #D1D5DB',
                  fontSize: '13px'
                }}
              >
                <option value="">Todos</option>
                <option value="DIESEL">DIESEL</option>
                <option value="REGULAR">GASOLINA REGULAR</option>
                <option value="PREMIUM">GASOLINA PREMIUM</option>
              </select>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <Boton variante="outline" onClick={cargar} style={{ flex: 1 }}>
                🔄 Actualizar
              </Boton>
              <Boton
                variante="primary"
                onClick={() => {
                  const csv = [
                    'Terminal,Proveedor,Producto,Cuota,Ventas,Stock,PVO,StockFinal',
                    ...filas.map(
                      (f) =>
                        `${f.terminal},${f.proveedor},${f.producto},${f.cuota_total},${f.ventas_totales},${f.stock_disponible},${f.galonaje_pvo},${f.stock_final}`
                    )
                  ].join('\n')
                  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv' })
                  const a = document.createElement('a')
                  a.href = URL.createObjectURL(blob)
                  a.download = `control_stock_${desde}_${hasta}.csv`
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
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '16px',
            marginBottom: '24px'
          }}
        >
          {kpiCard(
            'CUOTA TOTAL',
            fmtGLS(kpis?.cuota_total || 0),
            `${kpis?.terminales || 0} terminales`,
            AZUL,
            '📊'
          )}
          {kpiCard('VENTA TOTAL', fmtGLS(kpis?.venta_total || 0), 'facturado', VERDE, '💰')}
          {kpiCard('STOCK RESTANTE', fmtGLS(kpis?.stock_restante || 0), 'disponible', CYAN, '📦')}
          {kpiCard(
            '% AVANCE',
            (kpis?.pct_avance || 0) + '%',
            `${kpis?.riesgo_agotamiento || 0} en riesgo`,
            barColor(kpis?.pct_avance || 0),
            '📈'
          )}
        </div>

        {/* Alerta de stock negativo */}
        {kpis?.stock_final < 0 && (
          <Card
            style={{
              padding: '20px',
              marginBottom: '24px',
              background: 'linear-gradient(135deg, #FEF2F2 0%, #FEE2E2 100%)',
              border: '2px solid #DC2626',
              boxShadow: '0 4px 12px rgba(220,38,38,0.2)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              <span style={{ fontSize: '40px' }}>⚠️</span>
              <div style={{ flex: 1 }}>
                <h3 style={{ margin: 0, color: ROJO, fontSize: '18px', fontWeight: 900 }}>
                  ALERTA CRÍTICA: Stock Final Negativo
                </h3>
                <p style={{ margin: '8px 0 0', color: ROJO, fontSize: '14px', fontWeight: 500 }}>
                  La proyección PVO supera el stock disponible en{' '}
                  <strong style={{ fontSize: '16px' }}>{fmtGLS(Math.abs(kpis.stock_final))} galones</strong>.
                  Se requiere reabastecimiento urgente.
                </p>
              </div>
            </div>
          </Card>
        )}

        {/* Tabla jerárquica */}
        <Card
          style={{
            padding: 0,
            overflow: 'hidden',
            marginBottom: '24px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
            border: '1px solid #E5E7EB'
          }}
        >
          <div
            style={{
              padding: '16px 20px',
              background: `linear-gradient(90deg, ${AZUL} 0%, ${AZUL_MEDIO} 100%)`,
              color: 'white'
            }}
          >
            <h4 style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>
              📋 Detalle de Cuotas vs. Ventas por Terminal y Proveedor
            </h4>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead style={{ background: '#F8FAFC', borderBottom: '2px solid #E5E7EB' }}>
                <tr>
                  {[
                    'Terminal / Proveedor / Producto',
                    'Cuota Total',
                    'Ventas Totales',
                    'Stock Disponible',
                    'Proyección PVO',
                    'Stock Final'
                  ].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: '12px',
                        textAlign:
                          h.includes('Cuota') || h.includes('Ventas') || h.includes('Stock') || h.includes('PVO')
                            ? 'right'
                            : 'left',
                        fontSize: '11px',
                        fontWeight: 800,
                        color: AZUL,
                        textTransform: 'uppercase',
                        letterSpacing: '0.5px'
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.entries(jerarquia).map(([terminal, t]) => {
                  const kT = `T-${terminal}`
                  return (
                    <React.Fragment key={kT}>
                      <tr
                        onClick={() => toggle(kT)}
                        style={{
                          background: expandidos[kT] ? '#DBEAFE' : '#EFF6FF',
                          cursor: 'pointer',
                          borderBottom: '1px solid #DBEAFE',
                          transition: 'background 0.2s'
                        }}
                      >
                        <td style={{ padding: '12px', fontWeight: 800, color: AZUL, fontSize: '13px' }}>
                          {expandidos[kT] ? '▼' : '▶'} 📍 {terminal}
                        </td>
                        <td style={{ padding: '12px', textAlign: 'right', fontWeight: 800, fontSize: '13px' }}>
                          {fmtGLS(t.total.cuota)}
                        </td>
                        <td
                          style={{
                            padding: '12px',
                            textAlign: 'right',
                            fontWeight: 800,
                            color: VERDE,
                            fontSize: '13px'
                          }}
                        >
                          {fmtGLS(t.total.venta)}
                        </td>
                        <td
                          style={{
                            padding: '12px',
                            textAlign: 'right',
                            fontWeight: 800,
                            color: AZUL,
                            fontSize: '13px'
                          }}
                        >
                          {fmtGLS(t.total.stock)}
                        </td>
                        <td
                          style={{
                            padding: '12px',
                            textAlign: 'right',
                            fontWeight: 800,
                            color: AMARILLO,
                            fontSize: '13px'
                          }}
                        >
                          {fmtGLS(t.total.pvo)}
                        </td>
                        <td
                          style={{
                            padding: '12px',
                            textAlign: 'right',
                            fontWeight: 800,
                            color: t.total.final < 0 ? ROJO : VERDE,
                            fontSize: '13px'
                          }}
                        >
                          {fmtGLS(t.total.final)}
                        </td>
                      </tr>
                      {expandidos[kT] &&
                        Object.entries(t.proveedores).map(([prov, pr]) => {
                          const kP = `P-${terminal}-${prov}`
                          return (
                            <React.Fragment key={kP}>
                              <tr
                                onClick={() => toggle(kP)}
                                style={{
                                  background: expandidos[kP] ? '#F1F5F9' : '#F8FAFC',
                                  cursor: 'pointer',
                                  borderBottom: '1px solid #E5E7EB',
                                  transition: 'background 0.2s'
                                }}
                              >
                                <td style={{ padding: '10px 10px 10px 40px', fontWeight: 700, fontSize: '12px' }}>
                                  {expandidos[kP] ? '▼' : '▶'} {prov}
                                </td>
                                <td style={{ padding: '10px', textAlign: 'right', fontWeight: 700 }}>
                                  {fmtGLS(pr.total.cuota)}
                                </td>
                                <td style={{ padding: '10px', textAlign: 'right', fontWeight: 700, color: VERDE }}>
                                  {fmtGLS(pr.total.venta)}
                                </td>
                                <td style={{ padding: '10px', textAlign: 'right', fontWeight: 700, color: AZUL }}>
                                  {fmtGLS(pr.total.stock)}
                                </td>
                                <td style={{ padding: '10px', textAlign: 'right', fontWeight: 700, color: AMARILLO }}>
                                  {fmtGLS(pr.total.pvo)}
                                </td>
                                <td
                                  style={{
                                    padding: '10px',
                                    textAlign: 'right',
                                    fontWeight: 700,
                                    color: pr.total.final < 0 ? ROJO : VERDE
                                  }}
                                >
                                  {fmtGLS(pr.total.final)}
                                </td>
                              </tr>
                              {expandidos[kP] &&
                                pr.productos.map((f, i) => (
                                  <tr
                                    key={`${kP}-${i}`}
                                    style={{
                                      borderBottom: '1px solid #F1F5F9',
                                      background: i % 2 ? '#FAFBFC' : 'white',
                                      transition: 'background 0.2s'
                                    }}
                                  >
                                    <td style={{ padding: '10px 10px 10px 60px', fontSize: '11px' }}>{f.producto}</td>
                                    <td style={{ padding: '10px', textAlign: 'right', fontSize: '11px' }}>
                                      {fmtGLS(f.cuota_total)}
                                    </td>
                                    <td
                                      style={{
                                        padding: '10px',
                                        textAlign: 'right',
                                        color: VERDE,
                                        fontSize: '11px'
                                      }}
                                    >
                                      {fmtGLS(f.ventas_totales)}
                                    </td>
                                    <td
                                      style={{
                                        padding: '10px',
                                        textAlign: 'right',
                                        color: AZUL,
                                        fontWeight: 700,
                                        fontSize: '11px'
                                      }}
                                    >
                                      {fmtGLS(f.stock_disponible)}
                                    </td>
                                    <td
                                      style={{
                                        padding: '10px',
                                        textAlign: 'right',
                                        color: AMARILLO,
                                        fontWeight: 700,
                                        fontSize: '11px'
                                      }}
                                    >
                                      {fmtGLS(f.galonaje_pvo)}
                                    </td>
                                    <td
                                      style={{
                                        padding: '10px',
                                        textAlign: 'right',
                                        fontWeight: 800,
                                        color: f.stock_final < 0 ? ROJO : VERDE,
                                        fontSize: '11px'
                                      }}
                                    >
                                      {fmtGLS(f.stock_final)}
                                      {f.stock_final < 0 && <span style={{ marginLeft: '8px', fontSize: '12px' }}>⚠️</span>}
                                    </td>
                                  </tr>
                                ))}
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

        {/* Proyección PVO + Avance por producto */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))',
            gap: '20px',
            marginBottom: '24px'
          }}
        >
          <Card
            style={{
              padding: 0,
              overflow: 'hidden',
              boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
              border: '1px solid #E5E7EB'
            }}
          >
            <div
              style={{
                padding: '16px 20px',
                background: `linear-gradient(90deg, ${CYAN} 0%, ${AZUL_MEDIO} 100%)`,
                color: 'white'
              }}
            >
              <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 800 }}>
                📊 Proyección de Ventas a Terceros según PVO
              </h4>
            </div>
            <div style={{ overflowX: 'auto', maxHeight: '320px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
                <thead
                  style={{
                    background: '#F0F9FF',
                    borderBottom: '2px solid #BAE6FD',
                    position: 'sticky',
                    top: 0
                  }}
                >
                  <tr>
                    {['Terminal', 'Producto', 'Stock Actual', 'Galonaje PVO', 'Stock Final'].map((h) => (
                      <th
                        key={h}
                        style={{
                          padding: '10px',
                          textAlign: h.includes('Stock') || h.includes('Galonaje') ? 'right' : 'left',
                          fontSize: '10px',
                          fontWeight: 800,
                          color: AZUL,
                          textTransform: 'uppercase'
                        }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filas
                    .filter((f) => f.galonaje_pvo > 0 || f.stock_disponible > 0)
                    .map((f, i) => (
                      <tr
                        key={i}
                        style={{
                          borderBottom: '1px solid #F1F5F9',
                          background: i % 2 ? '#FAFBFC' : 'white',
                          transition: 'background 0.2s'
                        }}
                      >
                        <td style={{ padding: '8px', fontSize: '11px' }}>{f.terminal}</td>
                        <td style={{ padding: '8px', fontSize: '11px' }}>{f.producto}</td>
                        <td style={{ padding: '8px', textAlign: 'right', color: AZUL, fontWeight: 700 }}>
                          {fmtGLS(f.stock_disponible)}
                        </td>
                        <td style={{ padding: '8px', textAlign: 'right', color: AMARILLO, fontWeight: 700 }}>
                          {fmtGLS(f.galonaje_pvo)}
                        </td>
                        <td
                          style={{
                            padding: '8px',
                            textAlign: 'right',
                            fontWeight: 800,
                            color: f.stock_final < 0 ? ROJO : VERDE
                          }}
                        >
                          {fmtGLS(f.stock_final)}
                          {f.stock_final < 0 && ' ⚠️'}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card
            style={{
              padding: '20px',
              boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
              border: '1px solid #E5E7EB'
            }}
          >
            <h4 style={{ margin: '0 0 16px', color: AZUL, fontSize: '14px', fontWeight: 800 }}>
              📊 Avance de Ventas y Saldo % por Producto
            </h4>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="producto" tick={{ fontSize: 11, fontWeight: 600 }} />
                <YAxis
                  tick={{ fontSize: 11 }}
                  domain={[0, 100]}
                  label={{ value: '%', angle: -90, position: 'insideLeft' }}
                />
                <Tooltip formatter={(v) => v + '%'} contentStyle={{ borderRadius: '8px', border: '1px solid #E5E7EB' }} />
                <Legend wrapperStyle={{ fontSize: '12px', fontWeight: 600 }} />
                <Bar dataKey="Ventas %" stackId="a" fill={AZUL} radius={[0, 0, 0, 0]} />
                <Bar dataKey="Saldo %" stackId="a" fill={CYAN} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </div>

        {/* Histórico de Status */}
        <Card
          style={{
            padding: 0,
            overflow: 'hidden',
            boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
            border: '1px solid #E5E7EB'
          }}
        >
          <div
            style={{
              padding: '16px 20px',
              background: `linear-gradient(90deg, ${AZUL_PROF} 0%, ${AZUL} 100%)`,
              color: 'white'
            }}
          >
            <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 800 }}>📚 Historial de Status de Asignación</h4>
          </div>
          <div style={{ overflowX: 'auto', maxHeight: '300px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
              <thead
                style={{
                  background: '#F8FAFC',
                  borderBottom: '2px solid #E5E7EB',
                  position: 'sticky',
                  top: 0
                }}
              >
                <tr>
                  {['Terminal', 'Proveedor', 'Producto', 'Tipo', 'Inicio', 'Fin'].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: '10px',
                        textAlign: 'left',
                        fontSize: '10px',
                        fontWeight: 800,
                        color: AZUL,
                        textTransform: 'uppercase',
                        letterSpacing: '0.5px'
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filas.slice(0, 30).map((f, i) => (
                  <tr
                    key={i}
                    style={{
                      borderBottom: '1px solid #F1F5F9',
                      background: i % 2 ? '#FAFBFC' : 'white',
                      transition: 'background 0.2s'
                    }}
                  >
                    <td style={{ padding: '8px', fontSize: '11px' }}>{f.terminal}</td>
                    <td style={{ padding: '8px', fontSize: '11px' }}>{f.proveedor}</td>
                    <td style={{ padding: '8px', fontSize: '11px' }}>{f.producto}</td>
                    <td style={{ padding: '8px', fontSize: '11px' }}>{f.tipo_cuota || '—'}</td>
                    <td style={{ padding: '8px', fontSize: '11px' }}>{fmtFecha(f.fecha_inicio)}</td>
                    <td style={{ padding: '8px', fontSize: '11px' }}>{fmtFecha(f.fecha_fin)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Animación CSS para el indicador "En vivo" */}
      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
      `}</style>
    </div>
  )
}
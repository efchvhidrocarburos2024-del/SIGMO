// src/components/stock/consultas/TablaRegistros.jsx
import { useState, useMemo } from 'react'
import { thS, tdS } from '../../../utils/stock'

const TAM_PAGINA = 50

const valorDe = (col, fila) => {
  try {
    if (col && typeof col.valor === 'function') return col.valor(fila)
    return fila?.[col?.key]
  } catch {
    return undefined
  }
}

// ══════════════════════════════════════════════════════════════
// ESTILOS OPTIMIZADOS (Estrategia A+ con fix de ghosting)
// ══════════════════════════════════════════════════════════════

// Header sticky (cabecera fija al scroll vertical)
const thS2 = {
  ...thS,
  padding: '10px 10px',
  fontSize: '11px',
  letterSpacing: '0.5px',
  position: 'sticky',
  top: 0,
  zIndex: 3,
  backgroundColor: '#0033A0',
  color: 'white',
}

// Celda normal (NO sticky) - ✅ FIX: bg blanco sólido
const tdS2 = {
  ...tdS,
  padding: '8px 10px',
  fontSize: '12px',
  backgroundColor: 'white',  // ← CRÍTICO: evita el ghosting
}

// Header de la primera columna (PERÍODO) - sticky izquierda
const thSticky = {
  ...thS2,
  left: 0,
  zIndex: 4,
  boxShadow: '3px 0 6px rgba(0,0,0,0.12)',
  minWidth: '150px',
}

// Celda de la primera columna (PERÍODO) - sticky izquierda
const tdSticky = {
  ...tdS2,
  position: 'sticky',
  left: 0,
  zIndex: 2,
  backgroundColor: '#f0f7ff',  // ← Fondo sólido para PERÍODO
  boxShadow: '3px 0 6px rgba(0,0,0,0.08)',
  fontWeight: 700,
  color: '#0033A0',
  minWidth: '150px',
}

// Header de la última columna (ACCIONES) - sticky derecha
const thStickyRight = {
  ...thS2,
  right: 0,
  zIndex: 4,
  boxShadow: '-3px 0 6px rgba(0,0,0,0.12)',
  minWidth: '170px',
}

// Celda de la última columna (ACCIONES) - sticky derecha
const tdStickyRight = {
  ...tdS2,
  position: 'sticky',
  right: 0,
  zIndex: 2,
  backgroundColor: 'white',  // ← Fondo sólido para ACCIONES
  boxShadow: '-3px 0 6px rgba(0,0,0,0.08)',
  minWidth: '170px',
}

export default function TablaRegistros({
  columnas,
  filas,
  cargando,
  vacioTexto,
  renderAcciones,
  classNameFila,
}) {
  const [orden, setOrden] = useState({ key: null, dir: 1 })
  const [pagina, setPagina] = useState(0)

  const lista = Array.isArray(filas) ? filas : []

  const ordenadas = useMemo(() => {
    if (!orden.key) return lista
    const col = columnas.find((c) => c.key === orden.key)
    if (!col || !col.tipo) return lista
    const copiar = [...lista]
    copiar.sort((a, b) => {
      const va = valorDe(col, a)
      const vb = valorDe(col, b)
      if (col.tipo === 'num') return (Number(va) || 0) - (Number(vb) || 0)
      if (col.tipo === 'fecha') return new Date(va || 0) - new Date(vb || 0)
      return String(va ?? '').localeCompare(String(vb ?? ''), 'es')
    })
    return orden.dir === 1 ? copiar : copiar.reverse()
  }, [lista, orden, columnas])

  const totalPaginas = Math.max(1, Math.ceil(ordenadas.length / TAM_PAGINA))
  const paginaSegura = Math.min(pagina, totalPaginas - 1)
  const visibles = ordenadas.slice(
    paginaSegura * TAM_PAGINA,
    paginaSegura * TAM_PAGINA + TAM_PAGINA
  )

  const clicar = (key, tipo) => {
    if (!tipo) return
    setOrden((o) => (o.key === key ? { key, dir: o.dir === 1 ? -1 : 1 } : { key, dir: 1 }))
    setPagina(0)
  }

  if (cargando)
    return <p style={{ padding: '40px', textAlign: 'center', color: '#6b7280' }}>Cargando registros…</p>
  if (!ordenadas.length)
    return <p style={{ padding: '40px', textAlign: 'center', color: '#6b7280' }}>{vacioTexto}</p>

  return (
    <div>
      {/* ══ CONTENEDOR CON SCROLL SUAVE ══ */}
      <div
        style={{
          overflowX: 'auto',
          overflowY: 'auto',
          maxHeight: '68vh',
          border: '1px solid #e5e7eb',
          borderRadius: '10px',
          scrollBehavior: 'smooth',
          scrollbarWidth: 'thin',
          scrollbarColor: '#cbd5e1 #f1f5f9',
          // ✅ FIX: forzar composición GPU para evitar ghosting
          WebkitOverflowScrolling: 'touch',
          transform: 'translateZ(0)',
        }}
      >
        <table
          style={{
            width: '100%',
            borderCollapse: 'separate',
            borderSpacing: 0,
            backgroundColor: 'white',  // ← CRÍTICO: fondo blanco de toda la tabla
            minWidth: '1150px',
          }}
        >
          <thead>
            <tr>
              {columnas.map((c, i) => (
                <th
                  key={c.key}
                  style={{
                    ...(i === 0 ? thSticky : thS2),
                    textAlign: c.align || 'left',
                  }}
                  onClick={() => clicar(c.key, c.tipo)}
                >
                  {c.label}
                  {c.tipo ? (orden.key === c.key ? (orden.dir === 1 ? ' ▲' : ' ▼') : ' ⇅') : ''}
                </th>
              ))}
              <th style={thStickyRight}>ACCIONES</th>
            </tr>
          </thead>
          <tbody>
            {visibles.map((f, idx) => {
              const claseExtra = typeof classNameFila === 'function' ? classNameFila(f) : ''
              const bgFila = idx % 2 === 1 ? '#fafbfc' : 'white'
              return (
                <tr
                  key={f.id ?? idx}
                  className={claseExtra}
                  style={{ borderBottom: '1px solid #f1f5f9' }}
                >
                  {/* Primera columna: PERÍODO (sticky izquierda) */}
                  <td style={{ ...tdSticky, backgroundColor: bgFila === 'white' ? '#f0f7ff' : '#e8f1ff' }}>
                    {typeof columnas[0].render === 'function'
                      ? columnas[0].render(f)
                      : columnas[0].valor
                        ? valorDe(columnas[0], f)
                        : f[columnas[0].key]}
                  </td>

                  {/* Columnas intermedias (NO sticky) */}
                  {columnas.slice(1).map((c) => (
                    <td
                      key={c.key}
                      style={{
                        ...tdS2,
                        backgroundColor: bgFila,  // ← CRÍTICO: fondo sólido
                        textAlign: c.align || 'left',
                        fontWeight: c.bold ? 700 : 400,
                      }}
                    >
                      {typeof c.render === 'function'
                        ? c.render(f)
                        : c.valor
                          ? valorDe(c, f)
                          : f[c.key]}
                    </td>
                  ))}

                  {/* Última columna: ACCIONES (sticky derecha) */}
                  <td style={{ ...tdStickyRight, backgroundColor: bgFila }}>
                    <div style={{ display: 'flex', gap: '4px', justifyContent: 'center', alignItems: 'center' }}>
                      {typeof renderAcciones === 'function' ? renderAcciones(f) : null}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* ══ PAGINACIÓN ══ */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginTop: '12px',
          fontSize: '13px',
          color: '#6b7280',
        }}
      >
        <span>
          {ordenadas.length} registro(s) · página {paginaSegura + 1} de {totalPaginas}
        </span>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            disabled={paginaSegura === 0}
            onClick={() => setPagina((p) => p - 1)}
            style={{
              padding: '6px 12px',
              borderRadius: '6px',
              border: '1px solid #d1d5db',
              background: 'white',
              cursor: paginaSegura === 0 ? 'not-allowed' : 'pointer',
              opacity: paginaSegura === 0 ? 0.5 : 1,
            }}
          >
            ← Anterior
          </button>
          <button
            disabled={paginaSegura >= totalPaginas - 1}
            onClick={() => setPagina((p) => p + 1)}
            style={{
              padding: '6px 12px',
              borderRadius: '6px',
              border: '1px solid #d1d5db',
              background: 'white',
              cursor: paginaSegura >= totalPaginas - 1 ? 'not-allowed' : 'pointer',
              opacity: paginaSegura >= totalPaginas - 1 ? 0.5 : 1,
            }}
          >
            Siguiente →
          </button>
        </div>
      </div>
    </div>
  )
}
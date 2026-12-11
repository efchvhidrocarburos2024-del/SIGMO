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
// ESTILOS OPTIMIZADOS (Estrategia A+)
// - thS2 / tdS2: padding reducido para compactar la tabla
// - thSticky / tdSticky: primera columna fija al hacer scroll
// - theadSticky: cabecera fija al hacer scroll vertical
// ══════════════════════════════════════════════════════════════
const thS2 = {
  ...thS,
  padding: '10px 10px',
  fontSize: '11px',
  letterSpacing: '0.5px',
  position: 'sticky',
  top: 0,
  zIndex: 3,
  backgroundColor: '#0033A0',
  color: 'white',   // ✅ AGREGAR: texto blanco sobre fondo azul
}

const tdS2 = {
  ...tdS,
  padding: '8px 10px',
  fontSize: '12px',
}

const thSticky = {
  ...thS2,
  left: 0,
  zIndex: 4,
  boxShadow: '3px 0 6px rgba(0,0,0,0.12)',
  minWidth: '150px',
}

const tdSticky = {
  ...tdS2,
  position: 'sticky',
  left: 0,
  zIndex: 2,
  backgroundColor: '#f0f7ff',
  boxShadow: '3px 0 6px rgba(0,0,0,0.08)',
  fontWeight: 700,
  color: '#0033A0',
  minWidth: '150px',
}

export default function TablaRegistros({
  columnas,
  filas,
  cargando,
  vacioTexto,
  renderAcciones,
  classNameFila,   // ✅ FIX: prop que ya se pasaba pero no se recibía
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
      {/* ══ SCROLL SUAVE + ALTURA MÁXIMA CON CABECERA FIJA ══ */}
      <div
        style={{
          overflowX: 'auto',
          overflowY: 'auto',
          maxHeight: '68vh',
          border: '1px solid #e5e7eb',
          borderRadius: '10px',
          scrollBehavior: 'smooth',
          // Scrollbar sutil y estilizada
          scrollbarWidth: 'thin',
          scrollbarColor: '#cbd5e1 #f1f5f9',
        }}
      >
        <table
          style={{
            width: '100%',
            borderCollapse: 'separate', // ← necesario para sticky
            borderSpacing: 0,
            backgroundColor: 'white',
            minWidth: '1150px', // ancho mínimo: 1150px vs 1400px anterior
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
              {/* Columna ACCIONES: también sticky a la derecha para que
                  los botones siempre estén accesibles sin scrollear */}
              <th
                style={{
                  ...thS2,
                  textAlign: 'center',
                  width: '170px',
                  minWidth: '170px',
                  position: 'sticky',
                  right: 0,
                  zIndex: 4,
                  boxShadow: '-3px 0 6px rgba(0,0,0,0.12)',
                }}
              >
                ACCIONES
              </th>
            </tr>
          </thead>
          <tbody>
            {visibles.map((f, idx) => {
              const claseExtra = typeof classNameFila === 'function' ? classNameFila(f) : ''
              return (
                <tr
                  key={f.id ?? idx}
                  className={claseExtra}
                  style={{ borderBottom: '1px solid #f1f5f9' }}
                >
                  {columnas.map((c, i) => (
                    <td
                      key={c.key}
                      style={{
                        ...(i === 0 ? tdSticky : tdS2),
                        textAlign: c.align || 'left',
                        fontWeight: c.bold ? 700 : 400,
                        // Fila par con fondo alterno muy sutil
                        backgroundColor:
                          i === 0 ? undefined : idx % 2 === 1 ? '#fafbfc' : 'white',
                      }}
                    >
                      {typeof c.render === 'function'
                        ? c.render(f)
                        : c.valor
                          ? valorDe(c, f)
                          : f[c.key]}
                    </td>
                  ))}
                  {/* ACCIONES sticky a la derecha */}
                  <td
                    style={{
                      ...tdS2,
                      textAlign: 'center',
                      width: '170px',
                      minWidth: '170px',
                      position: 'sticky',
                      right: 0,
                      zIndex: 2,
                      backgroundColor: idx % 2 === 1 ? '#fafbfc' : 'white',
                      boxShadow: '-3px 0 6px rgba(0,0,0,0.08)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        gap: '4px',
                        justifyContent: 'center',
                        alignItems: 'center',
                      }}
                    >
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
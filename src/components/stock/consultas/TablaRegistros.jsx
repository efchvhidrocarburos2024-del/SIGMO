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

export default function TablaRegistros({ columnas, filas, cargando, vacioTexto, renderAcciones }) {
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
  const visibles = ordenadas.slice(paginaSegura * TAM_PAGINA, paginaSegura * TAM_PAGINA + TAM_PAGINA)

  const clicar = (key, tipo) => {
    if (!tipo) return
    setOrden((o) => (o.key === key ? { key, dir: o.dir === 1 ? -1 : 1 } : { key, dir: 1 }))
    setPagina(0)
  }

  if (cargando) return <p style={{ padding: '40px', textAlign: 'center', color: '#6b7280' }}>Cargando registros…</p>
  if (!ordenadas.length) return <p style={{ padding: '40px', textAlign: 'center', color: '#6b7280' }}>{vacioTexto}</p>

  return (
    <div>
      <div style={{ overflowX: 'auto', border: '1px solid #e5e7eb', borderRadius: '10px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', backgroundColor: 'white' }}>
          <thead style={{ backgroundColor: '#0033A0', color: 'white' }}>
            <tr>
              {columnas.map((c) => (
                <th key={c.key} style={{ ...thS, textAlign: c.align || 'left' }} onClick={() => clicar(c.key, c.tipo)}>
                  {c.label}{c.tipo ? (orden.key === c.key ? (orden.dir === 1 ? ' ▲' : ' ▼') : ' ⇅') : ''}
                </th>
              ))}
              {/* ✅ Columna de acciones con ancho fijo para 3 botones por fila */}
              <th style={{ ...thS, textAlign: 'center', width: '128px', minWidth: '128px' }}>ACCIONES</th>
            </tr>
          </thead>
          <tbody>
            {visibles.map((f) => (
              <tr key={f.id} style={{ borderBottom: '1px solid #eee' }}>
                {columnas.map((c) => (
                  <td key={c.key} style={{ ...tdS, textAlign: c.align || 'left', fontWeight: c.bold ? 700 : 400 }}>
                    {typeof c.render === 'function' ? c.render(f) : (c.valor ? valorDe(c, f) : f[c.key])}
                  </td>
                ))}
                {/* ✅ Contenedor de 112px → caben exactamente 3 botones (32px c/u + 2 gaps de 6px) */}
                <td style={{ ...tdS, textAlign: 'center', width: '128px', minWidth: '128px' }}>
                  <div style={{
                    display: 'flex', flexWrap: 'wrap', gap: '6px', justifyContent: 'center',
                    width: '112px', margin: '0 auto',
                  }}>
                    {typeof renderAcciones === 'function' ? renderAcciones(f) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', fontSize: '13px', color: '#6b7280' }}>
        <span>{ordenadas.length} registro(s) · página {paginaSegura + 1} de {totalPaginas}</span>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button disabled={paginaSegura === 0} onClick={() => setPagina(p => p - 1)}
            style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #d1d5db', background: 'white', cursor: paginaSegura === 0 ? 'not-allowed' : 'pointer', opacity: paginaSegura === 0 ? 0.5 : 1 }}>← Anterior</button>
          <button disabled={paginaSegura >= totalPaginas - 1} onClick={() => setPagina(p => p + 1)}
            style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #d1d5db', background: 'white', cursor: paginaSegura >= totalPaginas - 1 ? 'not-allowed' : 'pointer', opacity: paginaSegura >= totalPaginas - 1 ? 0.5 : 1 }}>Siguiente →</button>
        </div>
      </div>
    </div>
  )
}
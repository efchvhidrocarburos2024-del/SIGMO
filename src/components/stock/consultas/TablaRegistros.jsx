import { useState, useMemo } from 'react'
import { thS, tdS } from '../../../utils/stock'

const TAM_PAGINA = 50

export default function TablaRegistros({ columnas, filas, cargando, vacioTexto, renderAcciones }) {
  const [orden, setOrden] = useState({ key: null, dir: 1 })
  const [pagina, setPagina] = useState(0)

  const ordenadas = useMemo(() => {
    if (!orden.key) return filas
    const col = columnas.find((c) => c.key === orden.key)
    const copiar = [...filas]
    copiar.sort((a, b) => {
      const va = col?.valor ? col.valor(a) : a[orden.key]
      const vb = col?.valor ? col.valor(b) : b[orden.key]
      if (col?.tipo === 'num') return (Number(va) || 0) - (Number(vb) || 0)
      if (col?.tipo === 'fecha') return new Date(va || 0) - new Date(vb || 0)
      return String(va ?? '').localeCompare(String(vb ?? ''), 'es')
    })
    return orden.dir === 1 ? copiar : copiar.reverse()
  }, [filas, orden, columnas])

  const totalPaginas = Math.max(1, Math.ceil(ordenadas.length / TAM_PAGINA))
  const visibles = ordenadas.slice(pagina * TAM_PAGINA, pagina * TAM_PAGINA + TAM_PAGINA)

  const clicar = (key, tipo) => {
    if (!tipo) return
    setOrden((o) => (o.key === key ? { key, dir: o.dir === 1 ? -1 : 1 } : { key, dir: 1 }))
    setPagina(0)
  }

  if (cargando) {
    return <p style={{ padding: '40px', textAlign: 'center', color: '#6b7280' }}>Cargando registros…</p>
  }
  if (!ordenadas.length) {
    return <p style={{ padding: '40px', textAlign: 'center', color: '#6b7280' }}>{vacioTexto}</p>
  }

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
              <th style={{ ...thS, textAlign: 'center' }}>ACCIONES</th>
            </tr>
          </thead>
          <tbody>
            {visibles.map((f) => (
              <tr key={f.id} style={{ borderBottom: '1px solid #eee' }}>
                {columnas.map((c) => (
                  <td key={c.key} style={{ ...tdS, textAlign: c.align || 'left', fontWeight: c.bold ? 700 : 400 }}>
                    {c.render ? c.render(f) : (c.valor ? c.valor(f) : f[c.key])}
                  </td>
                ))}
                <td style={{ ...tdS, textAlign: 'center' }}>
                  <div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'center' }}>
                    {renderAcciones(f)}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', fontSize: '13px', color: '#6b7280' }}>
        <span>{ordenadas.length} registro(s) · página {pagina + 1} de {totalPaginas}</span>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button disabled={pagina === 0} onClick={() => setPagina(p => p - 1)}
            style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #d1d5db', background: 'white', cursor: pagina === 0 ? 'not-allowed' : 'pointer', opacity: pagina === 0 ? 0.5 : 1 }}>← Anterior</button>
          <button disabled={pagina >= totalPaginas - 1} onClick={() => setPagina(p => p + 1)}
            style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #d1d5db', background: 'white', cursor: pagina >= totalPaginas - 1 ? 'not-allowed' : 'pointer', opacity: pagina >= totalPaginas - 1 ? 0.5 : 1 }}>Siguiente →</button>
        </div>
      </div>
    </div>
  )
}
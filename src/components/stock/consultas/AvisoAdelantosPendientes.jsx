import { useState, useEffect } from 'react'
import { supabase } from '../../../supabase'
import { obtenerAdelantosPendientes, fmtGLS } from '../../../utils/stock'

export default function AvisoAdelantosPendientes({ idPlanta, fechaInicio, fechaFin, onDescontar }) {
  const [adelantos, setAdelantos] = useState([])

  useEffect(() => {
    let vivo = true
    obtenerAdelantosPendientes(supabase, idPlanta, fechaInicio, fechaFin).then((r) => { if (vivo) setAdelantos(r) })
    return () => { vivo = false }
  }, [idPlanta, fechaInicio, fechaFin])

  if (!adelantos.length) return null
  const total = adelantos.reduce((s, a) => s + Number(a.cantidad || 0), 0)

  return (
    <div style={{ gridColumn: '1 / -1', background: '#FFF7ED', border: '1px solid #FED7AA', borderRadius: '8px', padding: '10px 12px', fontSize: '12.5px', color: '#9A3412' }}>
      ⚠️ Este período tiene <strong>adelantos otorgados por {fmtGLS(total)} GLS</strong> ({adelantos.map((a) => a.referencia_proveedor || a.id.slice(0, 6)).join(', ')}).
      Se sugiere descontarlos de la cantidad base.
      {onDescontar && (
        <button onClick={() => onDescontar(total)} style={{ marginLeft: '10px', border: '1px solid #9A3412', background: 'white', color: '#9A3412', borderRadius: '6px', padding: '3px 10px', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer' }}>
          Aplicar descuento
        </button>
      )}
    </div>
  )
}
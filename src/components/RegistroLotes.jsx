import { useState, useEffect, useMemo } from 'react'
import { supabase } from '../supabase'
import toast from 'react-hot-toast'
import { PageHeader, Card, Input, Select, Boton } from './ui'

const AZUL = '#0033A0'
const GRIS = '#6B7280'
const MAX_POR_LOTE = 100000
const CANTIDAD_INUSUAL = 5000
const TASA_IGV = 1.18 // ✅ Factor IGV para convertir valor sin IGV → valor con IGV

const overlayS = { position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.55)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000, padding: '20px' }
const bloqueS = (bg, bd, color) => ({ background: bg, border: `1px solid ${bd}`, borderRadius: '8px', padding: '12px', fontSize: '13px', color, marginBottom: '12px' })

export default function RegistroLotes() {
  const [plantas, setPlantas] = useState([])
  const [idPlanta, setIdPlanta] = useState('')
  const [inicio, setInicio] = useState('')
  const [fin, setFin] = useState('')
  const [valorSinIgv, setValorSinIgv] = useState('')
  const [color, setColor] = useState('')
  const [cargando, setCargando] = useState(false)

  // ── Estado de la previsualización ──
  const [previewOpen, setPreviewOpen] = useState(false)
  const [conforme, setConforme] = useState(false)
  const [colisiones, setColisiones] = useState({ loading: false, conflictos: [], maxExistente: null })

  useEffect(() => {
    async function cargarPlantas() {
      const { data } = await supabase.from('plantas').select('*').order('nombre')
      if (data) {
        setPlantas(data)
        setIdPlanta(data[0]?.id_planta || '')
      }
    }
    cargarPlantas()
  }, [])

  const plantaSel = plantas.find((p) => p.id_planta === idPlanta)
  const prefijo = plantaSel?.codigo || ''
  const inicioNum = parseInt(inicio, 10)
  const finNum = parseInt(fin, 10)
  const cantidad = !isNaN(inicioNum) && !isNaN(finNum) && finNum >= inicioNum ? finNum - inicioNum + 1 : 0

  // ✅ Valor unitario con IGV (cálculo automático, se muestra con 4 decimales)
  const valorUnitarioConIgv = (parseFloat(valorSinIgv) || 0) * TASA_IGV
  const valorTotal = cantidad * valorUnitarioConIgv

  // ✅ El valor SIN IGV se muestra TAL CUAL lo escribió el usuario (0.098 -> "0.098")
  const valorIngresado = valorSinIgv.trim() === '' ? '0' : String(parseFloat(valorSinIgv))

  const expandidos = useMemo(() => {
    if (!prefijo || cantidad <= 0 || cantidad > MAX_POR_LOTE) return []
    const arr = []
    for (let n = inicioNum; n <= finNum; n++) arr.push(`${prefijo}-${n}`)
    return arr
  }, [prefijo, inicioNum, finNum, cantidad])

  // ── Validaciones de seguridad ──
  const validarForm = () => {
    if (!idPlanta) return 'Debe seleccionar una planta destino.'
    if (isNaN(inicioNum) || isNaN(finNum) || inicioNum <= 0 || finNum <= 0) return 'Los correlativos deben ser números enteros positivos.'
    if (finNum < inicioNum) return 'El correlativo "AL" (Fin) no puede ser menor que el "DEL" (Inicio).'
    const v = parseFloat(valorSinIgv)
    if (isNaN(v) || v < 0) return 'El valor sin IGV debe ser un número válido.'
    if (!color.trim()) return 'El color es obligatorio.'
    if (cantidad > MAX_POR_LOTE) return `Rango demasiado grande (máximo ${MAX_POR_LOTE} precintos por lote).`
    return null
  }

  // ── Abrir preview + chequeo de colisiones contra la BD ──
  const abrirPreview = async (e) => {
    e.preventDefault()
    const err = validarForm()
    if (err) return toast.error(err)

    setConforme(false)
    setPreviewOpen(true)
    setColisiones({ loading: true, conflictos: [], maxExistente: null })
    try {
      const { data } = await supabase
        .from('precintos')
        .select('correlativo, estado')
        .eq('id_planta', idPlanta)
        .like('correlativo', `${prefijo}-%`)
      const vivos = (data || []).filter((d) => !/^(ANUL|CANCEL)/i.test(d.estado || ''))
      const setVivos = new Set(vivos.map((v) => v.correlativo))
      const conflictos = expandidos.filter((c) => setVivos.has(c))
      const nums = vivos.map((v) => parseInt(String(v.correlativo).split('-').pop(), 10)).filter((n) => !isNaN(n))
      setColisiones({ loading: false, conflictos, maxExistente: nums.length ? Math.max(...nums) : null })
    } catch (e2) {
      setColisiones({ loading: false, conflictos: [], maxExistente: null })
      console.warn('No se pudo verificar colisiones:', e2?.message)
    }
  }

  const advertencias = useMemo(() => {
    const w = []
    if (colisiones.maxExistente !== null && inicioNum > colisiones.maxExistente + 1) {
      w.push(`Queda un hueco: el último correlativo existente es ${prefijo}-${colisiones.maxExistente} y empiezas en ${prefijo}-${inicioNum}.`)
    }
    if (cantidad > CANTIDAD_INUSUAL) w.push(`Cantidad inusualmente alta (${cantidad} precintos). Verifica contra el acta física.`)
    return w
  }, [colisiones.maxExistente, inicioNum, cantidad, prefijo])

  const puedeConfirmar = conforme && !colisiones.loading && colisiones.conflictos.length === 0 && cantidad > 0 && !cargando

  // ── Confirmar: llama a TU rpc existente ──
  const confirmarRegistro = async () => {
    if (!puedeConfirmar) return
    setCargando(true)
    const { data, error } = await supabase.rpc('fn_registrar_lote_precintos', {
      p_id_planta: idPlanta,
      p_correlativo_inicio: inicioNum,
      p_correlativo_fin: finNum,
      p_valor_sin_igv: parseFloat(valorSinIgv),
      p_color: color.trim(),
    })
    setCargando(false)
    if (error) {
      toast.error(error.message)
      return
    }
    toast.success(`¡Éxito! Se registraron ${data} precintos.`)
    setPreviewOpen(false)
    setInicio(''); setFin(''); setValorSinIgv(''); setColor('')
  }

  return (
    <div className="page-container" style={{ maxWidth: '500px' }}>
      <PageHeader titulo="Registro de Lotes" />

      <p style={{ color: 'var(--text-light)', fontSize: '14px', textAlign: 'center', marginBottom: '20px' }}>
        Analista de Operaciones
      </p>

      <Card>
        <form onSubmit={abrirPreview}>
          <Select
            label="Planta destino"
            value={idPlanta}
            onChange={(e) => setIdPlanta(e.target.value)}
            placeholder={null}
            options={plantas.map(p => ({ value: p.id_planta, label: `${p.nombre} (${p.codigo})` }))}
          />
          <Input label="Correlativo Inicio (DEL)" type="number" value={inicio} onChange={(e) => setInicio(e.target.value)} required />
          <Input label="Correlativo Fin (AL)" type="number" value={fin} onChange={(e) => setFin(e.target.value)} required />

          {/* ✅ step="any": permite cualquier cantidad de decimales (0.098, 0.0985, etc.) */}
          <Input
            label="Valor unitario sin IGV (US$)"
            type="number"
            step="any"
            min="0"
            value={valorSinIgv}
            onChange={(e) => setValorSinIgv(e.target.value)}
            placeholder="Ej. 0.098"
            required
          />

          <Input label="Color" type="text" value={color} onChange={(e) => setColor(e.target.value)} placeholder="Ej. Rojo" required />

          {/* ✅ Resumen con el valor TAL CUAL ingresado + cálculo con IGV */}
          {cantidad > 0 && (
            <div style={bloqueS('#F0F9FF', '#BAE6FD', '#0369A1')}>
              Se crearán <strong>{cantidad.toLocaleString('es-PE')}</strong> precintos:{' '}
              <strong>{inicioNum.toLocaleString('es-PE')}</strong> → <strong>{finNum.toLocaleString('es-PE')}</strong>
              {' · '}
              Valor unitario sin IGV: <strong>US$ {valorIngresado}</strong>
              {' · '}
              Valor unitario con IGV (18%): <strong>US$ {String(parseFloat(valorUnitarioConIgv.toFixed(6)))}</strong>
              {' · '}
              Valor total: <strong>US$ {valorTotal.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
            </div>
          )}

          <div className="form-actions">
            <Boton tipo="submit" variante="primary" disabled={cargando} style={{ width: '100%' }}>
              {cargando ? 'Guardando...' : '🔍 Previsualizar y Validar'}
            </Boton>
          </div>
        </form>
      </Card>

      {/* ══════════ MODAL DE PREVISUALIZACIÓN / CONFIRMACIÓN ══════════ */}
      {previewOpen && (
        <div style={overlayS}>
          <div style={{ backgroundColor: 'white', padding: '26px', borderRadius: '12px', width: '100%', maxWidth: '600px', maxHeight: '92vh', overflowY: 'auto' }}>
            <h3 style={{ margin: '0 0 4px', color: AZUL, fontSize: '20px' }}>🔍 Previsualización del Lote</h3>
            <p style={{ margin: '0 0 16px', fontSize: '12.5px', color: GRIS }}>
              Revisa contra el acta física. Aún no se ha escrito nada en la base de datos.
            </p>

            {/* A. Encabezado */}
            <div style={bloqueS('#F9FAFB', '#E5E7EB', '#374151')}>
              <strong>{plantaSel?.nombre}</strong> ({prefijo}) · Color: <strong>{color}</strong>
              <br />
              Valor unitario sin IGV: <strong>US$ {valorIngresado}</strong>
              {' · '}
              Valor unitario con IGV (18%): <strong>US$ {String(parseFloat(valorUnitarioConIgv.toFixed(6)))}</strong>
              <br />
              Fecha de recepción: <strong>hoy</strong> (la asigna el sistema al registrar)
            </div>

            {/* B. Expansión del rango */}
            <div style={bloqueS('#F0F9FF', '#BAE6FD', '#0369A1')}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800 }}>
                <span>{inicioNum.toLocaleString('es-PE')} → {finNum.toLocaleString('es-PE')}</span>
                <span>{cantidad.toLocaleString('es-PE')} precintos</span>
              </div>
              <div style={{ marginTop: '6px', color: GRIS, fontSize: '12px' }}>
                Muestra: {inicioNum}, {inicioNum + 1}, {inicioNum + 2} … {finNum - 1}, {finNum}
              </div>
              <div style={{ marginTop: '6px', fontWeight: 700 }}>
                Valor total del lote: US$ {valorTotal.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>

            {/* C. Verificaciones */}
            {colisiones.loading ? (
              <p style={{ fontSize: '13px', color: GRIS, marginBottom: '12px' }}>Verificando correlativos existentes…</p>
            ) : colisiones.conflictos.length > 0 ? (
              <div style={bloqueS('#FEE2E2', '#FCA5A5', '#991B1B')}>
                ⛔ <strong>{colisiones.conflictos.length} correlativo(s) ya existen</strong> en esta planta: {colisiones.conflictos.slice(0, 6).join(', ')}{colisiones.conflictos.length > 6 ? '…' : ''}.<br />
                Ajusta el rango y vuelve a previsualizar. No se puede confirmar con duplicados.
              </div>
            ) : (
              <div style={bloqueS('#DCFCE7', '#86EFAC', '#166534')}>
                ✅ Sin colisiones: el rango está libre en {plantaSel?.nombre}.
              </div>
            )}

            {advertencias.map((w, i) => (
              <div key={i} style={bloqueS('#FEF3C7', '#FDE68A', '#92400E')}>⚠️ {w}</div>
            ))}

            {/* D. Confirmación con responsabilidad */}
            <label style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', cursor: 'pointer', fontSize: '13px', background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '8px', padding: '12px' }}>
              <input type="checkbox" checked={conforme} onChange={(e) => setConforme(e.target.checked)} style={{ width: '18px', height: '18px', marginTop: '2px' }} />
              <span>Confirmo que los datos <strong>coinciden con el acta / recepción física</strong> del lote y que el rango de correlativos es correcto.</span>
            </label>

            <div style={{ display: 'flex', gap: '10px', marginTop: '18px' }}>
              <Boton variante="outline" onClick={() => setPreviewOpen(false)} style={{ flex: 1 }} disabled={cargando}>← Corregir datos</Boton>
              <Boton variante="success" onClick={confirmarRegistro} style={{ flex: 2 }} disabled={!puedeConfirmar}>
                {cargando ? 'Registrando…' : '✅ Confirmar y Registrar'}
              </Boton>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
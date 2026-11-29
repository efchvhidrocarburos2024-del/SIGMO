import { useState, useEffect, useRef } from 'react'
import { supabase } from '../supabase'
import toast from 'react-hot-toast'
import { registrarEvento } from '../utils/bitacora'

const AZUL = '#0033A0'
const COOLDOWN = 60
const MAX_INTENTOS = 5
// Supabase permite OTP de 6 a 10 dígitos según el proyecto; aceptamos el rango completo.
const DIGITOS_MIN = 6
const DIGITOS_MAX = 10

export default function RecuperarCodigo({ setPantalla, onVerificado }) {
  const [paso, setPaso] = useState(1)
  const [email, setEmail] = useState('')
  const [codigo, setCodigo] = useState('')
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  const [cooldown, setCooldown] = useState(0)
  const [intentos, setIntentos] = useState(0)
  const timerRef = useRef(null)

  useEffect(() => () => clearInterval(timerRef.current), [])

  const iniciarCooldown = () => {
    setCooldown(COOLDOWN)
    clearInterval(timerRef.current)
    timerRef.current = setInterval(() => {
      setCooldown((c) => {
        if (c <= 1) { clearInterval(timerRef.current); return 0 }
        return c - 1
      })
    }, 1000)
  }

  const validarEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
  const codigoValido = (c) => new RegExp(`^\\d{${DIGITOS_MIN},${DIGITOS_MAX}}$`).test(c)

  const enviarCodigo = async (e) => {
    e && e.preventDefault()
    setError('')
    if (!validarEmail(email)) return setError('Ingresa un correo electrónico válido.')
    setCargando(true)
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: false },
    })
    setCargando(false)
    if (error) {
      const msg = /rate limit|too many/i.test(error.message)
        ? 'Demasiados envíos seguidos. Espera un minuto e intenta de nuevo.'
        : 'No se pudo enviar el código. Intenta nuevamente.'
      setError(msg)
      return
    }
    registrarEvento({ accion: 'RECUP_SOLICITUD', detalle: `Solicitud de código de recuperación para ${email.trim()}`, usuario_id: null })
    setPaso(2)
    setIntentos(0)
    setCodigo('')
    iniciarCooldown()
    toast.success('Si el correo está registrado, te enviamos un código de validación.')
  }

  const verificarCodigo = async (e) => {
    e.preventDefault()
    setError('')
    if (!codigoValido(codigo)) return setError(`El código debe tener entre ${DIGITOS_MIN} y ${DIGITOS_MAX} dígitos.`)
    if (intentos >= MAX_INTENTOS) return setError('Demasiados intentos. Reenvía un código nuevo.')
    setCargando(true)
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: codigo, type: 'email' })
    setCargando(false)
    if (error) {
      setIntentos((i) => i + 1)
      const msg = /expired|invalid/i.test(error.message)
        ? 'Código incorrecto o expirado. Verifica o reenvía uno nuevo.'
        : 'No se pudo validar el código. Intenta nuevamente.'
      setError(msg)
      return
    }
    registrarEvento({ accion: 'RECUP_VERIFICADA', detalle: `Código OTP verificado para ${email.trim()}`, usuario_id: null })
    toast.success('Código validado. Define tu nueva contraseña.')
    onVerificado && onVerificado()
  }

  const inputStyle = { width: '100%', padding: '12px 14px', borderRadius: '8px', border: '1px solid #d1d5db', backgroundColor: '#fff', color: '#111827', fontSize: '14px', boxSizing: 'border-box' }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--gray-bg, #eef1f5)', padding: '20px' }}>
      <div style={{ width: '100%', maxWidth: '440px', backgroundColor: '#fbfcfe', borderRadius: '16px', boxShadow: '0 10px 30px rgba(0,51,160,0.10)', padding: '40px 36px', textAlign: 'center' }}>
        <img src="/logo-p.png" alt="Logo" onError={(e) => { e.currentTarget.style.display = 'none' }} style={{ height: '72px', margin: '0 auto 6px', display: 'block' }} />
        <h1 style={{ margin: '0 0 4px', fontSize: '24px', fontWeight: 900, color: AZUL }}>Recuperar Contraseña</h1>
        <p style={{ margin: '0 0 20px', fontSize: '13px', color: '#6b7280' }}>
          {paso === 1 ? 'Te enviaremos un código de validación a tu correo.' : `Ingresa el código de validación enviado a ${email}.`}
        </p>

        {error && (
          <div role="alert" style={{ marginBottom: '16px', padding: '10px 12px', borderRadius: '8px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '13px', fontWeight: 'bold', textAlign: 'left' }}>⚠️ {error}</div>
        )}

        {paso === 1 ? (
          <form onSubmit={enviarCodigo} style={{ textAlign: 'left' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', fontSize: '14px', textAlign: 'center' }}>Correo electrónico *</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@correo.com" autoComplete="email" style={{ ...inputStyle, marginBottom: '18px' }} />
            <button type="submit" disabled={cargando} style={{ width: '100%', padding: '14px', borderRadius: '8px', border: 'none', backgroundColor: AZUL, color: '#fff', fontSize: '15px', fontWeight: 'bold', cursor: cargando ? 'not-allowed' : 'pointer', opacity: cargando ? 0.7 : 1 }}>
              {cargando ? '⏳ Enviando…' : '📨 Enviar código de validación'}
            </button>
          </form>
        ) : (
          <form onSubmit={verificarCodigo} style={{ textAlign: 'left' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', fontSize: '14px', textAlign: 'center' }}>Código de validación *</label>
            <input
              type="text" inputMode="numeric" maxLength={DIGITOS_MAX} value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, '').slice(0, DIGITOS_MAX))}
              placeholder="••••••••" autoComplete="one-time-code"
              style={{ ...inputStyle, marginBottom: '18px', textAlign: 'center', fontSize: '22px', letterSpacing: '6px', fontWeight: 800 }}
            />
            <button type="submit" disabled={cargando || intentos >= MAX_INTENTOS} style={{ width: '100%', padding: '14px', borderRadius: '8px', border: 'none', backgroundColor: AZUL, color: '#fff', fontSize: '15px', fontWeight: 'bold', cursor: cargando || intentos >= MAX_INTENTOS ? 'not-allowed' : 'pointer', opacity: cargando || intentos >= MAX_INTENTOS ? 0.7 : 1 }}>
              {cargando ? '⏳ Validando…' : '✅ Validar código'}
            </button>
            <button type="button" onClick={enviarCodigo} disabled={cooldown > 0 || cargando} style={{ width: '100%', marginTop: '10px', padding: '12px', borderRadius: '8px', border: `1px solid ${AZUL}`, backgroundColor: 'transparent', color: AZUL, fontSize: '13px', fontWeight: 'bold', cursor: cooldown > 0 ? 'not-allowed' : 'pointer', opacity: cooldown > 0 ? 0.6 : 1 }}>
              {cooldown > 0 ? `📨 Reenviar código en ${cooldown}s` : '📨 Reenviar código'}
            </button>
            <p style={{ marginTop: '12px', fontSize: '12px', color: '#9ca3af' }}>
              El código vence en 10 minutos. Intentos restantes: {Math.max(0, MAX_INTENTOS - intentos)}.
            </p>
          </form>
        )}

        <button onClick={() => setPantalla('')} style={{ marginTop: '16px', padding: '10px 18px', borderRadius: '8px', border: `1px solid ${AZUL}`, backgroundColor: 'transparent', color: AZUL, fontSize: '14px', fontWeight: 'bold', cursor: 'pointer' }}>
          ← Volver al Login
        </button>
      </div>
    </div>
  )
}
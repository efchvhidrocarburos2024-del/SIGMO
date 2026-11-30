import { useState, useEffect } from 'react'
import { supabase } from '../supabase'
import toast from 'react-hot-toast'

const AZUL = '#0033A0'
const CYAN = '#00AEEF'

export default function ForgotPasswordOtp({ setPantalla }) {
  const [email, setEmail] = useState('')
  const [codigo, setCodigo] = useState('')
  const [paso, setPaso] = useState('email') // 'email' | 'otp'
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  const [segundos, setSegundos] = useState(0)
  const [intentos, setIntentos] = useState(5)

  // Countdown para reenvío
  useEffect(() => {
    if (segundos <= 0) return
    const t = setTimeout(() => setSegundos(s => s - 1), 1000)
    return () => clearTimeout(t)
  }, [segundos])

  const validarEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)

  // PASO 1: Enviar código OTP
  const enviarCodigo = async (e) => {
    e.preventDefault()
    setError('')
    
    if (!validarEmail(email)) {
      setError('Ingresa un correo electrónico válido.')
      return
    }

    setCargando(true)
    try {
      // signInWithOtp envía un código de 6 dígitos (no un enlace)
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          shouldCreateUser: false, // No crear usuario si no existe
          emailRedirectTo: window.location.origin
        }
      })

      if (error) {
        if (error.message.includes('not found') || error.message.includes('no user')) {
          setError('El correo no está registrado en el sistema.')
        } else {
          setError(error.message || 'No se pudo enviar el código.')
        }
        return
      }

      setPaso('otp')
      setSegundos(60) // 60 segundos para reenviar
      setIntentos(5)
      toast.success('Código enviado a tu correo')
    } catch (err) {
      setError('Error de conexión. Intenta nuevamente.')
    } finally {
      setCargando(false)
    }
  }

  // PASO 2: Validar código OTP
  const validarCodigo = async (e) => {
    e.preventDefault()
    setError('')

    if (codigo.length !== 6) {
      setError('El código debe tener 6 dígitos.')
      return
    }

    setCargando(true)
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: codigo,
        type: 'email'
      })

      if (error) {
        if (error.message.includes('expired') || error.message.includes('invalid')) {
          setError('El código es inválido o expiró. Solicita uno nuevo.')
          setIntentos(i => Math.max(0, i - 1))
        } else if (error.message.includes('rate limit')) {
          setError('Demasiados intentos. Espera unos minutos.')
          setIntentos(0)
        } else {
          setError('Código incorrecto. Intenta de nuevo.')
          setIntentos(i => Math.max(0, i - 1))
        }
        return
      }

      // ✅ Código válido → crear sesión → ir a ResetPassword
      toast.success('Código validado correctamente')
      setPantalla('reset')
    } catch (err) {
      setError('Error al validar el código.')
    } finally {
      setCargando(false)
    }
  }

  const inputStyle = {
    width: '100%',
    padding: '12px 14px',
    borderRadius: '8px',
    border: '1px solid #d1d5db',
    backgroundColor: '#ffffff',
    color: '#111827',
    fontSize: '14px',
    boxSizing: 'border-box'
  }

  // ─────────────────────────────────────────────────────────
  // UI: Paso 2 - Ingresar código OTP
  // ─────────────────────────────────────────────────────────
  if (paso === 'otp') {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--gray-bg, #eef1f5)', padding: '20px' }}>
        <style>{`
          .otp-input::placeholder { color: #9ca3af; }
          .otp-input:focus { outline: none; border-color: ${CYAN} !important; box-shadow: 0 0 0 3px rgba(0,174,239,0.18); }
        `}</style>
        <div style={{ width: '100%', maxWidth: '440px', backgroundColor: '#fbfcfe', borderRadius: '16px', boxShadow: '0 10px 30px rgba(0,51,160,0.10)', padding: '40px 36px', textAlign: 'center' }}>
          <div style={{ fontSize: '52px', marginBottom: '6px' }}>🔢</div>
          <h1 style={{ margin: '0 0 6px', fontSize: '26px', fontWeight: 900, color: AZUL }}>Recuperar Contraseña</h1>
          <p style={{ margin: '0 0 24px', fontSize: '14px', color: '#6b7280' }}>
            Ingresa el código de validación enviado a<br />
            <strong>{email}</strong>
          </p>

          {error && (
            <div style={{ marginBottom: '16px', padding: '10px 12px', borderRadius: '8px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '13px', fontWeight: 'bold', textAlign: 'left' }}>
              ⚠️ {error}
            </div>
          )}

          <form onSubmit={validarCodigo} style={{ textAlign: 'left' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', fontSize: '14px', color: '#111827', textAlign: 'center' }}>
              Código de validación <span style={{ color: '#dc2626' }}>*</span>
            </label>
            <input
              className="otp-input"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))}
              placeholder="• • • • • •"
              style={{
                ...inputStyle,
                fontSize: '24px',
                letterSpacing: '12px',
                textAlign: 'center',
                marginBottom: '20px',
                fontFamily: 'monospace'
              }}
              autoFocus
            />

            <button
              type="submit"
              disabled={cargando || intentos === 0 || codigo.length !== 6}
              style={{
                width: '100%',
                padding: '14px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: AZUL,
                color: '#fff',
                fontSize: '15px',
                fontWeight: 'bold',
                cursor: cargando || intentos === 0 ? 'not-allowed' : 'pointer',
                opacity: cargando || intentos === 0 ? 0.7 : 1,
                marginBottom: '12px'
              }}
            >
              {cargando ? '⏳ Validando...' : '✅ Validar código'}
            </button>
          </form>

          <button
            onClick={enviarCodigo}
            disabled={segundos > 0 || cargando || intentos === 0}
            style={{
              width: '100%',
              padding: '12px',
              borderRadius: '8px',
              border: '1px solid #d1d5db',
              backgroundColor: '#fff',
              color: segundos > 0 ? '#9ca3af' : AZUL,
              fontSize: '14px',
              fontWeight: 'bold',
              cursor: segundos > 0 || intentos === 0 ? 'not-allowed' : 'pointer',
              marginBottom: '12px'
            }}
          >
            {segundos > 0 ? `📨 Reenviar código en ${segundos}s` : '📨 Reenviar código'}
          </button>

          <p style={{ margin: '0 0 16px', fontSize: '12px', color: '#9ca3af' }}>
            Intentos restantes: {intentos}
          </p>

          <button
            onClick={() => { setPaso('email'); setCodigo(''); setError('') }}
            style={{
              padding: '10px 18px',
              borderRadius: '8px',
              border: `1px solid ${AZUL}`,
              backgroundColor: 'transparent',
              color: AZUL,
              fontSize: '14px',
              fontWeight: 'bold',
              cursor: 'pointer'
            }}
          >
            ← Cambiar correo
          </button>
        </div>
      </div>
    )
  }

  // ─────────────────────────────────────────────────────────
  // UI: Paso 1 - Ingresar email
  // ─────────────────────────────────────────────────────────
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--gray-bg, #eef1f5)', padding: '20px' }}>
      <style>{`
        .fp-input::placeholder { color: #9ca3af; }
        .fp-input:focus { outline: none; border-color: ${CYAN} !important; box-shadow: 0 0 0 3px rgba(0,174,239,0.18); }
      `}</style>
      <div style={{ width: '100%', maxWidth: '440px', backgroundColor: '#fbfcfe', borderRadius: '16px', boxShadow: '0 10px 30px rgba(0,51,160,0.10)', padding: '40px 36px', textAlign: 'center' }}>
        <div style={{ fontSize: '52px', marginBottom: '6px' }}>🔐</div>
        <h1 style={{ margin: '0 0 6px', fontSize: '26px', fontWeight: 900, color: AZUL }}>Recuperar Contraseña</h1>
        <p style={{ margin: '0 0 24px', fontSize: '14px', color: '#6b7280' }}>Te enviaremos un código de validación a tu correo</p>

        {error && (
          <div style={{ marginBottom: '16px', padding: '10px 12px', borderRadius: '8px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '13px', fontWeight: 'bold', textAlign: 'left' }}>
            ⚠️ {error}
          </div>
        )}

        <form onSubmit={enviarCodigo} style={{ textAlign: 'left' }}>
          <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', fontSize: '14px', color: '#111827', textAlign: 'center' }}>
            Correo electrónico <span style={{ color: '#dc2626' }}>*</span>
          </label>
          <input
            className="fp-input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="tu@correo.com"
            autoComplete="email"
            style={{ ...inputStyle, marginBottom: '20px' }}
          />
          <button
            type="submit"
            disabled={cargando}
            style={{
              width: '100%',
              padding: '14px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: AZUL,
              color: '#fff',
              fontSize: '15px',
              fontWeight: 'bold',
              cursor: cargando ? 'not-allowed' : 'pointer',
              opacity: cargando ? 0.7 : 1
            }}
          >
            {cargando ? '⏳ Enviando...' : '📨 Enviar código de validación'}
          </button>
        </form>

        <button
          onClick={() => setPantalla('')}
          style={{
            marginTop: '16px',
            padding: '10px 18px',
            borderRadius: '8px',
            border: `1px solid ${AZUL}`,
            backgroundColor: 'transparent',
            color: AZUL,
            fontSize: '14px',
            fontWeight: 'bold',
            cursor: 'pointer'
          }}
        >
          ← Volver al Login
        </button>
      </div>
    </div>
  )
}
import { Boton } from './ui'

const AZUL = '#0033A0'

export default function EnlaceInvalido({ codigo, descripcion, onReintentar, onLogin }) {
  const esExpirado = /otp_expired|expired|invalid/i.test(`${codigo} ${descripcion}`)
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--gray-bg, #eef1f5)', padding: '20px' }}>
      <div style={{ width: '100%', maxWidth: '460px', backgroundColor: '#fbfcfe', borderRadius: '16px', boxShadow: '0 10px 30px rgba(0,51,160,0.10)', padding: '40px 36px', textAlign: 'center' }}>
        <div style={{ fontSize: '52px', marginBottom: '10px' }}>⏳</div>
        <h1 style={{ margin: '0 0 8px', fontSize: '24px', fontWeight: 900, color: AZUL }}>
          {esExpirado ? 'Enlace inválido o expirado' : 'No se pudo validar el enlace'}
        </h1>
        <p style={{ margin: '0 0 18px', fontSize: '14px', color: '#6b7280', lineHeight: 1.5 }}>
          {esExpirado
            ? 'Los enlaces de recuperación son de un solo uso y vencen pronto. Si tu correo corporativo lo abrió automáticamente, es posible que ya se haya consumido. Solicita uno nuevo y ábrelo enseguida, una sola vez.'
            : (descripcion || 'El enlace de autenticación no es válido.')}
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <Boton variante="primary" onClick={onReintentar} style={{ width: '100%' }}>📨 Solicitar enlace nuevo</Boton>
          <Boton variante="outline" onClick={onLogin} style={{ width: '100%' }}>← Volver al Login</Boton>
        </div>
      </div>
    </div>
  )
}
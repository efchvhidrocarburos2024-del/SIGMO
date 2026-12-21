// src/components/stock/DashboardCuotas.jsx
import { useState } from 'react'
import VistaPorTerminal from './VistaPorTerminal'
import VistaPorAsesor from './VistaPorAsesor'

const AZUL = '#0033A0'

export default function DashboardCuotas({ rol, permisos }) {
  const [tab, setTab] = useState('terminal')

  const tabStyle = (activo) => ({
    padding: '12px 24px', fontSize: '14px', fontWeight: 700, cursor: 'pointer',
    background: activo ? AZUL : 'white',
    color: activo ? 'white' : '#6b7280',
    border: 'none',
    borderBottom: `3px solid ${activo ? AZUL : 'transparent'}`,
    borderRadius: '8px 8px 0 0', transition: 'all 0.2s',
  })

  return (
    <div style={{ maxWidth: '100%', margin: '0 auto' }}>
      {/* Tabs */}
      <div style={{ display: 'flex', gap: '4px', borderBottom: '2px solid #e5e7eb', marginBottom: '20px' }}>
        <button style={tabStyle(tab === 'terminal')} onClick={() => setTab('terminal')}>
          📋 Por Terminal
        </button>
        <button style={tabStyle(tab === 'asesor')} onClick={() => setTab('asesor')}>
          👤 Por Asesor
        </button>
      </div>

      {tab === 'terminal'
        ? <VistaPorTerminal rol={rol} permisos={permisos} />
        : <VistaPorAsesor rol={rol} permisos={permisos} />}
    </div>
  )
}
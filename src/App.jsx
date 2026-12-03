import React, { useState } from 'react'
import { CareerProvider, useCareer } from './context/CareerContext'
import { ToastProvider } from './context/ToastContext'
import Toasts from './components/Toasts'
import Navbar from './components/Navbar'
import CareerSelector from './components/CareerSelector'
import Squad from './pages/Squad'
import Pitch from './pages/Pitch'
import Interests from './pages/Interests'
import Academy from './pages/Academy'
import Vitrina from './pages/Vitrina'
import ErrorBoundary from './components/ErrorBoundary'
import NationalTeam from './pages/NationalTeam'

function InnerApp(){
  const [tab, setTab] = useState('squad')
  const [mode, setMode] = useState('club')
  const { current } = useCareer()

  React.useEffect(()=>{
    console.log('[App] current changed:', !!current, current && current.id, 'tab:', tab)
    setMode('club')
  },[current?.id])

  return (
    <div className="app-root">
      <ErrorBoundary>
        <Navbar
          mode={mode}
          chartTab={tab}
          onToggleMode={()=>setMode(previous => previous === 'club' ? 'national' : 'club')}
        />
        <div className="top-controls">
          {current ? <CareerSelector /> : null}
          {current && mode === 'club' && (
            <div className="tabs">
              <button onClick={() => setTab('squad')} className={tab==='squad'? 'active':''}>Plantilla</button>
              <button onClick={() => setTab('pitch')} className={tab==='pitch'? 'active':''}>XI / Alineación</button>
              <button onClick={() => setTab('interests')} className={tab==='interests'? 'active':''}>Intereses</button>
              <button onClick={() => setTab('academy')} className={tab==='academy'? 'active':''}>{current?.academyName || 'Cantera'}</button>
              <button onClick={() => setTab('vitrina')} className={tab==='vitrina'? 'active':''}>Vitrina</button>
            </div>
          )}
        </div>

        <main className="main-area">
          {!current && (
            <div className="panel" style={{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',minHeight:260}}>
              <h2>Crear o cargar una carrera</h2>
              <p style={{color:'var(--muted)'}}>Crea una nueva carrera o importa una existente para continuar.</p>
              <CareerSelector compact={false} />
            </div>
          )}
          {current && mode === 'club' && tab === 'squad' && <Squad />}
          {current && mode === 'club' && tab === 'pitch' && <Pitch />}
          {current && mode === 'club' && tab === 'interests' && <Interests />}
          {current && mode === 'club' && tab === 'academy' && <Academy />}
          {current && mode === 'club' && tab === 'vitrina' && <Vitrina />}
          {current && mode === 'national' && <NationalTeam />}
        </main>
      </ErrorBoundary>
    </div>
  )
}

export default function App(){
  return (
    <CareerProvider>
      <ToastProvider>
        <InnerApp />
        <Toasts />
      </ToastProvider>
    </CareerProvider>
  )
}

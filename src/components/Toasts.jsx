import React from 'react'
import { useToast } from '../context/ToastContext'

export default function Toasts(){
  const { toasts } = useToast()
  return (
    <div style={{position:'fixed',right:16,top:16,zIndex:999,display:'flex',flexDirection:'column',gap:8}}>
      {toasts.map(t=> (
        <div key={t.id} style={{background:'rgba(0,0,0,0.6)',padding:'8px 12px',borderRadius:6,color:'#fff',boxShadow:'0 2px 8px rgba(0,0,0,0.4)'}}>{t.message}</div>
      ))}
    </div>
  )
}

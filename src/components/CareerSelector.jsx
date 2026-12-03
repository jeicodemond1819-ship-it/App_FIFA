import React, { useState, useRef } from 'react'
import { useCareer } from '../context/CareerContext'
import { useToast } from '../context/ToastContext'
import { MAX_SQUAD_PLAYERS } from '../utils/rosterLimits'

export default function CareerSelector({compact=true}){
  const {careers, currentId, current, setCurrentId, createCareer, deleteCareer, saveCareer, clearAllCareers} = useCareer()
  const [name, setName] = useState('')
  const fileRef = useRef()

  const { showToast } = useToast()

  function exportCareer(){
    if(!currentId) return showToast('Selecciona una carrera')
    const data = careers[currentId]
    const blob = new Blob([JSON.stringify(data, null, 2)], {type:'application/json'})
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${data.name || 'career'}.fcm.json`
    a.click()
    URL.revokeObjectURL(url)
    showToast('Carrera exportada')
  }

  function importCareerFromFile(file){
    const r = new FileReader()
    r.onload = ()=>{
      try{
        const data = JSON.parse(r.result)
        const importedCareers = Array.isArray(data)
          ? data
          : typeof data === 'object' && data !== null &&
            Object.keys(data).length > 0 &&
            Object.keys(data).every(key => data[key] && data[key].name)
            ? Object.values(data)
            : [data]
        const hasOverLimitRoster = importedCareers.some(career =>
          Array.isArray(career?.players) && career.players.length > MAX_SQUAD_PLAYERS
        )
        if(hasOverLimitRoster){
          showToast(`La importación supera el límite de ${MAX_SQUAD_PLAYERS} jugadores de plantilla.`)
          return
        }
        // support array of careers, object map, or single career
        if(Array.isArray(data)){
          const ids = []
          data.forEach(item=>{
            const id = Date.now().toString() + Math.random().toString(36).slice(2,6)
            item.id = id
            saveCareer(id, item)
            ids.push(id)
          })
          if(ids.length) setCurrentId(ids[0])
        } else if(typeof data === 'object' && data !== null){
          // if object has multiple keys that look like careers
          const keys = Object.keys(data)
          if(keys.length && keys.every(k=> data[k] && data[k].name)){
            // assume map
            const ids = []
            keys.forEach(k=>{
              const item = data[k]
              const id = Date.now().toString() + Math.random().toString(36).slice(2,6)
              item.id = id
              saveCareer(id, item)
              ids.push(id)
            })
            if(ids.length) setCurrentId(ids[0])
          } else {
            const id = Date.now().toString()
            data.id = id
            saveCareer(id, data)
            setCurrentId(id)
          }
        }
        showToast('Carrera(s) importada(s)')
      }catch(e){ alert('Archivo inválido') }
    }
    r.readAsText(file)
  }

  function exportAll(){
    const blob = new Blob([JSON.stringify(careers, null, 2)], {type:'application/json'})
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `fcm-careers-all.json`
    a.click()
    URL.revokeObjectURL(url)
    showToast('Todas las carreras exportadas')
  }

  function clearAll(){
    if(!confirm('¿Borrar todas las carreras? Esta acción no se puede deshacer.')) return
    clearAllCareers()
    showToast('Todas las carreras borradas')
  }

  if(current && compact){
    return (
      <div className="career-selector career-selector--compact panel">
        <div className="career-selector__actions">
          <div className="career-selector__name" style={{fontWeight:700}}>{current.name}</div>
          <button className="icon-btn" title="Guardar" onClick={()=>{ saveCareer(current.id, current); showToast('Carrera guardada') }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M5 5v14h14V7.5L16.5 5H5zM12 3v6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </button>
          <button className="icon-btn" title="Salir" onClick={()=>{ if(confirm('Salir de la carrera actual?')){ setCurrentId(null); showToast('Saliendo a selector de carreras') } }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/><path d="M16 17l5-5-5-5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/><path d="M21 12H9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </button>
          <button className="icon-btn" title="Eliminar carrera" onClick={()=>{ if(confirm(`¿Eliminar la carrera ${current.name}?`)){ deleteCareer(current.id); showToast('Carrera eliminada') } }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 6h18" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/><path d="M8 6V4h8v2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/><path d="M6 6l1.2 13h9.6L18 6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </button>
          <button className="icon-btn" title="Exportar" onClick={exportCareer}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 3v12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/><path d="M8 11l4-4 4 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/><path d="M21 21H3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </button>
          <button className="icon-btn" title="Importar" onClick={()=>fileRef.current.click()}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/><path d="M7 10l5-5 5 5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/><path d="M12 5v12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </button>
        </div>
        <input ref={fileRef} type="file" accept="application/json" style={{display:'none'}} onChange={e=>{ if(e.target.files[0]) importCareerFromFile(e.target.files[0]) }} />
      </div>
    )
  }

  return (
    <div className="career-selector panel" style={{display:'flex',flexDirection:'column',gap:8}}>
      <div style={{display:'grid',gap:6}}>
        {Object.values(careers).map(c => (
          <div key={c.id} style={{display:'flex',alignItems:'center',gap:8,justifyContent:'space-between',padding:'8px 10px',borderRadius:8,background:'rgba(255,255,255,0.02)'}}>
            <button type="button" onClick={()=>setCurrentId(c.id)} style={{background:'transparent',border:'none',color:'#e6eef8',textAlign:'left',flex:1}}>{c.name}</button>
            <button type="button" onClick={()=>{ if(confirm(`¿Eliminar la carrera ${c.name}?`)){ deleteCareer(c.id); showToast('Carrera eliminada') } }}>Eliminar</button>
          </div>
        ))}
      </div>
      <select value={currentId||''} onChange={(e)=>setCurrentId(e.target.value)}>
        <option value="">-- Seleccionar carrera --</option>
        {Object.values(careers).map(c=> (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>
      <div style={{display:'flex',gap:8}}>
        <input placeholder="Nombre nueva carrera" value={name} onChange={e=>setName(e.target.value)} />
        <button onClick={()=>{if(name.trim()){console.log('[CareerSelector] creating career', name); createCareer(name);setName(''); showToast('Carrera creada')}}}>Crear</button>
      </div>
      <div style={{display:'flex',gap:8}}>
        {currentId && <button onClick={()=>{ if(confirm('¿Eliminar la carrera seleccionada?')){ deleteCareer(currentId); showToast('Carrera eliminada') } }}>Eliminar carrera</button>}
        <input ref={fileRef} type="file" accept="application/json" style={{display:'none'}} onChange={e=>{ if(e.target.files[0]) importCareerFromFile(e.target.files[0]) }} />
        <button onClick={()=>fileRef.current.click()}>Importar</button>
        <button onClick={exportCareer}>Exportar carrera</button>
        <button onClick={exportAll}>Exportar todo</button>
        <button onClick={clearAll} style={{background:'transparent',color:'#ff6b6b',border:'1px solid rgba(255,0,0,0.08)'}}>Borrar todo</button>
      </div>
    </div>
  )
}

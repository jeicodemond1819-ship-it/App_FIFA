import React, { useState } from 'react'
import { useCareer } from '../context/CareerContext'
import { useToast } from '../context/ToastContext'
import {fallbackPlayerPhoto, getPlayerPhoto, readPlayerPhoto} from '../utils/playerPhoto'
import CountryPicker from './CountryPicker'
import { MAX_SQUAD_PLAYERS } from '../utils/rosterLimits'

export default function PlayerForm({onClose, onAdd, disableNumber, checkNumberConflict = !disableNumber, showCurrentClub = false, initialData = {}, origin = 'original', catalogId = null}){
  const { current, addPlayer } = useCareer()
  const { showToast } = useToast()
  const [numberConflict, setNumberConflict] = useState(null)
  const [form, setForm] = useState(() => ({
    name:'', number:'', age:'', position:'', position2:'', nationality:'', currentClub:'', rating:75, potential:75, potentialNote:'', foot:'R', value:0,
    ...initialData,
  }))

  function submit(e, forceReassign = false){
    e.preventDefault()
    // basic validation
    if(!form.name || !form.position){
      alert('Rellena al menos Nombre y Posición')
      return
    }
    const rating = Math.max(0, Math.min(99, Number(form.rating||0)))
    const age = Number(form.age||0)
    if(age && age < 15){ alert('Edad mínima: 15'); return }

    const id = Date.now().toString()
    const playerFields = {...form}
    if(origin !== 'real'){
      delete playerFields.potential
      delete playerFields.potentialNote
    }
    const player = {
      ...playerFields,
      origin,
      ...(catalogId !== null ? {catalogId} : {}),
      currentClub: form.currentClub || '',
      secondaryPositions: (form.position2||'').split(',').map(s=>s.trim()).filter(Boolean),
      photo: origin === 'real' ? form.photo || null : null,
      id,
      rating,
      initialRating: rating,
      performance: { matches:0, goals:0, assists:0, cleanSheets:0, averageRating:6 },
      category: null,
      positionCoords: null,
      loaned: false,
    }
    if(checkNumberConflict && !forceReassign && form.number){
      const conflict = (current?.players || []).find(player => Number(player.number) === Number(form.number))
      if(conflict){ setNumberConflict(conflict); return }
    }
    if(onAdd){
      onAdd(player)
    }else{
      const result = addPlayer(current.id, player, forceReassign)
      if(result?.limitReached){
        showToast(`La plantilla está llena (${MAX_SQUAD_PLAYERS}/${MAX_SQUAD_PLAYERS}).`)
        return
      }
      if(result?.conflict){ setNumberConflict(result.conflict); return }
      if(result?.reassignedPlayer){
        showToast(`${result.reassignedPlayer.name} recibió automáticamente el dorsal ${result.newNumber}`)
      }
    }
    onClose && onClose()
  }

  return (
    <form className="panel" onSubmit={submit} style={{display:'grid',gap:8}}>
      <div style={{display:'flex',alignItems:'center',gap:8}}>
        <input placeholder="Nombre completo" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} />
        <div className="hint"><span style={{fontSize:12,color:'var(--muted)'}}>i</span><span className="tip">Nombre completo del jugador, usado en todo el juego.</span></div>
      </div>
      {!disableNumber && <div style={{display:'flex',alignItems:'center',gap:8}}>
        <label style={{display:'flex',flexDirection:'column',gap:4}}>Dorsal (ej. 9)
          <input placeholder="Dorsal (ej. 9)" value={form.number} onChange={e=>{ setNumberConflict(null); setForm({...form,number:e.target.value}) }} style={numberConflict ? {borderColor:'#ff6b6b',color:'#ffb0b0'} : {}} />
          {numberConflict && <span style={{fontSize:12,color:'#ff8f8f'}}>Dorsal usado por {numberConflict.name}</span>}
        </label>
        <div className="hint"><span style={{fontSize:12,color:'var(--muted)'}}>i</span><span className="tip">Número de camiseta. Opcional.</span></div>
      </div>}
      <div style={{display:'flex',gap:8,alignItems:'center'}}>
          <input placeholder="Edad" value={form.age} onChange={e=>setForm({...form,age:e.target.value})} />
        <div className="hint"><span style={{fontSize:12,color:'var(--muted)'}}>i</span><span className="tip">Edad del jugador. Se recomienda 15-50.</span></div>
        <input placeholder="Media (0-99)" type="number" value={form.rating} onChange={e=>setForm({...form,rating:Number(e.target.value)})} />
        <div className="hint"><span style={{fontSize:12,color:'var(--muted)'}}>i</span><span className="tip">Media actual del jugador (atributo principal).</span></div>
          {origin === 'real' && <>
            <input placeholder="Potencial (0-99)" type="number" value={form.potential} onChange={e=>setForm({...form,potential:Number(e.target.value)})} />
            <div className="hint"><span style={{fontSize:12,color:'var(--muted)'}}>i</span><span className="tip">Potencial indicado por el catálogo.</span></div>
          </>}
      </div>
      <div style={{display:'flex',gap:8,alignItems:'center'}}>
        <input placeholder="Posición principal (ej. ST, CM)" value={form.position} onChange={e=>setForm({...form,position:e.target.value})} />
        <div className="hint"><span style={{fontSize:12,color:'var(--muted)'}}>i</span><span className="tip">Posición natural del jugador. Afecta la colocación en el XI.</span></div>
        <input placeholder="Posiciones secundarias (ej. LW, CAM) separadas por comas" value={form.position2} onChange={e=>setForm({...form,position2:e.target.value})} />
        <div className="hint"><span style={{fontSize:12,color:'var(--muted)'}}>i</span><span className="tip">Posiciones secundarias, separadas por comas.</span></div>
      </div>
      <div style={{display:'flex',gap:8,alignItems:'center'}}>
        {origin === 'real'
          ? <input placeholder="Nacionalidad" value={form.nationality} onChange={e=>setForm({...form,nationality:e.target.value})} />
          : <CountryPicker value={form.nationality} onChange={nationality=>setForm(previous=>({...previous,nationality}))} placeholder="Buscar nacionalidad…" />}
        {showCurrentClub && <input placeholder="Club actual" value={form.currentClub} onChange={e=>setForm({...form,currentClub:e.target.value})} />}
        <input placeholder="Valor (en moneda)" value={form.value} onChange={e=>setForm({...form,value:e.target.value})} />
        <div className="hint"><span style={{fontSize:12,color:'var(--muted)'}}>i</span><span className="tip">Valor estimado del jugador (para transferencias).</span></div>
      </div>
      {origin === 'real' && <label>Foto jugador
        <div style={{display:'flex',alignItems:'center',gap:10}}>
          <img src={getPlayerPhoto({origin,photo:form.photo})} onError={fallbackPlayerPhoto} alt={`Foto de ${form.name || 'jugador'}`} style={{width:56,height:56,objectFit:'cover',borderRadius:6}} />
          <input type="file" accept="image/*" onChange={async event=>{
            const file = event.target.files?.[0]
            if(!file) return
            try{
              const photo = await readPlayerPhoto(file)
              setForm(previous=>({...previous,photo}))
            }catch(error){
              alert(error.message)
            }
            event.target.value = ''
          }} />
        </div>
      </label>}
      <div style={{display:'flex',gap:8}}>
        <button type="submit">Agregar jugador</button>
        <button type="button" onClick={onClose}>Cancelar</button>
      </div>
      {numberConflict && <div style={{marginTop:4,padding:10,border:'1px solid rgba(255,107,107,0.55)',borderRadius:8,background:'rgba(255,107,107,0.08)'}}>
        <div style={{color:'#ffb0b0',fontWeight:700}}>El dorsal {Number(form.number)} ya lo usa {numberConflict.name}.</div>
        <div style={{fontSize:13,color:'var(--muted)',marginTop:4}}>Elige qué quieres hacer:</div>
        <div style={{display:'flex',gap:8,marginTop:8,flexWrap:'wrap'}}>
          <button type="button" onClick={()=>setNumberConflict(null)} style={{background:'transparent',border:'1px solid rgba(255,255,255,0.12)',color:'var(--muted)'}}>Cambiar dorsal</button>
          <button type="button" onClick={()=>submit({preventDefault(){}} , true)}>Reasignar automáticamente</button>
        </div>
      </div>}
    </form>
  )
}

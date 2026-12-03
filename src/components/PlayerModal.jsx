import React, { useState } from 'react'
import {getPlayerOriginLabel, isRealPlayer} from '../utils/playerOrigin'
import {fallbackPlayerPhoto, getPlayerPhoto, readPlayerPhoto} from '../utils/playerPhoto'
import CatalogClubPicker from './CatalogClubPicker'

export const POSITION_OPTIONS = ['LI','DFC','LD','CAI','CAD','MCD','MI','MC','MD','MCO','SD','EI','DC','ED']

export default function PlayerModal({player, players = [], allowClubEdit = false, onClose, onSave}){
  const positionOptions = POSITION_OPTIONS
  const isGoalkeeper = (player.position || '').toUpperCase() === 'POR'
  const [form, setForm] = useState({
    number: player.number || '',
    age: player.age || '',
    rating: player.rating || 75,
    value: player.value ?? player.marketValue ?? 0,
    currentClub: player.currentClub || player.club || player.originClub || '',
    photo: player.photo || null,
    potentialLimitReached: Boolean(player.potentialLimitReached),
  })
  const isOriginalPlayer = getPlayerOriginLabel(player) === 'ORIGINAL'
  const [positionChangeOpen, setPositionChangeOpen] = useState(false)
  const [selectedPosition, setSelectedPosition] = useState((player.position || '').toUpperCase())
  const [numberConflict, setNumberConflict] = useState(null)

  function normalizeNumber(value){
    const number = Number(value)
    return Number.isInteger(number) && number >= 1 && number <= 99 ? number : null
  }

  function findNumberConflict(value){
    const number = normalizeNumber(value)
    if(!number) return null
    return players.find(item => item.id !== player.id && normalizeNumber(item.number) === number) || null
  }

  function changePosition(nextPosition){
    const oldPosition = player.position || ''
    const currentSecondary = Array.isArray(player.secondaryPositions) ? player.secondaryPositions : []
    const nextSecondary = [
      oldPosition,
      ...currentSecondary.filter(position => position !== oldPosition && position !== nextPosition)
    ].filter(Boolean)

    setSelectedPosition(nextPosition)
    setPositionChangeOpen(false)
    setForm(prev => ({...prev, secondaryPositions: nextSecondary}))
  }

  function submit(e){
    e.preventDefault()
    const conflict = findNumberConflict(form.number)
    if(conflict){
      setNumberConflict(conflict)
      return
    }
    saveChanges()
  }

  function saveChanges(){
    // Only send editable fields; potential is not editable here
    const patch = {
      number: form.number,
      age: form.age,
      rating: form.rating,
      value: form.value,
    }
    if(allowClubEdit){
      patch.currentClub = form.currentClub.trim()
    }
    if(isOriginalPlayer){
      patch.potentialLimitReached = form.potentialLimitReached
    }
    if(isRealPlayer(player) && form.photo !== (player.photo || null)){
      patch.photo = form.photo
    }
    if(!isGoalkeeper && selectedPosition !== player.position){
      patch.position = selectedPosition
      patch.secondaryPositions = form.secondaryPositions || []
    }
    onSave(patch)
    onClose()
  }

  const numberConflictPlayer = findNumberConflict(form.number)

  return (
    <div className="modal-overlay">
      <div className="modal panel">
        <h3>Editar jugador</h3>
        <form onSubmit={submit} style={{display:'grid',gap:8}}>
          <div style={{display:'flex',gap:8}}>
            <label style={{flex:1}}>Dorsal
              <input
                value={form.number}
                onChange={e=>{ setForm({...form,number:e.target.value}); setNumberConflict(null) }}
                style={numberConflictPlayer ? {borderColor:'#ff6b6b',color:'#ffb0b0'} : {}}
                aria-invalid={Boolean(numberConflictPlayer)}
              />
              {numberConflictPlayer && <span style={{display:'block',marginTop:4,fontSize:12,color:'#ff8f8f'}}>Dorsal usado por {numberConflictPlayer.name}</span>}
            </label>
            <label style={{width:160}}>Edad
              <input type="number" min={player.age || 15} value={form.age} onChange={e=>{
                const v = Number(e.target.value||0)
                // Do not allow decreasing below original player.age
                const min = Number(player.age || 15)
                setForm(prev=> ({...prev, age: Math.max(min, v)}))
              }} style={{width:100,textAlign:'center'}} />
            </label>
          </div>

          <label>Media<div style={{display:'flex',gap:8,alignItems:'center'}}>
            <button type="button" onClick={()=>setForm(prev=>({...prev,rating: Number(prev.rating||0)-1}))}>-</button>
            <div style={{width:60,textAlign:'center'}}>{form.rating}</div>
            <button type="button" onClick={()=>setForm(prev=>({...prev,rating: Number(prev.rating||0)+1}))}>+</button>
          </div></label>

          {isOriginalPlayer && (
            <button
              type="button"
              className={`potential-limit-toggle${form.potentialLimitReached ? ' active' : ''}`}
              aria-pressed={form.potentialLimitReached}
              title="Marcar si el jugador alcanzó su límite de desarrollo y ya no mejora"
              onClick={()=>setForm(previous=>({...previous,potentialLimitReached:!previous.potentialLimitReached}))}
            >
              Lím.
            </button>
          )}

          <label>Valor (€)<input value={form.value} onChange={e=>setForm({...form,value: e.target.value})} /></label>
          {allowClubEdit && <label>Club actual
            <CatalogClubPicker
              id="interest-club"
              value={form.currentClub}
              onChange={value=>setForm(previous=>({...previous,currentClub:value}))}
            />
          </label>}
          {isRealPlayer(player) && (
            <label>Foto del jugador real
              <div style={{display:'flex',alignItems:'center',gap:10}}>
                <img src={getPlayerPhoto({...player,photo:form.photo})} onError={fallbackPlayerPhoto} alt={`Foto de ${player.name}`} style={{width:56,height:56,objectFit:'cover',borderRadius:6}} />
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
            </label>
          )}
          {!isGoalkeeper && (
            <div style={{display:'grid',gap:8}}>
              <button type="button" onClick={()=>setPositionChangeOpen(prev=>!prev)}>
                Cambio de posición
              </button>
              {positionChangeOpen && (
                <label>Selecciona la nueva posición
                  <select value={selectedPosition} onChange={e=>changePosition(e.target.value)}>
                    <option value="" disabled>Selecciona una posición</option>
                    {positionOptions.map(position => (
                      <option key={position} value={position}>{position}</option>
                    ))}
                  </select>
                </label>
              )}
              {selectedPosition !== player.position && (
                <div style={{fontSize:12,color:'#9fb0c8'}}>
                  Nueva principal: <strong>{selectedPosition}</strong>. Secundarias: <strong>{(form.secondaryPositions || []).join(', ') || '-'}</strong>
                </div>
              )}
            </div>
          )}
          <div style={{display:'flex',gap:8,justifyContent:'flex-end'}}>
            <button type="button" onClick={onClose}>Cancelar</button>
            <button type="submit">Guardar</button>
          </div>
          {numberConflict && (
            <div style={{marginTop:4,padding:10,border:'1px solid rgba(255,107,107,0.55)',borderRadius:8,background:'rgba(255,107,107,0.08)'}}>
              <div style={{color:'#ffb0b0',fontWeight:700}}>El dorsal {normalizeNumber(form.number)} ya lo usa {numberConflict.name}.</div>
              <div style={{fontSize:13,color:'var(--muted)',marginTop:4}}>Elige qué quieres hacer:</div>
              <div style={{display:'flex',gap:8,marginTop:8,flexWrap:'wrap'}}>
                <button type="button" onClick={()=>setNumberConflict(null)} style={{background:'transparent',border:'1px solid rgba(255,255,255,0.12)',color:'var(--muted)'}}>Cambiar dorsal</button>
                <button type="button" onClick={saveChanges}>Reasignar automáticamente</button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  )
}

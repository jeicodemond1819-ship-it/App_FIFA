import React, { useMemo, useRef, useState } from 'react'
import { useCareer } from '../context/CareerContext'
import PlayerCard from '../components/PlayerCard'
import { POSITION_OPTIONS } from '../components/PlayerModal'
import { useToast } from '../context/ToastContext'
import {DEFAULT_PLAYER_PHOTO} from '../utils/playerPhoto'
import CountryPicker from '../components/CountryPicker'
import { sortPlayersByPosition } from '../utils/playerPositions'
import { getPlayerCareerStatsByPlayer } from '../utils/playerHonor'
import { formatMoneyDisplay, parseMoneyValue } from '../utils/format'
import { MAX_ACADEMY_PLAYERS, MAX_SQUAD_PLAYERS } from '../utils/rosterLimits'

export default function Academy(){
  const { current, updateCareer, addAcademyPlayer, editAcademyPlayer, releaseAcademyPlayer, promoteAcademyPlayer, saveAcademyReport } = useCareer()
  const { showToast } = useToast()
  const [subTab, setSubTab] = useState('training')
  const [addOpen, setAddOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [promoteOpen, setPromoteOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [selected, setSelected] = useState(null)
  const importRef = useRef(null)
  const careerStatsByPlayer = useMemo(
    () => getPlayerCareerStatsByPlayer(current?.seasons || []),
    [current?.seasons]
  )

  if(!current) return <div className="panel">Crea o abre una carrera para ver la Cantera.</div>

  const academyName = current.academyName || 'Cantera'
  const training = sortPlayersByPosition(current.academyPlayers||[])
  const promotions = (current.promotionRecords||[])
  const orderedPromotions = sortPlayersByPosition(promotions, record => {
    const player = (current.players||[]).find(item => item.id === record.playerId)
    return player || {name:record.snapshot?.name, position:record.snapshot?.position}
  })
  function openEdit(p){ setSelected(p); setEditOpen(true) }
  function openPromote(p){
    if((current.players || []).length >= MAX_SQUAD_PLAYERS){
      showToast(`La plantilla está llena (${MAX_SQUAD_PLAYERS}/${MAX_SQUAD_PLAYERS}); libera un espacio para promover.`)
      return
    }
    setSelected(p)
    setPromoteOpen(true)
  }

  function exportAcademy(){
    const data = {academyPlayers:training, promotionRecords:promotions}
    if(!training.length && !promotions.length){
      showToast('No hay datos de cantera para exportar')
      return
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], {type:'application/json'})
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${current.name || 'club'}-cantera.json`
    anchor.click()
    URL.revokeObjectURL(url)
    showToast('Datos de cantera exportados')
  }

  function importAcademy(file){
    if(!file) return
    const reader = new FileReader()
    reader.onerror = () => showToast('No se pudo leer el archivo de cantera')
    reader.onload = () => {
      try{
        const parsed = JSON.parse(reader.result)
        const players = Array.isArray(parsed) ? parsed : parsed?.academyPlayers
        const importedPromotions = Array.isArray(parsed) ? [] : parsed?.promotionRecords || []
        if(!Array.isArray(players) || !Array.isArray(importedPromotions) ||
          players.some(player => !player || typeof player !== 'object' || !player.name) ||
          importedPromotions.some(record => !record || typeof record !== 'object' || !record.snapshot)){
          showToast('El archivo no contiene datos válidos de cantera')
          return
        }
        if(players.length > MAX_ACADEMY_PLAYERS){
          showToast(`La cantera no puede superar los ${MAX_ACADEMY_PLAYERS} jugadores`)
          return
        }
        const usedIds = new Set()
        const uniqueId = id => {
          const key = String(id ?? '')
          if(key && !usedIds.has(key)){
            usedIds.add(key)
            return id
          }
          const generated = `academy-${Date.now()}-${Math.random().toString(36).slice(2,8)}`
          usedIds.add(generated)
          return generated
        }
        updateCareer(current.id, {
          academyPlayers: players.map(player => ({...player, id:uniqueId(player.id)})),
          promotionRecords: importedPromotions.map(record => ({...record, id:uniqueId(record.id)})),
        })
        showToast('Datos de cantera importados')
      }catch(error){
        console.error(error)
        showToast('Archivo de cantera inválido')
      }
    }
    reader.readAsText(file)
  }

  return (
    <div>
      <h2>{academyName}</h2>
      <div style={{display:'flex',gap:12,marginBottom:12}}>
        <button className={subTab==='training'?'active':''} onClick={()=>setSubTab('training')}>En entrenamiento</button>
        <button className={subTab==='promoted'?'active':''} onClick={()=>setSubTab('promoted')}>Promovidos</button>
        <div style={{flex:1}} />
        <button onClick={exportAcademy}>Exportar juveniles</button>
        <button onClick={()=>importRef.current?.click()}>Importar juveniles</button>
        <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={event=>{importAcademy(event.target.files?.[0]); event.target.value = ''}} />
        {subTab==='training' && <button onClick={()=>setAddOpen(true)}>+ Agregar canterano</button>}
        {subTab==='training' && <button onClick={()=>setReportOpen(true)}>Informe</button>}
      </div>

      {subTab==='training' && (
        <div className="panel">
          {training.length===0 && <div style={{color:'var(--muted)'}}>No hay canteranos en entrenamiento.</div>}
          {training.map(p=> (
            <div key={p.id} style={{display:'flex',alignItems:'center',gap:12,padding:8,borderBottom:'1px solid rgba(255,255,255,0.02)'}}>
              <img src={DEFAULT_PLAYER_PHOTO} alt={`Foto predeterminada de ${p.name}`} style={{width:56,height:56,objectFit:'cover',borderRadius:6,flexShrink:0}} />
              <div style={{flex:1}}>
                <div style={{fontWeight:800}}>{p.name}</div>
                <div style={{fontSize:13,color:'#9fb0c8'}}>{p.age} años — {p.position}</div>
                <div style={{marginTop:6}}>{p.rating} MED — {p.potentialMin}–{p.potentialMax} POT — {p.nationality}</div>
                <div style={{marginTop:6,color:'#9fb0c8'}}>Tiempo entrenando: <strong style={{color:'#e6eef8'}}>{Number(p.trainingMonths || 0)} meses</strong></div>
              </div>
              <div style={{display:'flex',gap:8}}>
                <button onClick={()=>openEdit(p)}>Editar</button>
                <button onClick={()=>{
                  if(Number(p.age) < 16){ showToast('Este jugador debe tener al menos 16 años para ser promovido.'); return }
                  openPromote(p)
                }} disabled={Number(p.age) < 16}>Promover</button>
                <button onClick={()=>{
                  if(!confirm('¿Seguro que quieres liberar a este canterano?')) return
                  releaseAcademyPlayer(current.id, p.id)
                  showToast('Canterano liberado')
                }}>Liberar</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {subTab==='promoted' && (
        <div className="panel">
          {promotions.length===0 && <div style={{color:'var(--muted)'}}>No hay jugadores promovidos todavía.</div>}
          <div className="academy-promoted-grid">
          {orderedPromotions.map(r => {
            const player = (current.players||[]).find(x=>x.id===r.playerId)
            const displayRating = Number(player?.rating ?? r.latestRating ?? r.promotedRating ?? 0)
            const academyInitialOverall = Number(r.academyInitialOverall ?? r.promotedRating ?? displayRating)
            const displayPlayer = player ? player : { id: r.playerId, name: r.snapshot.name, age: r.snapshot.age, nationality: r.snapshot.nationality, position: r.snapshot.position, secondaryPositions: [], rating: displayRating, potential: `${r.snapshot.potentialMin}-${r.snapshot.potentialMax}`, potentialMin: r.snapshot.potentialMin, potentialMax: r.snapshot.potentialMax, value: '-', academy:{promoted:true} }
            const totalGrowth = displayRating - academyInitialOverall
            const firstTeamGrowth = displayRating - Number(r.promotedRating || 0)
            const performance = careerStatsByPlayer.get(String(r.playerId)) || {
              matches:0,
              goals:0,
              assists:0,
              cleanSheets:0,
              averageRating:null,
            }
            const playerValue = displayPlayer.value
            const formattedValue = playerValue === '' || playerValue == null || playerValue === '-'
              ? '-'
              : `€${formatMoneyDisplay(typeof playerValue === 'number' ? playerValue : parseMoneyValue(playerValue))}`
            return (
              <div key={r.playerId} className="academy-promoted-card">
                <PlayerCard player={displayPlayer} />
                <div className="academy-promoted-card__stats">
                  <div style={{fontWeight:800}}>{displayRating} MED</div>
                  <div style={{color:'#9fb0c8'}}>{totalGrowth > 0 ? `+${totalGrowth}` : totalGrowth} desde el ingreso a cantera</div>
                  <div style={{fontSize:12,color:'var(--muted)'}}>{firstTeamGrowth > 0 ? `+${firstTeamGrowth}` : firstTeamGrowth} desde promoción</div>
                  <div style={{marginTop:6}}>{displayPlayer.potentialMin}–{displayPlayer.potentialMax} POT</div>
                  <div style={{marginTop:6}}>{formattedValue}</div>
                  <div style={{marginTop:6}}>Total (todas las temporadas) · PJ: {performance.matches} G: {performance.goals} A: {performance.assists} PC: {performance.cleanSheets} Nota: {performance.averageRating == null ? '—' : performance.averageRating.toFixed(1)}</div>
                </div>
              </div>
            )
          })}
          </div>
        </div>
      )}

      {/* Add modal */}
      {addOpen && (
        <AcademyAddModal onClose={()=>setAddOpen(false)} onSave={(data)=>{
          if((current.academyPlayers||[]).length >= MAX_ACADEMY_PLAYERS){
            setAddOpen(false)
            showToast(`La cantera está llena (${MAX_ACADEMY_PLAYERS}/${MAX_ACADEMY_PLAYERS}).`)
            return
          }
          addAcademyPlayer(current.id, data)
          setAddOpen(false)
          showToast('Canterano añadido')
        }} />
      )}
      {editOpen && selected && (
        <AcademyEditModal player={selected} onClose={()=>{ setEditOpen(false); setSelected(null) }} onSave={(patch)=>{ editAcademyPlayer(current.id, selected.id, patch); setEditOpen(false); setSelected(null); showToast('Canterano actualizado') }} />
      )}
      {promoteOpen && selected && (
        <AcademyPromoteModal player={selected} onClose={()=>{ setPromoteOpen(false); setSelected(null) }} onSave={(promo)=>{
          promoteAcademyPlayer(current.id, selected.id, promo)
          setPromoteOpen(false); setSelected(null); showToast('Canterano promovido')
        }} />
      )}
      {reportOpen && (
        <AcademyReportModal
          players={training}
          onClose={()=>setReportOpen(false)}
          onSave={updates=>{
            saveAcademyReport(current.id, updates)
            setReportOpen(false)
            showToast('Informe de cantera guardado: +1 mes')
          }}
        />
      )}
    </div>
  )
}

function AcademyAddModal({onClose, onSave}){
  const [name, setName] = useState('')
  const [age, setAge] = useState(16)
  const [position, setPosition] = useState('')
  const [rating, setRating] = useState(60)
  const [potentialMin, setPotentialMin] = useState(65)
  const [potentialMax, setPotentialMax] = useState(80)
  const [nationality, setNationality] = useState('')

  function submit(){
    if(!name || !position) return alert('Nombre y posición son obligatorios')
    if(Number(age) < 15 || Number(age) > 20) return alert('La edad debe estar entre 15 y 20 años')
    if(Number(potentialMin) > Number(potentialMax)) return alert('Potencial mínimo no puede ser superior al máximo')
    const p = { id: Date.now().toString() + '-' + Math.random().toString(36).slice(2,8), name, age: Number(age), position, rating: Number(rating), potentialMin: Number(potentialMin), potentialMax: Number(potentialMax), nationality }
    onSave(p)
  }

  return (
    <div className="modal-overlay">
      <div className="modal panel">
        <h3>Agregar canterano</h3>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
          <input placeholder="Nombre" value={name} onChange={e=>setName(e.target.value)} />
          <input placeholder="Edad" type="number" min="15" max="20" value={age} onChange={e=>setAge(e.target.value)} />
          <input placeholder="Posición principal" value={position} onChange={e=>setPosition(e.target.value)} />
          <input placeholder="Media" type="number" value={rating} onChange={e=>setRating(e.target.value)} />
          <input placeholder="Potencial mínimo" type="number" value={potentialMin} onChange={e=>setPotentialMin(e.target.value)} />
          <input placeholder="Potencial máximo" type="number" value={potentialMax} onChange={e=>setPotentialMax(e.target.value)} />
          <CountryPicker value={nationality} onChange={setNationality} placeholder="Buscar nacionalidad…" />
        </div>
        <div style={{display:'flex',gap:8,justifyContent:'flex-end',marginTop:12}}>
          <button onClick={onClose} style={{background:'transparent',border:'1px solid rgba(255,255,255,0.06)'}}>Cancelar</button>
          <button onClick={submit}>Guardar</button>
        </div>
      </div>
    </div>
  )
}

function AcademyEditModal({player, onClose, onSave}){
  const [age, setAge] = useState(player.age||16)
  const [rating, setRating] = useState(player.rating||60)
  const [potentialMin, setPotentialMin] = useState(player.potentialMin||rating)
  const [potentialMax, setPotentialMax] = useState(player.potentialMax||(rating+10))

  function submit(){
    if(Number(potentialMin) > Number(potentialMax)) return alert('Potencial mínimo no puede ser superior al máximo')
    if(Number(age) < 15 || Number(age) > 20) return alert('La edad debe estar entre 15 y 20 años')
    onSave({ age: Number(age), rating: Number(rating), potentialMin: Number(potentialMin), potentialMax: Number(potentialMax) })
  }

  return (
    <div className="modal-overlay">
      <div className="modal panel">
        <h3>Editar canterano</h3>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
          <div>
            <label>Nombre</label>
            <div style={{padding:8,fontWeight:700}}>{player.name}</div>
          </div>
          <div>
            <label>Posición</label>
            <div style={{padding:8,fontWeight:700}}>{player.position}</div>
          </div>
          <input placeholder="Edad" type="number" min="15" max="20" value={age} onChange={e=>setAge(e.target.value)} />
          <input placeholder="Media" type="number" value={rating} onChange={e=>setRating(e.target.value)} />
          <input placeholder="Potencial mínimo" type="number" value={potentialMin} onChange={e=>setPotentialMin(e.target.value)} />
          <input placeholder="Potencial máximo" type="number" value={potentialMax} onChange={e=>setPotentialMax(e.target.value)} />
        </div>
        <div style={{display:'flex',gap:8,justifyContent:'flex-end',marginTop:12}}>
          <button onClick={onClose} style={{background:'transparent',border:'1px solid rgba(255,255,255,0.06)'}}>Cancelar</button>
          <button onClick={submit}>Guardar</button>
        </div>
      </div>
    </div>
  )
}

function AcademyPromoteModal({player, onClose, onSave}){
  const [secondary, setSecondary] = useState('')
  const [value, setValue] = useState(0)

  function submit(){
    const sec = secondary.split(',').map(s=>s.trim()).filter(Boolean)
    const promo = { secondaryPositions: sec, value: Number(value) }
    onSave(promo)
  }

  return (
    <div className="modal-overlay">
      <div className="modal panel">
        <h3>Promover canterano</h3>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
          <div>
            <label>Nombre</label>
            <div style={{padding:8,fontWeight:700}}>{player.name}</div>
          </div>
          <div>
            <label>Posición principal</label>
            <div style={{padding:8,fontWeight:700}}>{player.position}</div>
          </div>
          <input placeholder="Posiciones secundarias (coma separadas)" value={secondary} onChange={e=>setSecondary(e.target.value)} />
          <input placeholder="Valor actual (número)" type="number" value={value} onChange={e=>setValue(e.target.value)} />
        </div>
        <div style={{display:'flex',gap:8,justifyContent:'flex-end',marginTop:12}}>
          <button onClick={onClose} style={{background:'transparent',border:'1px solid rgba(255,255,255,0.06)'}}>Cancelar</button>
          <button onClick={submit}>Promover</button>
        </div>
      </div>
    </div>
  )
}

function AcademyReportModal({players, onClose, onSave}){
  const [rows, setRows] = useState(() => players.map(player => ({
    ...player,
    secondaryText: (player.secondaryPositions || []).join(', '),
  })))

  function updateRow(id, field, value){
    setRows(previous => previous.map(row => row.id === id ? {...row, [field]: value} : row))
  }

  function save(){
    const updates = rows.map(row => {
      const potentialMin = Number(row.potentialMin)
      const potentialMax = Number(row.potentialMax)
      if(!Number.isFinite(potentialMin) || !Number.isFinite(potentialMax) || potentialMin > potentialMax) return null
      return {
        id: row.id,
        age: Number(row.age),
        rating: Number(row.rating),
        potentialMin,
        potentialMax,
        position: row.position,
        secondaryPositions: row.secondaryText.split(',').map(value => value.trim()).filter(Boolean),
      }
    })
    if(updates.some(update => !update)){
      alert('Revisa los potenciales: el mínimo no puede superar al máximo')
      return
    }
    onSave(updates)
  }

  return (
    <div className="modal-overlay">
      <div className="modal panel academy-report-modal" style={{maxWidth:900,maxHeight:'90vh',overflowY:'auto'}}>
        <h3>Informe de cantera</h3>
        <p style={{color:'var(--muted)',marginTop:0}}>Actualización mensual. Cada canterano incluido avanzará exactamente 1 mes al guardar.</p>
        {rows.length === 0 && <div style={{color:'var(--muted)'}}>No hay canteranos en entrenamiento.</div>}
        <div style={{display:'grid',gap:14}}>
          {rows.map(row => (
            <div key={row.id} style={{padding:12,border:'1px solid rgba(255,255,255,0.07)',borderRadius:8}}>
              <div style={{display:'flex',justifyContent:'space-between',gap:10,alignItems:'center',marginBottom:10}}>
                <strong>{row.name}</strong>
                <span style={{color:'#9fb0c8'}}>Tiempo: {Number(row.trainingMonths || 0)} → {Number(row.trainingMonths || 0) + 1} meses</span>
              </div>
              <div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:8}}>
                <label>Media<input type="number" min="0" max="99" value={row.rating} onChange={event=>updateRow(row.id,'rating',event.target.value)} /></label>
                <label>Edad<input type="number" min="1" value={row.age} onChange={event=>updateRow(row.id,'age',event.target.value)} /></label>
                <label>Posición principal
                  <select value={row.position || ''} onChange={event=>updateRow(row.id,'position',event.target.value)}>
                    <option value="">Selecciona posición</option>
                    {row.position && !POSITION_OPTIONS.includes(row.position) && <option value={row.position}>{row.position}</option>}
                    {POSITION_OPTIONS.map(position => <option key={position} value={position}>{position}</option>)}
                  </select>
                </label>
                <label>Potencial mínimo<input type="number" min="0" max="99" value={row.potentialMin} onChange={event=>updateRow(row.id,'potentialMin',event.target.value)} /></label>
                <label>Potencial máximo<input type="number" min="0" max="99" value={row.potentialMax} onChange={event=>updateRow(row.id,'potentialMax',event.target.value)} /></label>
                <label>Posiciones secundarias<input value={row.secondaryText} placeholder="MCD, MD" onChange={event=>updateRow(row.id,'secondaryText',event.target.value)} /></label>
              </div>
            </div>
          ))}
        </div>
        <div style={{display:'flex',justifyContent:'flex-end',gap:8,marginTop:14}}>
          <button onClick={onClose}>Cancelar</button>
          <button onClick={save}>Guardar informe</button>
        </div>
      </div>
    </div>
  )
}

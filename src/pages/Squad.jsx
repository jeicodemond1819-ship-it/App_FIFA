import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useCareer } from '../context/CareerContext'
import { useToast } from '../context/ToastContext'
import PlayerCard from '../components/PlayerCard'
import PlayerPortrait from '../components/PlayerPortrait'
import { formatPlayerValueDisplay } from '../utils/format'
import PlayerAddFlow from '../components/PlayerAddFlow'
import PlayerModal from '../components/PlayerModal'
import TransferModal from '../components/TransferModal'
import Performance from '../components/Performance'
import Transfers from '../components/Transfers'
import { PLAYER_POSITION_GROUPS, sortPlayersByPosition } from '../utils/playerPositions'
import {getPlayerOriginLabel, getPlayerPotentialDisplay, shouldShowPlayerPotential} from '../utils/playerOrigin'
import { MAX_SQUAD_PLAYERS } from '../utils/rosterLimits'
import { getHonorMatchesByPlayer, getHonorTier } from '../utils/playerHonor'

const MIN_RETIRE_AGE = 30

export default function Squad(){
  const { current, editPlayerBasic, sellPlayer, releasePlayer, loanPlayer, addPendingTransfer, buyPlayerFromLoan, cancelLoan, setCaptains, updateCareer } = useCareer()
  const { showToast } = useToast()
  const fileRef = useRef(null)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(null)
  const [transfer, setTransfer] = useState(null)
  const [loanPurchase, setLoanPurchase] = useState(null)
  const [departurePlayer, setDeparturePlayer] = useState(null)
  const [retirementPlayer, setRetirementPlayer] = useState(null)
  const [injuryModalOpen, setInjuryModalOpen] = useState(false)
  const [selectedInjuryIds, setSelectedInjuryIds] = useState([])
  const [view, setView] = useState('players')
  const [captainDraft, setCaptainDraft] = useState({first:null,second:null,third:null,fourth:null})

  const captainSlots = [
    {key:'first', label:'1.er capitán'},
    {key:'second', label:'2.º capitán'},
    {key:'third', label:'3.er capitán'},
    {key:'fourth', label:'4.º capitán'},
  ]
  const captains = current?.captains || {}
  const pendingPlayerIds = new Set((current?.transfers || [])
    .filter(transfer => transfer.pending)
    .flatMap(transfer => [transfer.playerId, transfer.outgoingPlayerId].filter(Boolean)))
  const honorByPlayer = useMemo(() => {
    const matchesByPlayer = getHonorMatchesByPlayer(current?.seasons || [])
    return new Map([...matchesByPlayer].map(([playerId, matches]) => [
      playerId,
      {matches, tier:getHonorTier(matches)},
    ]))
  }, [current?.seasons])

  useEffect(() => {
    if(!current) return
    setCaptainDraft({first:captains.first || null, second:captains.second || null, third:captains.third || null, fourth:captains.fourth || null})
  }, [current?.id, captains.first, captains.second, captains.third, captains.fourth])

  if(!current) return <div className="panel">Crea o abre una carrera para empezar.</div>

  function onEdit(p){ setEditing(p) }
  function onSaveEdit(patch){
    const result = editPlayerBasic(current.id, editing.id, patch)
    if(result?.reassignedPlayer){
      showToast(`${result.reassignedPlayer.name} recibió automáticamente el dorsal ${result.newNumber}`)
    }
  }

  function onSell(p){ setTransfer({type:'sell', player:p}) }
  function requestReleaseFromSale(player){
    setTransfer(null)
    setDeparturePlayer(player)
  }
  function confirmSell({buyerClub, price, percent, withinWindow}){
    if(withinWindow === 'outside'){
      const added = addPendingTransfer(current.id, {
        type:'sell',
        playerId:transfer.player.id,
        playerSnapshot:transfer.player,
        buyerClub,
        price,
        percent,
      })
      setTransfer(null)
      showToast(added ? 'Venta pendiente hasta confirmar la transferencia' : 'Ya existe una transferencia pendiente para este jugador')
      return
    }
    const ok = sellPlayer(current.id, transfer.player.id, buyerClub, price, percent)
    setTransfer(null)
    showToast(ok ? 'Venta confirmada' : 'No se pudo completar la venta')
  }

  function confirmDeparture(reason){
    if(!departurePlayer) return
    const released = releasePlayer(current.id, departurePlayer.id, reason)
    if(released){
      showToast(`${departurePlayer.name} salió del equipo: ${reason}`)
      setDeparturePlayer(null)
      return
    }
    showToast('No se pudo registrar la salida del jugador')
  }

  function confirmRetirement(){
    if(!retirementPlayer) return
    const retired = releasePlayer(current.id, retirementPlayer.id, 'Retirado')
    if(retired){
      showToast(`${retirementPlayer.name} se retiró del equipo`)
      setRetirementPlayer(null)
      return
    }
    showToast('No se pudo registrar la retirada del jugador')
  }

  function retirePlayer(player){
    const age = player.age === '' || player.age === null || player.age === undefined ? NaN : Number(player.age)
    if(!Number.isFinite(age) || age <= MIN_RETIRE_AGE) return
    setRetirementPlayer(player)
  }

  function saveInjuries(){
    const selectedIds = new Set(selectedInjuryIds)
    updateCareer(current.id, {
      players: (current.players || []).map(player =>
        selectedIds.has(player.id) && !player.injured
          ? {...player, injured:true}
          : player
      ),
    })
    setInjuryModalOpen(false)
    setSelectedInjuryIds([])
    showToast('Lesiones registradas')
  }

  function recoverPlayer(player){
    if(!confirm(`¿Confirmas recuperar a ${player.name}?`)) return
    updateCareer(current.id, {
      players: (current.players || []).map(item =>
        item.id === player.id ? {...item, injured:false} : item
      ),
    })
    showToast(`${player.name} volvió a la plantilla`)
  }

  function onLoan(p){ setTransfer({type:'loan', player:p}) }
  function confirmLoan(payload){
    const { club, fee, duration, withinWindow } = payload || {}
    if(withinWindow === 'outside'){
      const added = addPendingTransfer(current.id, {
        type:'loan_out',
        playerId:transfer.player.id,
        playerSnapshot:transfer.player,
        club,
        fee,
        duration,
      })
      setTransfer(null)
      showToast(added ? 'Cesión pendiente hasta confirmar la transferencia' : 'Ya existe una transferencia pendiente para este jugador')
      return
    }
    const ok = loanPlayer(current.id, transfer.player.id, club, Number(fee||0), duration)
    setTransfer(null)
    showToast(ok ? 'Cesión realizada' : 'No se pudo completar la cesión')
  }

  function buyLoanedPlayer(p){
    setLoanPurchase({player:p, withinWindow:''})
  }

  function confirmLoanPurchase(){
    if(!loanPurchase?.withinWindow){ showToast('Indica si estás dentro o fuera del periodo de traspasos'); return }
    if(loanPurchase.withinWindow === 'outside'){
      const added = addPendingTransfer(current.id, {
        type:'buy_option',
        playerId:loanPurchase.player.id,
        player:loanPurchase.player,
        price:Number(loanPurchase.player.purchaseOptionPrice || 0),
      })
      setLoanPurchase(null)
      showToast(added ? 'Fichaje pendiente hasta confirmar la transferencia' : 'Ya existe una transferencia pendiente para este jugador')
      return
    }
    const ok = buyPlayerFromLoan(current.id, loanPurchase.player.id)
    setLoanPurchase(null)
    showToast(ok ? 'Jugador fichado mediante opción de compra' : 'No se pudo ejecutar la opción de compra')
  }

  function endLoan(p){
    const ok = cancelLoan(current.id, p.id)
    showToast(ok ? 'Cesión cancelada' : 'No se pudo cancelar la cesión')
  }

  function getCaptainRank(playerId){
    const slot = captainSlots.findIndex(item => captains[item.key] === playerId)
    return slot === -1 ? null : slot + 1
  }

  function onCaptainChange(slot, playerId){
    setCaptainDraft(previous => {
      const next = {...previous, [slot]: playerId || null}
      const otherSlot = playerId && captainSlots.find(item => item.key !== slot && previous[item.key] === playerId)
      if(otherSlot){
        next[otherSlot.key] = previous[slot] || null
        showToast('Puestos de capitán intercambiados')
      }
      return next
    })
  }

  function saveCaptains(){
    setCaptains(current.id, captainDraft)
    showToast('Capitanes guardados')
  }

  function exportCSV(){
    const players = (current.players||[])
    if(!players.length){ showToast('No hay jugadores para exportar'); return }
    const headers = ['id','name','number','age','rating','value','position','category','loaned','loanClub']
    const rows = players.map(p => [p.id,p.name,p.number,p.age,p.rating,p.value, JSON.stringify(p.positionCoords||''), p.category, p.loaned ? 'true':'false', p.loanClub || ''])
    const csv = [headers, ...rows].map(r => r.map(v => '"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\n')
    const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'})
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${current.name||'squad'}-players.csv`
    a.click()
    URL.revokeObjectURL(url)
    showToast('Plantilla exportada como CSV')
  }

  function exportPlayersOnly(){
    const players = (current.players||[]).map(player => ({ ...player }))
    if(!players.length){ showToast('No hay jugadores para exportar'); return }
    const blob = new Blob([JSON.stringify(players, null, 2)], {type:'application/json'})
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${current.name || 'squad'}-players.json`
    a.click()
    URL.revokeObjectURL(url)
    showToast('Jugadores exportados')
  }

  function importPlayersOnly(file){
    if(!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try{
        const parsed = JSON.parse(reader.result)
        const importedPlayers = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.players) ? parsed.players : [])
        if(!Array.isArray(importedPlayers) || !importedPlayers.length){ showToast('No hay jugadores válidos para importar'); return }
        const currentPlayers = [...(current.players || [])]
        const playerMap = new Map(currentPlayers.map(player => [String(player.id), player]))
        let skippedForLimit = false
        importedPlayers.forEach((player) => {
          if(!player || typeof player !== 'object') return
          const nextPlayer = { ...player }
          const existingId = String(nextPlayer.id || '')
          if(existingId && playerMap.has(existingId)){
            const index = currentPlayers.findIndex(item => String(item.id) === existingId)
            currentPlayers[index] = { ...currentPlayers[index], ...nextPlayer, id: existingId }
            return
          }
          const id = existingId || `player-${Date.now()}-${Math.random().toString(36).slice(2,7)}`
          if(currentPlayers.some(item => String(item.id) === String(id))) {
            if(currentPlayers.length >= MAX_SQUAD_PLAYERS){
              skippedForLimit = true
              return
            }
            const uniqueId = `${id}-${Math.random().toString(36).slice(2,7)}`
            nextPlayer.id = uniqueId
            currentPlayers.push(nextPlayer)
            return
          }
          if(currentPlayers.length >= MAX_SQUAD_PLAYERS){
            skippedForLimit = true
            return
          }
          nextPlayer.id = id
          currentPlayers.push(nextPlayer)
        })
        updateCareer(current.id, { players: currentPlayers })
        showToast(skippedForLimit
          ? `La plantilla no puede superar los ${MAX_SQUAD_PLAYERS} jugadores; se omitieron los excedentes.`
          : 'Jugadores importados')
      }catch(error){
        console.error(error)
        showToast('Archivo de jugadores inválido')
      }
    }
    reader.readAsText(file)
  }

  return (
    <div>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
        <h2>Plantilla</h2>
        <div>
          <button onClick={()=>setView('players')} className={view==='players'? 'active':''}>Jugadores</button>
          <button onClick={()=>setView('captains')} className={view==='captains'? 'active':''}>Capitanes</button>
          <button onClick={()=>setView('performance')} className={view==='performance'? 'active':''}>Rendimiento</button>
          <button onClick={()=>setView('transfers')} className={view==='transfers'? 'active':''}>Transfers</button>
          <button onClick={()=>setAdding(true)} disabled={(current.players || []).length >= MAX_SQUAD_PLAYERS}>+ Agregar jugador</button>
          <button onClick={exportPlayersOnly} style={{marginLeft:8}}>Exportar jugadores</button>
          <button onClick={()=>fileRef.current?.click()} style={{marginLeft:8}}>Importar jugadores</button>
          <button onClick={exportCSV} style={{marginLeft:8}}>Export CSV</button>
          <input ref={fileRef} type="file" accept="application/json" style={{display:'none'}} onChange={e => { const file = e.target.files && e.target.files[0]; if(file){ importPlayersOnly(file); e.target.value = '' } }} />
        </div>
      </div>

      {adding && <PlayerAddFlow onClose={()=>setAdding(false)} />}
      {editing && <PlayerModal player={editing} players={current.players || []} onClose={()=>setEditing(null)} onSave={onSaveEdit} />}
      {transfer && <TransferModal
        type={transfer.type}
        player={transfer.player}
        onClose={()=>setTransfer(null)}
        onConfirm={transfer.type==='sell'? confirmSell: confirmLoan}
        onRequestRelease={requestReleaseFromSale}
        onRequestRetire={Number(transfer.player.age) > MIN_RETIRE_AGE ? player=>{setTransfer(null); retirePlayer(player)} : null}
      />}
      {loanPurchase && (
        <div className="modal-overlay">
          <div className="modal panel">
            <h3>Ejercer opción de compra</h3>
            <div style={{display:'grid',gap:10,marginTop:12}}>
              <div>Jugador <strong>{loanPurchase.player.name}</strong></div>
              <div>Precio acordado <strong>{formatPlayerValueDisplay(loanPurchase.player.purchaseOptionPrice)}</strong></div>
              <label>Periodo de traspasos
                <select value={loanPurchase.withinWindow} onChange={event=>setLoanPurchase(prev=>({...prev,withinWindow:event.target.value}))}>
                  <option value="">Selecciona una opción</option>
                  <option value="inside">Dentro del periodo</option>
                  <option value="outside">Fuera del periodo</option>
                </select>
              </label>
              {loanPurchase.withinWindow === 'outside' && <div style={{fontSize:12,color:'#9fb0c8'}}>El fichaje quedará pendiente hasta que confirmes la transferencia.</div>}
              <div style={{display:'flex',gap:8,justifyContent:'flex-end'}}>
                <button onClick={()=>setLoanPurchase(null)}>Cancelar</button>
                <button onClick={confirmLoanPurchase}>{loanPurchase.withinWindow === 'outside' ? 'Guardar pendiente' : 'Confirmar fichaje'}</button>
              </div>
            </div>
          </div>
        </div>
      )}
      {departurePlayer && (
        <div className="modal-overlay">
          <div className="modal panel">
            <h3>Liberar jugador / terminar contrato</h3>
            <p>¿Cómo salió <strong>{departurePlayer.name}</strong> del equipo?</p>
            <div style={{display:'flex',justifyContent:'flex-end',gap:8,marginTop:14}}>
              <button onClick={()=>setDeparturePlayer(null)}>Cancelar</button>
              <button onClick={()=>confirmDeparture('Contrato terminado')}>Contrato terminado</button>
              <button onClick={()=>confirmDeparture('Liberado')}>Liberado</button>
            </div>
          </div>
        </div>
      )}
      {retirementPlayer && (
        <div className="modal-overlay">
          <div className="modal panel">
            <h3>Retirar jugador</h3>
            <p>¿Confirmas retirar a <strong>{retirementPlayer.name}</strong>? Esta acción quitará al jugador de la plantilla y de las convocatorias, sin modificar el presupuesto.</p>
            <div style={{display:'flex',justifyContent:'flex-end',gap:8,marginTop:14}}>
              <button onClick={()=>setRetirementPlayer(null)}>Cancelar</button>
              <button onClick={confirmRetirement}>Confirmar retirada</button>
            </div>
          </div>
        </div>
      )}

      <div style={{marginTop:12}}>
        {view==='players' && (
          <>
            <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:8}}>
              <h3 style={{margin:0}}>Jugadores</h3>
              <button
                className="icon-btn"
                title="Registrar lesiones"
                aria-label="Registrar lesiones"
                onClick={()=>{setSelectedInjuryIds([]); setInjuryModalOpen(true)}}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z"/>
                </svg>
              </button>
            </div>
            <div className="panel">
              {(() => {
                const groups = [...PLAYER_POSITION_GROUPS, {label:'Enfermería', injured:true}, {label:'CEDIDOS', positions:[], cedidos:true}]
                const renderPlayer = p => {
                  const honor = honorByPlayer.get(String(p.id))
                  return (
                  <div key={p.id} className="squad-player-compact" style={{display:'flex',alignItems:'center',gap:10,justifyContent:'space-between',padding:12,borderRadius:8,background:'rgba(255,255,255,0.01)',minWidth:0,minHeight:112}}>
                    <div style={{display:'flex',alignItems:'center',gap:12,flex:1,minWidth:0,cursor:pendingPlayerIds.has(p.id) ? 'default' : 'pointer'}} onClick={()=>{if(!pendingPlayerIds.has(p.id)) onEdit(p)}}>
                      <PlayerPortrait player={p} honorTier={honor?.tier} honorMatches={honor?.matches || 0} />
                      <div style={{display:'flex',flexDirection:'column',minWidth:0}}>
                        <div style={{fontWeight:800,fontSize:16,display:'flex',alignItems:'baseline',gap:6,flexWrap:'wrap',minWidth:0,lineHeight:1.3}}>
                          <span style={{fontSize:11,color:'var(--muted)',minWidth:26}}>{p.position || '-'}</span>
                          {getCaptainRank(p.id) && <span title={`${captainSlots[getCaptainRank(p.id)-1].label}`} style={{fontSize:11,color:'#ffd27a',fontWeight:800}}>C {getCaptainRank(p.id)}</span>}
                          {p.injured && <span title="Lesionado" aria-label="Lesionado" style={{fontSize:15,color:'#ff8b8b',fontWeight:800}}>✚</span>}
                          <span style={{minWidth:0,overflowWrap:'anywhere'}}>{p.name}</span>
                          <span className={`player-origin-badge ${getPlayerOriginLabel(p).toLowerCase()}`}>{getPlayerOriginLabel(p)}</span>
                          {p.newArrivalSeasonId && p.newArrivalSeasonId === current.activeSeasonId && <span className="new-arrival-badge" title="Fichado durante la temporada actual">RECIÉN LLEGADO</span>}
                          {p.potentialLimitReached && <span className="player-limit-badge" title="Alcanzó su límite de desarrollo">LÍM.</span>}
                        </div>
                        <div style={{fontSize:13,color:'var(--muted)',marginTop:5}}>Dorsal <strong style={{color:'#e6eef8'}}>{p.number||'-'}</strong> · Edad <strong style={{color:'#e6eef8'}}>{p.age||'-'}</strong></div>
                        {p.secondaryPositions && p.secondaryPositions.length > 0 && <div style={{fontSize:11,color:'var(--muted)',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>Secundarias: {p.secondaryPositions.join(', ')}</div>}
                        <div style={{fontSize:12,color:'var(--muted)',marginTop:4,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>Nacionalidad: <strong style={{color:'#e6eef8'}}>{p.nationality || '-'}</strong></div>
                        <div style={{fontSize:12,color:'var(--muted)',marginTop:3}}>Valor: <strong style={{color:'#e6eef8'}}>{p.value === '' || p.value == null ? '-' : formatPlayerValueDisplay(p.value)}</strong></div>
                      </div>
                    </div>
                    <div className="squad-player__actions">
                      <div className="squad-player__ratings">
                        <div><span>Media</span> <strong>{p.rating||'-'}</strong></div>
                        {shouldShowPlayerPotential(p) && <div><span>Pot.</span> <strong>{getPlayerPotentialDisplay(p) ?? '-'}</strong></div>}
                      </div>
                      <div className="squad-player__action-buttons">
                        {pendingPlayerIds.has(p.id) ? <span style={{fontSize:11,color:'#ffd27a',fontWeight:700}}>TRANSFERENCIA PENDIENTE</span> : <>
                        <button className="icon-btn" title="Editar" aria-label={`Editar a ${p.name}`} onClick={()=>onEdit(p)}>E</button>
                        {p.injured ? (
                          <button className="icon-btn" title="Recuperar jugador" aria-label={`Recuperar a ${p.name}`} onClick={()=>recoverPlayer(p)}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                              <path d="m5 12 4 4L19 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                            </svg>
                          </button>
                        ) : (
                          <>
                            {!p.loaned && <button className="icon-btn" title="Vender o liberar" aria-label={`Vender o liberar a ${p.name}`} onClick={()=>onSell(p)}>V</button>}
                            {!p.loaned && <button className="icon-btn" title="Ceder" aria-label={`Ceder a ${p.name}`} onClick={()=>onLoan(p)}>C</button>}
                            {p.loanType === 'from' && p.purchaseOptionPrice && <button className="icon-btn" title={`Fichar por ${p.purchaseOptionPrice}`} aria-label={`Fichar a ${p.name} por ${p.purchaseOptionPrice}`} onClick={()=>buyLoanedPlayer(p)}>€</button>}
                            {p.loaned && <button className="icon-btn" title="Cancelar cesión" aria-label={`Cancelar cesión de ${p.name}`} onClick={()=>endLoan(p)}>×</button>}
                          </>
                        )}
                        </>}
                      </div>
                    </div>
                  </div>
                  )
                }
                return (
                  <div style={{display:'grid',gap:18}}>
                    {groups.map(group => {
                      const players = (current.players||[])
                        .filter(player => {
                          if(group.cedidos) return player.loanType === 'to' || (player.loaned && player.available === false)
                          const outgoingLoan = player.loanType === 'to' || (player.loaned && player.available === false)
                          if(outgoingLoan) return false
                          if(group.injured) return Boolean(player.injured)
                          if(player.injured) return false
                          return group.positions.length
                            ? group.positions.includes((player.position||'').toUpperCase())
                            : !['POR','LI','DFC','LD','CAI','CAD','MCD','MI','MC','MD','MCO','SD','EI','DC','ED'].includes((player.position||'').toUpperCase())
                        })
                      const orderedPlayers = group.cedidos
                        ? players.sort((a,b)=>(a.name||'').localeCompare(b.name||''))
                        : sortPlayersByPosition(players)
                      if(!orderedPlayers.length) return null
                      return <section key={group.label}>
                        <h4 style={{margin:'0 0 8px',color:'#d7e4f2'}}>{group.label} <span style={{fontSize:12,color:'var(--muted)'}}>({orderedPlayers.length})</span></h4>
                        <div className="squad-player-grid">{orderedPlayers.map(renderPlayer)}</div>
                      </section>
                    })}
                  </div>
                )
              })()}
            </div>
          </>
        )}

        {injuryModalOpen && (
          <div className="modal-overlay">
            <div className="modal panel" style={{maxHeight:'90vh',overflowY:'auto'}}>
              <h3>Registrar lesiones</h3>
              <div style={{display:'grid',gap:6,marginTop:10}}>
                {sortPlayersByPosition((current.players || []).filter(player =>
                  player.loanType !== 'to' && !(player.loaned && player.available === false)
                )).map(player => (
                  <label key={player.id} style={{display:'flex',alignItems:'center',gap:10,padding:8,background:'rgba(255,255,255,0.02)',borderRadius:6}}>
                    <input
                      type="checkbox"
                      checked={player.injured || selectedInjuryIds.includes(player.id)}
                      disabled={Boolean(player.injured)}
                      onChange={event => setSelectedInjuryIds(previous =>
                        event.target.checked
                          ? [...previous, player.id]
                          : previous.filter(id => id !== player.id)
                      )}
                    />
                    <span style={{flex:1}}>{player.name} · {player.position || '-'} · #{player.number || '-'}</span>
                    {player.injured && <strong style={{fontSize:12,color:'#ff8b8b'}}>Lesionado</strong>}
                  </label>
                ))}
              </div>
              <div style={{display:'flex',justifyContent:'flex-end',gap:8,marginTop:14}}>
                <button onClick={()=>{setInjuryModalOpen(false); setSelectedInjuryIds([])}}>Cancelar</button>
                <button onClick={saveInjuries}>Guardar</button>
              </div>
            </div>
          </div>
        )}

        {view==='captains' && (
          <div className="panel" style={{maxWidth:620}}>
            <h3 style={{marginTop:0}}>Capitanes del equipo</h3>
            <div style={{display:'grid',gap:10}}>
              {captainSlots.map(slot => (
                <label key={slot.key} style={{display:'grid',gridTemplateColumns:'130px 1fr',gap:8,alignItems:'center'}}>
                  <span>{slot.label}</span>
                  <select
                    aria-label={slot.label}
                    value={captainDraft[slot.key] || ''}
                    onChange={e=>onCaptainChange(slot.key, e.target.value)}
                  >
                    <option value="">Sin asignar</option>
                    {(current.players||[]).map(player => (
                      <option key={player.id} value={player.id}>{player.name}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div style={{display:'flex',justifyContent:'flex-end',marginTop:14}}>
              <button onClick={saveCaptains}>Guardar capitanes</button>
            </div>
          </div>
        )}

        {view==='performance' && <Performance />}
        {view==='transfers' && <Transfers />}
      </div>
    </div>
  )
}

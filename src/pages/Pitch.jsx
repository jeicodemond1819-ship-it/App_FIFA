import React, { useRef, useState, useEffect } from 'react'
import Cropper from 'react-easy-crop'
import { useCareer } from '../context/CareerContext'
import { useToast } from '../context/ToastContext'
import defaultPitch from '../../Cancha Futbol.jpg'

export default function Pitch({adapter = null}){
  const {
    current: careerCurrent,
    movePlayerCategory: clubMovePlayerCategory,
    movePlayerCategoryAt: clubMovePlayerCategoryAt,
    swapPlayersCategories: clubSwapPlayersCategories,
    clearStartingPlayers: clubClearStartingPlayers,
    updateCareer: clubUpdateCareer,
    createLineup: clubCreateLineup,
    selectLineup: clubSelectLineup,
    renameLineup: clubRenameLineup,
    deleteLineup: clubDeleteLineup,
    updateLineupPlayer: clubUpdateLineupPlayer,
    addPlayerToLineup: clubAddPlayerToLineup,
    removePlayerFromLineup: clubRemovePlayerFromLineup,
    replaceLineupPlayer: clubReplaceLineupPlayer,
    clearLineup: clubClearLineup
  } = useCareer()
  const current = adapter?.data || careerCurrent
  const movePlayerCategory = adapter?.actions.movePlayerCategory || clubMovePlayerCategory
  const movePlayerCategoryAt = adapter?.actions.movePlayerCategoryAt || clubMovePlayerCategoryAt
  const swapPlayersCategories = adapter?.actions.swapPlayersCategories || clubSwapPlayersCategories
  const clearStartingPlayers = adapter?.actions.clearStartingPlayers || clubClearStartingPlayers
  const updateCareer = adapter?.actions.updateCareer || clubUpdateCareer
  const createLineup = adapter?.actions.createLineup || clubCreateLineup
  const selectLineup = adapter?.actions.selectLineup || clubSelectLineup
  const renameLineup = adapter?.actions.renameLineup || clubRenameLineup
  const deleteLineup = adapter?.actions.deleteLineup || clubDeleteLineup
  const updateLineupPlayer = adapter?.actions.updateLineupPlayer || clubUpdateLineupPlayer
  const addPlayerToLineup = adapter?.actions.addPlayerToLineup || clubAddPlayerToLineup
  const removePlayerFromLineup = adapter?.actions.removePlayerFromLineup || clubRemovePlayerFromLineup
  const replaceLineupPlayer = adapter?.actions.replaceLineupPlayer || clubReplaceLineupPlayer
  const clearLineup = adapter?.actions.clearLineup || clubClearLineup
  const pitchRef = useRef()
  const benchRef = useRef()
  const reservesRef = useRef()
  const othersRef = useRef()
  const { showToast } = useToast()
  const [tempImage, setTempImage] = useState(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null)
  const [pinch, setPinch] = useState(null)
  const [swapModal, setSwapModal] = useState(null)
  const [draggingPlayer, setDraggingPlayer] = useState(null)

  const getDetailColor = (pos) => {
    if(!pos) return '#6fb2ff'
    const p = (pos||'').toUpperCase()
    // POR -> orange
    if(p === 'POR') return '#ff8a6b'
    // defenders: LI, DFC, LD, CAI, CAD -> yellow
    if(['LI','DFC','LD','CAI','CAD'].includes(p)) return '#ffd66b'
    // midfield: MCD, MI, MC, MD, MCO -> green
    if(['MCD','MI','MC','MD','MCO'].includes(p)) return '#7be29b'
    // forwards: EI, SD, DC, ED -> blue
    if(['EI','SD','DC','ED'].includes(p)) return '#6fb2ff'
    return '#6fb2ff'
  }

  function getPositionColor(position){
    const pos = (position || '').toUpperCase()
    if(['POR'].includes(pos)) return 'gk'
    if(['LI','DFC','LD','CAI','CAD'].includes(pos)) return 'def'
    if(['MCD','MI','MC','MD','MCO'].includes(pos)) return 'mid'
    if(['SD','EI','DC','ED'].includes(pos)) return 'att'
    return 'def'
  }

  function isOutgoingLoan(player){
    if(adapter) return false
    return player?.loanType === 'to' || (player?.loaned && player?.available === false)
  }

    // reset crop when editor closes
  useEffect(()=>{
    if(!editorOpen){
      setCrop({x:0,y:0})
      setCroppedAreaPixels(null)
      setZoom(1)
    }
  },[editorOpen])

  if(!current) return <div className="panel">Crea o abre una carrera para ver el XI.</div>

  const activeLineup = (current.lineups||[]).find(lineup => lineup.id === current.activeLineupId) || (current.lineups||[])[0]
  const activeLineupId = activeLineup?.id
  const activeLineupIds = new Set((activeLineup?.players||[]).map(entry => entry.playerId))
  const benchCount = (current.players||[]).filter(p => p.category === 'bench' && !activeLineupIds.has(p.id) && !isOutgoingLoan(p)).length

  function getDefaultStartingCoords(index = 0){
    const slots = [
      {x: 18, y: 28},
      {x: 30, y: 20},
      {x: 46, y: 24},
      {x: 62, y: 20},
      {x: 78, y: 28},
      {x: 18, y: 62},
      {x: 30, y: 72},
      {x: 46, y: 70},
      {x: 62, y: 72},
      {x: 78, y: 62},
      {x: 50, y: 46},
    ]
    return slots[index % slots.length]
  }

  function onDragStart(e, playerId){
    const p = (current.players||[]).find(x=>x.id===playerId)
    if(p && isOutgoingLoan(p)){
      e.preventDefault()
      showToast(`${p.name || 'Jugador'} cedido: no puede colocarse en el XI`)
      return
    }
    // prevent starting a drag when interacting with internal buttons/controls
    try{
      if(e.target && e.target.closest && e.target.closest('button, .icon-btn')){
        e.preventDefault()
        return
      }
    }catch(err){}
    // include origin so drops know where it's from
    try{
      console.debug && console.debug('[dragstart]', playerId, e.target && e.target.tagName)
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', playerId)
    }catch(err){ console.warn('dragstart err', err) }
  }

  function onDragOver(e){
    e.preventDefault()
    try{ if(e.dataTransfer) e.dataTransfer.dropEffect = 'move' }catch(err){}
  }

  function onDragEnter(e){
    e.preventDefault()
    try{ if(e.dataTransfer) e.dataTransfer.dropEffect = 'move' }catch(err){}
    console.debug && console.debug('[dragenter]', e.currentTarget && e.currentTarget.className)
  }

  // touch pinch to zoom on pitch
  function onPitchTouchStart(e){
    if(e.touches && e.touches.length===2){
      const dx = e.touches[0].clientX - e.touches[1].clientX
      const dy = e.touches[0].clientY - e.touches[1].clientY
      const dist = Math.hypot(dx,dy)
      setPinch({start: dist, init: (current.pitchMeta && current.pitchMeta.zoom) || 100})
    }
  }
  function onPitchTouchMove(e){
    if(pinch && e.touches && e.touches.length===2){
      const dx = e.touches[0].clientX - e.touches[1].clientX
      const dy = e.touches[0].clientY - e.touches[1].clientY
      const dist = Math.hypot(dx,dy)
      const ratio = dist / pinch.start
      const newZoom = Math.max(50, Math.min(200, Math.round(pinch.init * ratio)))
      // persist zoom immediately (stored as percent)
      try{ updateCareer(current.id, { pitchMeta: {...(current.pitchMeta||{}), zoom: newZoom} }) }catch(err){ }
    }
  }
  function onPitchTouchEnd(e){ setPinch(null) }

  function getPitchCoords(clientX, clientY){
    const rect = pitchRef.current?.getBoundingClientRect()
    if(!rect || !rect.width || !rect.height) return null
    return {
      x: Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100)),
      y: Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100)),
    }
  }

  function onPlayerPointerDown(e, playerId){
    const player = (current.players || []).find(item => item.id === playerId)
    if(e.button !== 0 || !player || isOutgoingLoan(player)) return
    if(adapter && e.target?.closest?.('button')) return

    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setDraggingPlayer({playerId, pointerId: e.pointerId, coords: getPitchCoords(e.clientX, e.clientY)})
  }

  function onPlayerPointerMove(e, playerId){
    if(!draggingPlayer || draggingPlayer.playerId !== playerId || draggingPlayer.pointerId !== e.pointerId) return
    e.preventDefault()
    setDraggingPlayer(currentDrag => ({...currentDrag, coords: getPitchCoords(e.clientX, e.clientY)}))
  }

  function finishPlayerPointerDrag(e, playerId){
    if(!draggingPlayer || draggingPlayer.playerId !== playerId || draggingPlayer.pointerId !== e.pointerId) return
    e.preventDefault()
    e.stopPropagation()
    const coords = getPitchCoords(e.clientX, e.clientY) || draggingPlayer.coords
    if(coords){
      updateLineupPlayer(current.id, activeLineupId, playerId, coords)
    }
    e.currentTarget.releasePointerCapture?.(e.pointerId)
    setDraggingPlayer(null)
  }

  function onDrop(e){
    e.preventDefault()

    const playerId = e.dataTransfer.getData('text/plain')
    if(!playerId) return

    const p = (current.players || []).find(x => x.id === playerId)

    if(!p) return

    if(isOutgoingLoan(p)){
      showToast(`${p.name || 'Jugador'} cedido: no puede colocarse en la cancha`)
      return
    }

    const startingPlayers = getStartingPlayers()

    // Si ya hay 11, no permitimos meter otro directamente.
    if(
      startingPlayers.length >= 11 &&
      !startingPlayers.some(x => x.id === playerId)
    ){
      showToast('El XI está completo. Usa "Intercambiar XI".')
      return
    }

    const rect = pitchRef.current.getBoundingClientRect()

    const x = ((e.clientX - rect.left) / rect.width) * 100
    const y = ((e.clientY - rect.top) / rect.height) * 100

    if(activeLineupIds.has(playerId)){
      updateLineupPlayer(current.id, activeLineupId, playerId, {x, y})
    }else{
      addPlayerToLineup(current.id, activeLineupId, playerId, {x, y})
    }
  }

    function onDropToCategory(e, category, ref){
    e.preventDefault()

    const playerId = e.dataTransfer.getData('text/plain')
    if(!playerId) return

    const p = (current.players || []).find(x => x.id === playerId)
    if(!p) return

    if(isOutgoingLoan(p)){
      showToast(`${p.name || 'Jugador'} cedido: no puede moverse aquí`)
      return
    }

    /*
      XI:
      Si ya hay 11, NO permitimos meter otro directamente.
      El intercambio debe hacerse desde banquillo/reservas mediante el botón.
    */
    if(category === 'starting'){
      const startingPlayers = getStartingPlayers()

      if(!startingPlayers.some(x => x.id === playerId) && startingPlayers.length >= 11){
        showToast('El XI está completo. Usa "Intercambiar XI" para reemplazar un jugador.')
        return
      }
    }

    /*
      Banquillo:
      Si ya hay 7, no permitimos meter un octavo.
      El usuario debe usar el sistema de intercambio.
    */
    if(category === 'bench'){
      const benchPlayers = getBenchPlayers()

      if(!benchPlayers.some(x => x.id === playerId) && benchPlayers.length >= 7){
        showToast('El banquillo está completo. Usa "Intercambiar banquillo".')
        return
      }
    }

    if(!ref || !ref.current) return

    const rect = ref.current.getBoundingClientRect()

    const y = Math.max(
      0,
      Math.min(rect.height, e.clientY - rect.top)
    )

    const list = (current.players || []).filter(x => {
      if(isOutgoingLoan(x)) return false
      if(activeLineupIds.has(x.id)) return false
      if(category === 'starting'){
        return x.category === 'starting' || x.positionCoords
      }

      if(category === 'bench'){
        return x.category === 'bench'
      }

      if(category === 'reserves'){
        return x.category === 'reserves'
      }

      return !x.category ||
        (
          x.category !== 'starting' &&
          x.category !== 'bench' &&
          x.category !== 'reserves'
        )
    })

    const index = Math.round(
      (y / Math.max(rect.height, 1)) * list.length
    )

    if(category === 'starting'){
      addPlayerToLineup(current.id, activeLineupId, playerId)
      return
    }

    removePlayerFromLineup(current.id, activeLineupId, playerId)
    movePlayerCategoryAt(current.id, playerId, category, index)
  }

  // global pointer handlers for crop dragging
  

  const starting = getStartingPlayers()
  const captainOrder = ['first', 'second', 'third', 'fourth']
  const activeCaptainId = captainOrder
    .map(slot => current.captains?.[slot])
    .find(playerId => playerId && starting.some(player => player.id === playerId && !isOutgoingLoan(player)))
  const bench = (current.players||[]).filter(p => p.category === 'bench' && !activeLineupIds.has(p.id) && !isOutgoingLoan(p))
  const reserves = (current.players||[]).filter(p => p.category === 'reserves' && !activeLineupIds.has(p.id) && !isOutgoingLoan(p))
  const others = (current.players||[]).filter(p => !activeLineupIds.has(p.id) && !isOutgoingLoan(p) && p.category !== 'bench' && p.category !== 'reserves')

  function getStartingPlayers(){
    return (activeLineup?.players||[])
      .map(entry => {
        const player = (current.players||[]).find(item => item.id === entry.playerId)
        return player ? {...player, positionCoords: entry.positionCoords} : null
      })
      .filter(Boolean)
  }

  function getBenchPlayers(){
    return bench
  }

  function getReservePlayers(){
    return reserves
  }

  function moveToStarting(player){
    if(isOutgoingLoan(player)){
      showToast('Jugador cedido: no puede ponerse en el XI')
      return
    }

    const startingPlayers = getStartingPlayers()

    if(startingPlayers.some(p => p.id === player.id)){
      return
    }

    if(startingPlayers.length < 11){
      const nextCoords = getDefaultStartingCoords(startingPlayers.length)
      addPlayerToLineup(current.id, activeLineupId, player.id, nextCoords)
      showToast(`${player.name} entró al XI`)
      return
    }

    setSwapModal({
      type: 'starting',
      playerId: player.id,
      playerName: player.name
    })
  }

    function moveToBench(player){
    if(isOutgoingLoan(player)){
      showToast('Jugador cedido: no puede ir al banquillo')
      return
    }

    const benchPlayers = getBenchPlayers()

    // Ya está en el banquillo
    if(benchPlayers.some(p => p.id === player.id)){
      return
    }

    // Hay espacio
    if(benchPlayers.length < 7){
      removePlayerFromLineup(current.id, activeLineupId, player.id)
      movePlayerCategory(current.id, player.id, 'bench')

      showToast(`${player.name} entró al banquillo`)
      return
    }

    // Banquillo lleno → intercambio
    setSwapModal({
      type: 'bench',
      playerId: player.id,
      playerName: player.name
    })
  }

  function executeSwap(targetPlayerId){
    if(!swapModal) return

    const playerId = swapModal.playerId

    if(swapModal.type === 'startingToBench'){
      replaceLineupPlayer(current.id, activeLineupId, targetPlayerId, playerId)
      movePlayerCategory(current.id, playerId, 'bench')
    }else if(swapModal.type === 'starting'){
      replaceLineupPlayer(current.id, activeLineupId, playerId, targetPlayerId)
      const source = (current.players||[]).find(player => player.id === playerId)
      removePlayerFromLineup(current.id, activeLineupId, targetPlayerId)
      if(source?.category && source.category !== 'starting') movePlayerCategory(current.id, targetPlayerId, source.category)
      movePlayerCategory(current.id, playerId, null)
    }else{
      swapPlayersCategories(current.id, playerId, targetPlayerId)
    }

    setSwapModal(null)

    const player = (current.players || []).find(p => p.id === playerId)
    if(player){
      showToast(`${player.name} intercambiado correctamente`)
    }
  }

  function handleClearStarting(){
    const startingPlayers = getStartingPlayers()

    if(startingPlayers.length === 0){
      showToast('El XI ya está vacío')
      return
    }

    clearLineup(current.id, activeLineupId)
    showToast('XI limpiado: los jugadores fueron enviados a reservas')
  }

  function handleClearBench(){
    if(bench.length === 0){
      showToast('El banquillo ya está vacío')
      return
    }

    bench.forEach(player => movePlayerCategory(current.id, player.id, 'reserves'))
    showToast('Banquillo limpiado: los jugadores fueron enviados a reservas')
  }

  return (
    <div>
      <h2>XI / Alineación</h2>
      <div className="panel" style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap',marginBottom:12}}>
        <strong>Plantillas</strong>
        {(current.lineups||[]).map(lineup => (
          <button
            key={lineup.id}
            className={lineup.id === activeLineupId ? 'active' : ''}
            onClick={() => selectLineup(current.id, lineup.id)}
          >
            {lineup.name} ({lineup.players.length}/11)
          </button>
        ))}
        <button onClick={() => createLineup(current.id)} title="Crear plantilla">+</button>
        {activeLineup && (
          <>
            <button onClick={() => {
              const name = window.prompt('Nombre de la plantilla', activeLineup.name)
              if(name !== null) renameLineup(current.id, activeLineup.id, name)
            }}>Renombrar</button>
            <button
              onClick={() => deleteLineup(current.id, activeLineup.id)}
              disabled={(current.lineups||[]).length <= 1}
            >
              Eliminar
            </button>
          </>
        )}
      </div>
        <div style={{display:'flex',flexDirection:'column',gap:12,alignItems:'stretch'}}>
          <div className="panel" style={{flex:1, minWidth:0, display:'flex', flexDirection:'column'}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:8}}>
                <div style={{display:'flex',alignItems:'center',gap:8}}>
                  <div style={{fontWeight:800}}>Campo</div>
                  <button
                    onClick={() => showToast('XI guardado')}
                    style={{
                      background:'transparent',
                      border:'1px solid rgba(255,255,255,0.06)',
                      color:'var(--muted)',
                      padding:'6px 10px',
                      borderRadius:8
                    }}
                  >
                    Guardar XI
                  </button>
                  <button
                    onClick={handleClearStarting}
                    style={{
                      background:'transparent',
                      border:'1px solid rgba(255,255,255,0.06)',
                      color:'var(--muted)',
                      padding:'6px 10px',
                      borderRadius:8
                    }}
                  >
                    Limpiar XI
                  </button>
                </div>
                <div style={{fontSize:13,color:'var(--muted)'}}>Fondo: Cancha Futbol.jpg (predeterminado)</div>
              </div>
                <div
                  ref={pitchRef}
                  className="pitch"
                  onDragOver={onDragOver}
                  onDrop={onDrop}
                  style={{
                    display:'flex',
                    width:'100%',
                    flex:1,
                    position:'relative',
                    backgroundImage:`url(${current.pitchImage || defaultPitch})`,
                    backgroundRepeat:'no-repeat',
                    backgroundSize:(current.pitchMeta && current.pitchMeta.zoom
                      ? `${current.pitchMeta.zoom}%`
                      : '100% auto'),
                    backgroundPosition:(current.pitchMeta
                      ? `${current.pitchMeta.x || 50}% ${current.pitchMeta.y || 50}%`
                      : 'center')
                  }}
                >
                  {starting.map(p => (
                    <div
                      key={p.id}
                      onPointerDown={(e)=>onPlayerPointerDown(e,p.id)}
                      onPointerMove={(e)=>onPlayerPointerMove(e,p.id)}
                      onPointerUp={(e)=>finishPlayerPointerDrag(e,p.id)}
                      onPointerCancel={(e)=>finishPlayerPointerDrag(e,p.id)}
                      style={{
                        position:'absolute',
                        left:`${(draggingPlayer?.playerId === p.id ? draggingPlayer.coords?.x : p.positionCoords?.x) ?? 50}%`,
                        top:`${(draggingPlayer?.playerId === p.id ? draggingPlayer.coords?.y : p.positionCoords?.y) ?? 50}%`,
                        transform:'translate(-50%, -50%)',
                        width:110,
                        textAlign:'center',
                        zIndex:5,
                        cursor:draggingPlayer?.playerId === p.id ? 'grabbing' : 'grab',
                        touchAction:'none',
                        userSelect:'none'
                      }}
                    >
                      <div className={`player-card-xi position-${getPositionColor(p.position)}`} style={{position:'relative'}}>
                        {p.id === activeCaptainId && (
                          <span
                            title="Capitán del XI"
                            style={{
                              position:'absolute',
                              top:-8,
                              right:-8,
                              minWidth:24,
                              height:20,
                              padding:'2px 5px',
                              borderRadius:6,
                              background:'#ffd27a',
                              color:'#18202a',
                              fontSize:10,
                              fontWeight:800,
                              lineHeight:'16px',
                              boxShadow:'0 3px 8px rgba(0,0,0,0.35)'
                            }}
                          >C</span>
                        )}
                        <div className="player-card-xi__top">
                          <span className="player-card-xi__stat">{p.rating || ''}</span>
                          <span className="player-card-xi__number">{p.number || ''}</span>
                        </div>
                        <div className="player-card-xi__name">{p.name}</div>
                        <div className="player-card-xi__position">{p.position || ''}</div>
                        <div className="player-card-xi__secondary">{(p.secondaryPositions || []).join(' / ')}</div>
                        <div className="player-card-xi__age">{p.age ? `${p.age} años` : ''}</div>
                      </div>
                    </div>
                  ))}

                  {starting.length < 11 ? (
                    <div
                      style={{
                        position:'absolute',
                        top:10,
                        left:'50%',
                        transform:'translateX(-50%)',
                        padding:'6px 12px',
                        color:'#ffd27a',
                        textAlign:'center',
                        fontWeight:700,
                        background:'rgba(0,0,0,0.45)',
                        borderRadius:8,
                        zIndex:10
                      }}
                    >
                      XI incompleto: {starting.length}/11
                    </div>
                  ) : (
                    <div
                      style={{
                        position:'absolute',
                        top:10,
                        left:'50%',
                        transform:'translateX(-50%)',
                        padding:'6px 12px',
                        color:'#7be29b',
                        textAlign:'center',
                        fontWeight:700,
                        background:'rgba(0,0,0,0.45)',
                        borderRadius:8,
                        zIndex:10
                      }}
                    >
                      XI completo: 11/11
                    </div>
                  )}
                </div>
                
          {benchCount < 7 && (
            <div style={{
              marginTop:8,
              padding:10,
              background:'rgba(255,210,122,0.06)',
              border:'1px solid rgba(255,210,122,0.15)',
              borderRadius:8,
              textAlign:'center',
              fontWeight:700,
              color:'#ffd27a'
            }}>
              Banquillo incompleto: {benchCount}/7
            </div>
          )}

          {benchCount === 7 && (
            <div style={{
              marginTop:8,
              padding:10,
              background:'rgba(123,226,155,0.06)',
              border:'1px solid rgba(123,226,155,0.15)',
              borderRadius:8,
              textAlign:'center',
              fontWeight:700,
              color:'#7be29b'
            }}>
              Banquillo completo: 7/7
            </div>
          )}
        </div>

          <div style={{width:'100%',display:'flex',flexDirection:'column',gap:12}}>
          <div className="panel" style={{order:1,...(benchCount >= 7 ? { boxShadow:'0 0 0 3px rgba(255,107,107,0.06)', border:'1px solid var(--danger)'} : {})}}>
            <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,marginBottom:12}}>
              <h3 style={{margin:0}}>Banquillo</h3>
              <button onClick={handleClearBench} disabled={bench.length === 0}>
                Limpiar banquillo
              </button>
            </div>
            <div ref={benchRef} onDragEnter={onDragEnter} onDragOver={onDragOver} onDrop={(e)=>onDropToCategory(e,'bench',benchRef)} style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(180px,1fr))',gap:8,alignItems:'start'}}>
            {bench.map(p=> (
              <div key={p.id} draggable={!isOutgoingLoan(p)} onDragStart={(e)=>onDragStart(e,p.id)} className={`player-card-squad ${getPositionColor(p.position)}`} style={{marginBottom:8,opacity:isOutgoingLoan(p)?0.6:1}}>
                <div className="player-card-squad__top">
                  <span className="player-card-squad__stat">{p.rating || ''}</span>
                  <span className="player-card-squad__number">{p.number || ''}</span>
                </div>
                <div className="player-card-squad__name">{p.name} {p.loaned && <span className="loaned-tag">{p.loanType === 'to' ? 'CEDIDO A' : 'CEDIDO DE'}</span>}</div>
                <div className="player-card-squad__position">{p.position || ''}</div>
                <div className="player-card-squad__secondary">{(p.secondaryPositions || []).join(' / ')}</div>
                <div className="player-card-squad__age">{p.age ? `${p.age} años` : ''}</div>
                <div style={{marginTop:6}}>
                  <button
                    onClick={() => moveToStarting(p)}
                    disabled={isOutgoingLoan(p)}
                  >
                    {getStartingPlayers().length >= 11
                      ? 'Intercambiar con XI'
                      : 'Poner en XI'}
                  </button>
                </div>
              </div>
            ))}
            </div>
          </div>

          <div className="panel" style={{order:2}}>
            <h3>Reservas</h3>
            <div ref={reservesRef} onDragEnter={onDragEnter} onDragOver={onDragOver} onDrop={(e)=>onDropToCategory(e,'reserves',reservesRef)} style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(180px,1fr))',gap:8,alignItems:'start'}}>
            {reserves.map(p=> (
              <div key={p.id} draggable={!isOutgoingLoan(p)} onDragStart={(e)=>onDragStart(e,p.id)} className={`player-card-squad ${getPositionColor(p.position)}`} style={{marginBottom:8,opacity:isOutgoingLoan(p)?0.6:1}}>
                <div className="player-card-squad__top">
                  <span className="player-card-squad__stat">{p.rating || ''}</span>
                  <span className="player-card-squad__number">{p.number || ''}</span>
                </div>
                <div className="player-card-squad__name">{p.name} {p.loaned && <span className="loaned-tag">{p.loanType === 'to' ? 'CEDIDO A' : 'CEDIDO DE'}</span>}</div>
                <div className="player-card-squad__position">{p.position || ''}</div>
                <div className="player-card-squad__secondary">{(p.secondaryPositions || []).join(' / ')}</div>
                <div className="player-card-squad__age">{p.age ? `${p.age} años` : ''}</div>
                <div style={{
                  marginTop:6,
                  display:'flex',
                  gap:6,
                  justifyContent:'center',
                  flexWrap:'wrap'
                }}>
                  <button
                    onClick={() => moveToStarting(p)}
                    disabled={isOutgoingLoan(p)}
                  >
                    {getStartingPlayers().length >= 11
                      ? 'Intercambiar XI'
                      : 'Poner en XI'}
                  </button>

                  <button
                    onClick={() => moveToBench(p)}
                    disabled={isOutgoingLoan(p)}
                  >
                    {getBenchPlayers().length >= 7
                      ? 'Intercambiar banquillo'
                      : 'Poner en banquillo'}
                  </button>
                </div>
              </div>
            ))}
            </div>
          </div>

          {others.length > 0 && (
            <div className="panel">
              <h3>Jugadores nuevos</h3>
              <div ref={othersRef} onDragEnter={onDragEnter} onDragOver={onDragOver} onDrop={(e)=>onDropToCategory(e,null,othersRef)} style={{display:'flex',flexDirection:'column',gap:8}}>
              {others.map(p=> (
                <div key={p.id} draggable={!isOutgoingLoan(p)} onDragStart={(e)=>onDragStart(e,p.id)} className={`player-card-squad ${getPositionColor(p.position)}`} style={{marginBottom:8,opacity:isOutgoingLoan(p)?0.6:1}}>
                  <div className="player-card-squad__top">
                    <span className="player-card-squad__stat">{p.rating || ''}</span>
                    <span className="player-card-squad__number">{p.number || ''}</span>
                  </div>
                  <div className="player-card-squad__name">{p.name} {p.loaned && <span className="loaned-tag">{p.loanType === 'to' ? 'CEDIDO A' : 'CEDIDO DE'}</span>}</div>
                  <div className="player-card-squad__position">{p.position || ''}</div>
                  <div className="player-card-squad__secondary">{(p.secondaryPositions || []).join(' / ')}</div>
                  <div className="player-card-squad__age">{p.age ? `${p.age} años` : ''}</div>
                  <div style={{
                    marginTop:6,
                    display:'flex',
                    gap:6,
                    justifyContent:'center',
                    flexWrap:'wrap'
                  }}>
                    <button
                      onClick={() => moveToStarting(p)}
                      disabled={isOutgoingLoan(p)}
                    >
                      {getStartingPlayers().length >= 11
                        ? 'Intercambiar XI'
                        : 'Poner en XI'}
                    </button>

                    <button
                      onClick={() => moveToBench(p)}
                      disabled={isOutgoingLoan(p)}
                    >
                      {getBenchPlayers().length >= 7
                        ? 'Intercambiar banquillo'
                        : 'Poner en banquillo'}
                    </button>

                    <button
                      onClick={() => movePlayerCategory(current.id, p.id, 'reserves')}
                      disabled={isOutgoingLoan(p)}
                    >
                      A reservas
                    </button>
                  </div>
                </div>
              ))}
              </div>
            </div>
          )}
        </div>
      </div>
      {swapModal && (
        <div className="modal-overlay">
          <div className="modal panel" style={{maxWidth:520}}>
            <h3>
              {swapModal.type === 'startingToBench'
                ? 'Intercambiar con el banquillo'
                : swapModal.type === 'starting'
                ? 'Intercambiar con el XI'
                : 'Intercambiar con el banquillo'}
            </h3>

            <p style={{color:'var(--muted)',marginTop:6}}>
              Selecciona el jugador que será reemplazado.
            </p>

            <div style={{
              display:'grid',
              gridTemplateColumns:'repeat(2, 1fr)',
              gap:8,
              marginTop:12,
              maxHeight:420,
              overflowY:'auto'
            }}>
              {(swapModal.type === 'starting'
                ? getStartingPlayers()
                : getBenchPlayers()
              ).map(target => (
                <button
                  key={target.id}
                  onClick={() => executeSwap(target.id)}
                  style={{
                    padding:10,
                    textAlign:'left',
                    cursor:'pointer'
                  }}
                >
                  <strong>{target.name}</strong>
                  <div style={{
                    fontSize:12,
                    color:'var(--muted)',
                    marginTop:3
                  }}>
                    {target.position || ''} · {target.rating || ''}
                  </div>
                </button>
              ))}
            </div>

            <div style={{
              display:'flex',
              justifyContent:'flex-end',
              marginTop:12
            }}>
              <button
                onClick={() => setSwapModal(null)}
                style={{
                  background:'transparent',
                  border:'1px solid rgba(255,255,255,0.06)'
                }}
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
      {editorOpen && (
        <div className="modal-overlay">
          <div className="modal panel" style={{maxWidth:720}}>
            <h3>Ajustar fondo del pitch</h3>
            <div style={{display:'grid',gridTemplateColumns:'1fr 260px',gap:12,marginTop:12}}>
              <div style={{border:'1px solid rgba(255,255,255,0.04)',borderRadius:8,overflow:'hidden',height:320,background:'#051022',position:'relative'}}>
                <Cropper
                  image={tempImage}
                  crop={crop}
                  zoom={zoom}
                  aspect={null}
                  onCropChange={setCrop}
                  onZoomChange={setZoom}
                  onCropComplete={(croppedArea, croppedPixels)=>setCroppedAreaPixels(croppedPixels)}
                />
              </div>
              <div style={{display:'flex',flexDirection:'column',gap:10}}>
                <label>Zoom: {Math.round(zoom*100)}%
                  <input type="range" min="1" max="3" step="0.01" value={zoom} onChange={e=>setZoom(Number(e.target.value))} />
                </label>
                <div style={{display:'flex',gap:8,marginTop:6,justifyContent:'flex-end'}}>
                  <button onClick={()=>{ setEditorOpen(false); setTempImage(null) }} style={{background:'transparent',border:'1px solid rgba(255,255,255,0.06)'}}>Cancelar</button>
                  <button onClick={async ()=>{
                    // crop according to cropRect relative to preview container and save
                                    if(!croppedAreaPixels){ showToast('Selecciona el área'); return }
                                    const getCroppedImg = (imageSrc, pixelCrop) => {
                                      return new Promise((resolve, reject)=>{
                                        const image = new Image()
                                        image.onload = ()=>{
                                          const canvas = document.createElement('canvas')
                                          const max = 1024
                                          const cropW = pixelCrop.width
                                          const cropH = pixelCrop.height
                                          const scale = Math.min(1, max / Math.max(cropW, cropH))
                                          canvas.width = Math.round(cropW * scale)
                                          canvas.height = Math.round(cropH * scale)
                                          const ctx = canvas.getContext('2d')
                                          ctx.drawImage(image, pixelCrop.x, pixelCrop.y, pixelCrop.width, pixelCrop.height, 0,0, canvas.width, canvas.height)
                                          resolve(canvas.toDataURL('image/jpeg', 0.85))
                                        }
                                        image.onerror = reject
                                        image.src = imageSrc
                                      })
                                    }
                                    try{
                                      const data = await getCroppedImg(tempImage, croppedAreaPixels)
                                      updateCareer(current.id, { pitchImage: data, pitchMeta: { zoom: Math.round(zoom*100), crop: {...croppedAreaPixels} } })
                                      showToast('Fondo del pitch guardado')
                                      setEditorOpen(false)
                                      setTempImage(null)
                                    }catch(err){ console.error(err); showToast('Error al recortar la imagen') }
                  }}>Guardar</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

import React, { useRef, useState } from 'react'
import { useCareer } from '../context/CareerContext'
import { useToast } from '../context/ToastContext'
import PlayerCard from '../components/PlayerCard'
import PlayerModal from '../components/PlayerModal'
import TransferModal from '../components/TransferModal'
import PlayerAddFlow from '../components/PlayerAddFlow'
import { formatMoneyInput, parseMoneyValue } from '../utils/format'
import CatalogSearchModal from '../components/CatalogSearchModal'
import { sortPlayersByPosition } from '../utils/playerPositions'

export default function Interests(){
  const { current, updateCareer, buyInterest, loanInterest, addPendingTransfer, addInterest, moveInterestToLongTerm, restoreLongTermInterest, removeInterest, tradePlayer } = useCareer()
  const [transfer, setTransfer] = useState(null)
  const [buyModal, setBuyModal] = useState(null)
  const [editingInterest, setEditingInterest] = useState(null)
  const [adding, setAdding] = useState(false)
  const [catalogSearch, setCatalogSearch] = useState(false)
  const [trade, setTrade] = useState(null)
  const [activeGroup, setActiveGroup] = useState('current')
  const currentImportRef = useRef(null)
  const longTermImportRef = useRef(null)
  const { showToast } = useToast()

  if(!current) return <div className="panel">Crea o abre una carrera para ver intereses.</div>
  const longTermInterests = current.longTermInterests || []
  const selectedGroup = activeGroup === 'longTerm' && longTermInterests.length > 0 ? 'longTerm' : 'current'
  const visibleInterests = selectedGroup === 'longTerm' ? longTermInterests : current.interests || []
  const orderedInterests = sortPlayersByPosition(visibleInterests)
  const pendingPlayerIds = new Set((current.transfers || [])
    .filter(transfer => transfer.pending)
    .flatMap(transfer => [transfer.playerId, transfer.outgoingPlayerId].filter(Boolean)))

  function onBuy(p){ setBuyModal({player:p, price:''}) }
  function saveInterestEdit(patch){
    if(!editingInterest) return
    const field = editingInterest.group === 'longTerm' ? 'longTermInterests' : 'interests'
    updateCareer(current.id, {
      [field]: (current[field] || []).map(player =>
        player.id === editingInterest.player.id ? {...player, ...patch} : player
      ),
    })
    showToast('Jugador de intereses actualizado')
  }

  function confirmBuy(withinWindow){
    if(!buyModal) return
    if(!withinWindow){ showToast('Indica si estás dentro o fuera del periodo de traspasos'); return }
    const priceNum = parseMoneyValue(buyModal.price)
    if(isNaN(priceNum) || priceNum < 0){ showToast('Introduce un precio válido'); return }
    if(withinWindow === 'outside'){
      const added = addPendingTransfer(current.id, {
        type:'buy',
        playerId:buyModal.player.id,
        player:buyModal.player,
        price:priceNum,
      })
      setBuyModal(null)
      showToast(added ? 'Fichaje pendiente hasta confirmar la transferencia' : 'Ya existe una transferencia pendiente para este jugador')
      return
    }
    const ok = buyInterest(current.id, buyModal.player.id, priceNum)
    if(ok){
      showToast('Compra realizada')
    }else{
      showToast('Compra fallida: presupuesto insuficiente o jugador ya en plantilla')
    }
    setBuyModal(null)
  }

  function onLoan(p){ setTransfer({type:'loan_in', player:p}) }
  function confirmLoan({club, fee, duration, loanWithOption, purchaseOptionPrice, withinWindow}){
    if(withinWindow === 'outside'){
      const added = addPendingTransfer(current.id, {
        type:'loan_in',
        playerId:transfer.player.id,
        player:transfer.player,
        price:fee,
        club,
        duration,
        loanWithOption,
        purchaseOptionPrice,
      })
      showToast(added ? 'Cesión pendiente hasta confirmar la transferencia' : 'Ya existe una transferencia pendiente para este jugador')
      setTransfer(null)
      return
    }
    const ok = loanInterest(current.id, transfer.player.id, fee, club, {duration, loanWithOption, purchaseOptionPrice})
    if(ok){
      showToast('Cesión desde intereses añadida')
    }else{
      showToast('Cesión fallida: dorsal ocupada o presupuesto insuficiente')
    }
    setTransfer(null)
  }

  function confirmTrade(){
    if(!trade) return
    const amount = parseMoneyValue(trade.extraCash)
    if(isNaN(amount) || amount < 0){ showToast('Introduce una cantidad válida'); return }
    if(amount > Number(current.budget || 0)){ showToast('Presupuesto insuficiente'); return }
    if(!trade.withinWindow){ showToast('Indica si estás dentro o fuera del periodo de traspasos'); return }
    if(trade.withinWindow === 'outside'){
      const outgoingPlayer = (current.players || []).find(player => player.id === trade.outgoingId)
      const added = addPendingTransfer(current.id, {
        type:'trade',
        playerId:trade.player.id,
        player:trade.player,
        outgoingPlayerId:trade.outgoingId,
        outgoingPlayer,
        price:amount,
      })
      setTrade(null)
      showToast(added ? 'Intercambio pendiente hasta confirmar la transferencia' : 'Ya existe una transferencia pendiente para uno de estos jugadores')
      return
    }
    const ok = tradePlayer(current.id, trade.player.id, trade.outgoingId, amount)
    setTrade(null)
    showToast(ok ? 'Intercambio realizado' : 'No se pudo completar el intercambio')
  }

  function exportInterestGroup(group){
    const interests = group === 'longTerm' ? longTermInterests : current.interests || []
    if(!interests.length){
      showToast(`No hay intereses ${group === 'longTerm' ? 'a largo plazo' : 'actuales'} para exportar`)
      return
    }
    const blob = new Blob([JSON.stringify(interests, null, 2)], {type:'application/json'})
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${current.name || 'club'}-${group === 'longTerm' ? 'intereses-largo-plazo' : 'intereses'}.json`
    anchor.click()
    URL.revokeObjectURL(url)
    showToast('Intereses exportados')
  }

  function importInterestGroup(file, group){
    if(!file) return
    const reader = new FileReader()
    reader.onerror = () => showToast('No se pudo leer el archivo de intereses')
    reader.onload = () => {
      try{
        const parsed = JSON.parse(reader.result)
        const imported = Array.isArray(parsed) ? parsed : parsed?.interests
        if(!Array.isArray(imported) || imported.some(player => !player || typeof player !== 'object' || !player.name)){
          showToast('El archivo no contiene una lista válida de intereses')
          return
        }
        const field = group === 'longTerm' ? 'longTermInterests' : 'interests'
        const otherGroup = group === 'longTerm' ? current.interests || [] : longTermInterests
        const usedIds = new Set(otherGroup.map(player => String(player.id)))
        const normalized = imported.map((player, index) => {
          const id = player.id != null && !usedIds.has(String(player.id))
            ? player.id
            : `interest-${Date.now()}-${index}-${Math.random().toString(36).slice(2,8)}`
          usedIds.add(String(id))
          return {...player, id}
        })
        updateCareer(current.id, {[field]:normalized})
        showToast(`${group === 'longTerm' ? 'Intereses a largo plazo' : 'Intereses actuales'} importados`)
      }catch(error){
        console.error(error)
        showToast('Archivo de intereses inválido')
      }
    }
    reader.readAsText(file)
  }

  return (
    <div>
      <h2>Intereses</h2>
      <div style={{marginTop:8}}>
        <button onClick={()=> setAdding(true)}>+ Añadir interés</button>
        <button onClick={()=>setCatalogSearch(true)}>Filtrar jugadores</button>
        <button onClick={()=>exportInterestGroup('current')}>Exportar intereses</button>
        <button onClick={()=>currentImportRef.current?.click()}>Importar intereses</button>
        <button onClick={()=>exportInterestGroup('longTerm')}>Exportar largo plazo</button>
        <button onClick={()=>longTermImportRef.current?.click()}>Importar largo plazo</button>
        <input ref={currentImportRef} type="file" accept="application/json,.json" hidden onChange={event=>{importInterestGroup(event.target.files?.[0], 'current'); event.target.value = ''}} />
        <input ref={longTermImportRef} type="file" accept="application/json,.json" hidden onChange={event=>{importInterestGroup(event.target.files?.[0], 'longTerm'); event.target.value = ''}} />
      </div>

      {adding && <PlayerAddFlow disableNumber showCurrentClub onClose={()=>setAdding(false)} onAdd={(player)=>{ addInterest(current.id, player); setAdding(false); showToast('Interés añadido') }} />}
      {catalogSearch && <CatalogSearchModal
        interests={[...(current.interests || []), ...longTermInterests]}
        squad={current.players || []}
        onClose={()=>setCatalogSearch(false)}
        onAdd={player=>{ addInterest(current.id, player); showToast('Interés añadido') }}
      />}

      {transfer && <TransferModal type={transfer.type} player={transfer.player} onClose={()=>setTransfer(null)} onConfirm={transfer.type==='buy'? confirmBuy: confirmLoan} />}
      {editingInterest && <PlayerModal
        player={editingInterest.player}
        players={[]}
        allowClubEdit
        onClose={()=>setEditingInterest(null)}
        onSave={saveInterestEdit}
      />}

      {buyModal && (
        <div className="modal-overlay">
          <div className="modal panel">
            <h3>Comprar jugador</h3>
            <div style={{display:'grid',gap:8,marginTop:12}}>
              <div>Jugador <strong>{buyModal.player.name}</strong></div>
              <label>Precio de compra<input value={buyModal.price} onChange={e=>setBuyModal(prev=>({...prev,price:formatMoneyInput(e.target.value)}))} /></label>
              <label>Periodo de traspasos
                <select value={buyModal.withinWindow || ''} onChange={e=>setBuyModal(prev=>({...prev,withinWindow:e.target.value}))}>
                  <option value="">Selecciona una opción</option>
                  <option value="inside">Dentro del periodo</option>
                  <option value="outside">Fuera del periodo</option>
                </select>
              </label>
              {buyModal.withinWindow === 'outside' && <div style={{fontSize:12,color:'#9fb0c8'}}>El jugador quedará pendiente hasta que confirmes la transferencia.</div>}
              <div style={{display:'flex',gap:8,justifyContent:'flex-end'}}>
                <button onClick={()=>setBuyModal(null)} style={{background:'transparent',border:'1px solid rgba(255,255,255,0.06)'}}>Cancelar</button>
                <button onClick={()=>confirmBuy(buyModal.withinWindow)}>{buyModal.withinWindow === 'outside' ? 'Guardar pendiente' : 'Confirmar compra'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {trade && (
        <div className="modal-overlay">
          <div className="modal panel">
            <h3>Intercambiar jugador</h3>
            <div style={{display:'grid',gap:10,marginTop:12}}>
              <div>Jugador recibido <strong>{trade.player.name}</strong></div>
              <label>Jugador que sale
                <select value={trade.outgoingId} onChange={e=>setTrade(prev=>({...prev,outgoingId:e.target.value}))}>
                  <option value="">Selecciona un jugador</option>
                  {(current.players||[]).filter(p=>p.loanType !== 'to').map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
              <label>Dinero adicional (opcional)
                <input type="text" value={trade.extraCash} onChange={e=>setTrade(prev=>({...prev,extraCash:formatMoneyInput(e.target.value)}))} />
              </label>
              <label>Periodo de traspasos
                <select value={trade.withinWindow || ''} onChange={e=>setTrade(prev=>({...prev,withinWindow:e.target.value}))}>
                  <option value="">Selecciona una opción</option>
                  <option value="inside">Dentro del periodo</option>
                  <option value="outside">Fuera del periodo</option>
                </select>
              </label>
              <div style={{display:'flex',gap:8,justifyContent:'flex-end'}}>
                <button onClick={()=>setTrade(null)}>Cancelar</button>
                <button onClick={confirmTrade} disabled={!trade.outgoingId}>Confirmar intercambio</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {longTermInterests.length > 0 && (
        <div className="tabs" style={{marginTop:12}}>
          <button className={selectedGroup === 'current' ? 'active' : ''} onClick={()=>setActiveGroup('current')}>Intereses</button>
          <button className={selectedGroup === 'longTerm' ? 'active' : ''} onClick={()=>setActiveGroup('longTerm')}>Largo plazo</button>
        </div>
      )}

      <div className="panel" style={{marginTop:12}}>
        <div className="player-grid">
          {orderedInterests.map(p=> <PlayerCard
            key={p.id}
            player={p}
            pending={pendingPlayerIds.has(p.id)}
            onEdit={player=>setEditingInterest({player, group:selectedGroup})}
            onBuy={pendingPlayerIds.has(p.id) ? undefined : onBuy}
            onLoan={pendingPlayerIds.has(p.id) ? undefined : onLoan}
            onTrade={pendingPlayerIds.has(p.id) ? undefined : player=>setTrade({player, outgoingId:'', extraCash:''})}
            onArchive={selectedGroup === 'current' ? player => {
              moveInterestToLongTerm(current.id, player.id)
              setActiveGroup('longTerm')
              showToast(`${player.name} movido a intereses de largo plazo`)
            } : undefined}
            onRestore={selectedGroup === 'longTerm' ? player => {
              restoreLongTermInterest(current.id, player.id)
              showToast(`${player.name} volvió a Intereses`)
            } : undefined}
            onDelete={player => {
            if(!confirm(`¿Eliminar el interés de ${player.name}?`)) return
            removeInterest(current.id, player.id)
            showToast('Interés eliminado')
          }} />)}
        </div>
      </div>
    </div>
  )
}

import React, { useRef, useState } from 'react'
import { useCareer } from '../context/CareerContext'
import { useToast } from '../context/ToastContext'

const transferTypes = {
  buy: 'COMPRA',
  buy_option: 'COMPRA DEFINITIVA',
  sell: 'VENTA',
  loan_in: 'CESIÓN RECIBIDA',
  loan_out: 'CESIÓN',
  trade: 'INTERCAMBIO',
  loan_cancelled_in: 'FIN DE CESIÓN RECIBIDA',
  loan_cancelled_out: 'FIN DE CESIÓN',
}

function getTransferPlayer(transfer){
  return transfer.player || transfer.playerSnapshot || null
}

function getTransferPlayerName(transfer){
  return getTransferPlayer(transfer)?.name || transfer.playerId || 'Jugador'
}

function formatMoney(value){
  if(value === null || value === undefined || value === '') return '—'
  const amount = Number(value)
  if(!Number.isFinite(amount)) return '—'
  return new Intl.NumberFormat('es-ES', {style:'currency',currency:'EUR',maximumFractionDigits:0}).format(amount)
}

function TransferEditor({transfer, seasons, onClose, onSave}){
  const player = getTransferPlayer(transfer) || {}
  const [draft, setDraft] = useState({
    seasonId: transfer.seasonId || '',
    playerName: player.name || '',
    otherPlayerName: transfer.outgoingPlayer?.name || '',
    club: transfer.buyerClub || transfer.club || player.originClub || player.currentClub || '',
    amount: String(transfer.type === 'loan_out' ? transfer.fee ?? '' : transfer.price ?? ''),
    percent: String(Math.round(Number(transfer.percent ?? 1) * 100)),
    duration: transfer.duration || player.loanDuration || '',
    withOption: Boolean(transfer.loanWithOption || player.loanWithOption),
    optionPrice: String(transfer.purchaseOptionPrice || player.purchaseOptionPrice || ''),
  })

  function save(){
    const updatedPlayer = player.name !== draft.playerName
      ? {...player, name:draft.playerName.trim()}
      : player
    const patch = {
      seasonId: draft.seasonId || null,
      ...(transfer.player ? {player:updatedPlayer} : {}),
      ...(transfer.playerSnapshot ? {playerSnapshot:updatedPlayer} : {}),
      ...(transfer.type === 'sell' ? {
        buyerClub:draft.club.trim(),
        price:Number(draft.amount || 0),
        percent:Math.max(0, Math.min(1, Number(draft.percent || 0) / 100)),
        amount:Math.round(Number(draft.amount || 0) * Math.max(0, Math.min(1, Number(draft.percent || 0) / 100))),
      } : {}),
      ...(transfer.type === 'loan_in' || transfer.type === 'loan_out' ? {
        club:draft.club.trim(),
        duration:draft.duration.trim(),
      } : {}),
      ...(transfer.type === 'loan_out' ? {fee:Number(draft.amount || 0)} : {}),
      ...(transfer.type === 'loan_in' ? {
        loanWithOption:draft.withOption,
        purchaseOptionPrice:draft.withOption ? Number(draft.optionPrice || 0) : 0,
        price:Number(draft.amount || 0),
      } : {}),
      ...(transfer.type === 'buy' || transfer.type === 'buy_option' || transfer.type === 'trade'
        ? {price:Number(draft.amount || 0)}
        : {}),
      ...(transfer.type === 'trade' ? {
        outgoingPlayer:{
          ...(transfer.outgoingPlayer || {}),
          name:draft.otherPlayerName.trim(),
        },
      } : {}),
      ...(transfer.type === 'buy' || transfer.type === 'buy_option' || transfer.type === 'trade'
        ? {player:{
          ...player,
          name:draft.playerName.trim(),
          ...(draft.club.trim() ? {originClub:draft.club.trim(), currentClub:draft.club.trim()} : {}),
        }}
        : {}),
      ...(transfer.type === 'loan_in'
        ? {player:{
          ...updatedPlayer,
          name:draft.playerName.trim(),
          loanDuration:draft.duration.trim() || null,
          loanWithOption:draft.withOption,
          purchaseOptionPrice:draft.withOption ? Number(draft.optionPrice || 0) : null,
        }}
        : {}),
    }

    onSave(patch)
  }

  return (
    <div className="modal-overlay">
      <div className="modal panel">
        <h3 style={{marginTop:0}}>Editar registro de transferencia</h3>
        <div style={{fontSize:12,color:'var(--muted)'}}>{transfer.pending
          ? 'Edita las condiciones de la operación pendiente antes de confirmar el fichaje.'
          : 'Estos cambios solo modifican el historial, no la plantilla ni el presupuesto.'}</div>
        <div style={{display:'grid',gap:10,marginTop:12,maxHeight:'65vh',overflowY:'auto'}}>
          <label>Temporada
            <select value={draft.seasonId} onChange={event=>setDraft({...draft,seasonId:event.target.value})}>
              <option value="">Sin temporada</option>
              {seasons.map(season=><option key={season.id} value={season.id}>{season.name}</option>)}
            </select>
          </label>
          <label>Jugador
            <input value={draft.playerName} onChange={event=>setDraft({...draft,playerName:event.target.value})} />
          </label>
          {transfer.type === 'trade' && <label>Jugador recibido a cambio
            <input value={draft.otherPlayerName} onChange={event=>setDraft({...draft,otherPlayerName:event.target.value})} />
          </label>}
          {(transfer.type === 'sell' || transfer.type === 'loan_in' || transfer.type === 'loan_out' || transfer.type === 'buy' || transfer.type === 'buy_option' || transfer.type === 'trade') && (
            <label>{transfer.type === 'sell' || transfer.type === 'loan_out' ? 'Club de destino' : 'Club de origen'}
              <input value={draft.club} onChange={event=>setDraft({...draft,club:event.target.value})} />
            </label>
          )}
          {['buy','buy_option','sell','trade','loan_in','loan_out'].includes(transfer.type) && (
            <label>{transfer.type === 'sell' ? 'Precio acordado' : transfer.type === 'loan_out' ? 'Compensación recibida' : transfer.type === 'loan_in' ? 'Coste de la cesión' : 'Monto'}
              <input type="number" min="0" step="1" value={draft.amount} onChange={event=>setDraft({...draft,amount:event.target.value})} />
            </label>
          )}
          {transfer.type === 'sell' && <label>Porcentaje recibido (%)
            <input type="number" min="0" max="100" value={draft.percent} onChange={event=>setDraft({...draft,percent:event.target.value})} />
          </label>}
          {(transfer.type === 'loan_in' || transfer.type === 'loan_out') && <label>Duración de la cesión
            <input value={draft.duration} onChange={event=>setDraft({...draft,duration:event.target.value})} placeholder="Ej. 1 temporada" />
          </label>}
          {transfer.type === 'loan_in' && <>
            <label style={{display:'flex',alignItems:'center',gap:8}}>
              <input type="checkbox" checked={draft.withOption} onChange={event=>setDraft({...draft,withOption:event.target.checked})} />
              Incluir opción de compra
            </label>
            {draft.withOption && <label>Monto ofrecido
              <input type="number" min="0" step="1" value={draft.optionPrice} onChange={event=>setDraft({...draft,optionPrice:event.target.value})} />
            </label>}
          </>}
        </div>
        <div style={{display:'flex',gap:8,justifyContent:'flex-end',marginTop:14}}>
          <button onClick={onClose} style={{background:'transparent',border:'1px solid rgba(255,255,255,0.12)',color:'var(--muted)'}}>Cancelar</button>
          <button onClick={save}>Guardar cambios</button>
        </div>
      </div>
    </div>
  )
}

export default function Transfers(){
  const { current, updateCareer, undoTransfer, deleteTransferRecord, updateTransferRecord, confirmPendingTransfer, clearTransferHistory } = useCareer()
  const { showToast } = useToast()
  const importRef = useRef(null)
  const [editingTransfer, setEditingTransfer] = useState(null)
  if(!current) return null

  const transfers = current.transfers || []
  const seasons = current.seasons || []
  const seasonIds = new Set(seasons.map(season => season.id))
  const unassignedTransfers = transfers.filter(transfer => !transfer.seasonId || !seasonIds.has(transfer.seasonId))

  function exportTransfers(){
    const blob = new Blob([JSON.stringify(transfers, null, 2)], {type:'application/json'})
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${current.name || 'transfers'}-transfers.json`
    a.click()
    URL.revokeObjectURL(url)
    showToast('Historial de transferencias exportado')
  }

  function importTransfers(file){
    if(!file) return
    const reader = new FileReader()
    reader.onerror = () => showToast('No se pudo leer el archivo de transferencias')
    reader.onload = () => {
      try{
        const parsed = JSON.parse(reader.result)
        const imported = Array.isArray(parsed) ? parsed : parsed?.transfers
        if(!Array.isArray(imported) || imported.some(transfer => !transfer || typeof transfer !== 'object' || !transfer.type)){
          showToast('El archivo no contiene un historial válido de transferencias')
          return
        }
        if(!confirm(`Se reemplazará el historial actual (${transfers.length} registros) por ${imported.length} registros. Esta acción no modifica jugadores ni presupuesto. ¿Continuar?`)) return
        const usedIds = new Set()
        const normalized = imported.map((transfer, index) => {
          const id = transfer.id != null && !usedIds.has(String(transfer.id))
            ? transfer.id
            : `transfer-${Date.now()}-${index}-${Math.random().toString(36).slice(2,8)}`
          usedIds.add(String(id))
          return {...transfer, id, seasonId:transfer.seasonId || current.activeSeasonId || null}
        })
        updateCareer(current.id, {transfers:normalized})
        showToast('Historial de transferencias importado')
      }catch(error){
        console.error(error)
        showToast('Archivo de transferencias inválido')
      }
    }
    reader.readAsText(file)
  }

  function saveTransfer(transfer, patch){
    updateTransferRecord(current.id, transfer.id, patch)
    setEditingTransfer(null)
    showToast('Registro de transferencia actualizado')
  }

  function renderTransfer(transfer, index){
    const player = getTransferPlayer(transfer) || {}
    const name = getTransferPlayerName(transfer)
    const club = transfer.buyerClub || transfer.club || player.originClub || player.currentClub
    const typeLabel = transferTypes[transfer.type] || String(transfer.type).replaceAll('_',' ').toUpperCase()
    const details = []

    if(transfer.type === 'buy'){
      details.push(`Desde ${club || 'club no registrado'} · ${formatMoney(transfer.price)}`)
    }else if(transfer.type === 'buy_option'){
      details.push(`Desde ${club || 'club no registrado'} · ${formatMoney(transfer.price)}`)
    }else if(transfer.type === 'sell'){
      details.push(`Hacia ${transfer.buyerClub || 'club no registrado'} · Precio ${formatMoney(transfer.price)} · Recibido ${formatMoney(transfer.amount)}`)
    }else if(transfer.type === 'loan_in'){
      details.push(`Desde ${transfer.club || 'club no registrado'} · Duración: ${transfer.duration || player.loanDuration || 'No registrada'}`)
      if(transfer.loanWithOption || player.loanWithOption){
        details.push(`Opción de compra: ${formatMoney(transfer.purchaseOptionPrice || player.purchaseOptionPrice)}`)
      }
    }else if(transfer.type === 'loan_out'){
      details.push(`Hacia ${transfer.club || 'club no registrado'} · Duración: ${transfer.duration || player.loanDuration || 'No registrada'}`)
    }else if(transfer.type === 'trade'){
      details.push(`A cambio de ${transfer.outgoingPlayer?.name || transfer.outgoingPlayerId || 'jugador no registrado'} · Club: ${club || 'no registrado'}`)
      if(Number(transfer.price || 0) > 0) details.push(`Monto adicional: ${formatMoney(transfer.price)}`)
    }else if(transfer.type === 'loan_cancelled_in'){
      details.push(`Cesión desde ${player.loanClub || transfer.club || 'club no registrado'} cancelada`)
    }else if(transfer.type === 'loan_cancelled_out'){
      details.push(`Cesión hacia ${player.loanClub || transfer.club || 'club no registrado'} cancelada`)
    }

    const date = new Date(transfer.date)
    const dateLabel = Number.isNaN(date.getTime()) ? 'Fecha no registrada' : date.toLocaleString()

    return (
      <article key={transfer.id || index} style={{padding:12,background:'rgba(255,255,255,0.02)',borderRadius:8,border:'1px solid rgba(255,255,255,0.06)'}}>
        <div style={{fontWeight:900,fontSize:16,color:'#74e6a9',letterSpacing:'.04em'}}>{typeLabel}</div>
        {transfer.pending && <div style={{fontSize:12,color:'#ffd27a',fontWeight:700,marginTop:4}}>PENDIENTE DE CONFIRMACIÓN · Fuera del periodo de traspasos</div>}
        <div style={{fontSize:18,fontWeight:800,marginTop:4}}>{name}</div>
        <div style={{display:'grid',gap:4,fontSize:13,color:'#9fb0c8',marginTop:6}}>
          {details.map((detail, detailIndex)=><div key={detailIndex}>{detail}</div>)}
        </div>
        <div style={{fontSize:11,color:'#6f8794',marginTop:7}}>{dateLabel}</div>
        <div style={{marginTop:10,display:'flex',gap:8,flexWrap:'wrap'}}>
          {transfer.pending ? <>
            <button onClick={()=>setEditingTransfer(transfer)}>Editar</button>
            <button onClick={()=>{
              const ok = confirmPendingTransfer(current.id, transfer.id)
              showToast(ok ? 'Transferencia confirmada' : 'No se pudo completar la transferencia: revisa el presupuesto y que los jugadores sigan disponibles')
            }}>Confirmar transferencia</button>
          </> : <>
            <button onClick={()=>setEditingTransfer(transfer)}>Editar registro</button>
            <button onClick={()=>{
              const ok = undoTransfer(current.id, transfer.id)
              showToast(ok ? 'Transferencia revertida' : 'No se pudo revertir la transferencia')
            }}>Deshacer</button>
            <button onClick={()=>{
              if(!confirm('¿Eliminar este registro del historial? Esta acción no deshace la operación ni modifica jugadores, presupuesto ni intereses.')) return
              deleteTransferRecord(current.id, transfer.id)
              showToast('Registro eliminado')
            }}>Eliminar</button>
          </>}
        </div>
      </article>
    )
  }

  return (
    <div className="panel">
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:10,flexWrap:'wrap'}}>
        <h3>Historial de transferencias</h3>
        <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}>
          <button onClick={exportTransfers}>Exportar historial</button>
          <button onClick={()=>importRef.current?.click()}>Importar historial</button>
          <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={event=>{importTransfers(event.target.files?.[0]); event.target.value = ''}} />
          <button onClick={()=>{
            if(!confirm('¿Limpiar el registro de transferencias y eliminar las salidas por contrato terminado o retirada? Esto no deshace operaciones ni modifica jugadores, presupuesto ni intereses.')) return
            clearTransferHistory(current.id)
            showToast('Registro limpiado')
          }}>Limpiar registro</button>
        </div>
      </div>
      {seasons.slice().reverse().map(season => {
        const seasonTransfers = transfers.filter(transfer => transfer.seasonId === season.id)
        return (
          <section key={season.id} style={{marginTop:12,padding:12,borderRadius:8,background:'rgba(255,255,255,0.015)',border:'1px solid rgba(255,255,255,0.06)'}}>
            <div style={{borderBottom:'1px solid rgba(255,255,255,0.07)',paddingBottom:8}}>
              <h3 style={{margin:'0 0 4px'}}>↔ {season.name}</h3>
              <div style={{fontSize:13,color:'var(--muted)'}}>{season.country || 'País no registrado'} · {season.league || 'Liga no registrada'}</div>
              <div style={{fontSize:12,color:'var(--muted)',marginTop:3}}>{seasonTransfers.length} {seasonTransfers.length === 1 ? 'transferencia' : 'transferencias'}</div>
            </div>
            {seasonTransfers.length
              ? <div style={{display:'grid',gap:8,marginTop:10}}>{seasonTransfers.slice().reverse().map(renderTransfer)}</div>
              : <div style={{fontSize:13,color:'var(--muted)',paddingTop:10}}>No hay transferencias en esta temporada.</div>}
          </section>
        )
      })}
      {unassignedTransfers.length > 0 && (
        <section style={{marginTop:12,padding:12,borderRadius:8,border:'1px solid rgba(255,255,255,0.06)'}}>
          <h3 style={{margin:'0 0 10px'}}>Sin temporada asignada</h3>
          <div style={{display:'grid',gap:8}}>{unassignedTransfers.slice().reverse().map(renderTransfer)}</div>
        </section>
      )}
      {!transfers.length && seasons.length === 0 && <div style={{marginTop:12,color:'var(--muted)'}}>Todavía no hay transferencias registradas.</div>}
      {(current.playerExitHistory || []).length > 0 && (
        <section style={{marginTop:20}}>
          <h3>Salidas de plantilla</h3>
          <div style={{display:'grid',gap:8}}>
            {current.playerExitHistory.slice().reverse().map((entry, idx) => (
              <div key={entry.id || idx} style={{padding:8,background:'rgba(255,255,255,0.01)',borderRadius:6}}>
                <div style={{fontWeight:700}}>{entry.reason}: {entry.name}</div>
                <div style={{fontSize:12,color:'#9fb0c8'}}>Edad: {entry.age ?? '-'} · Media: {entry.rating ?? '-'} · Posición: {entry.position || '-'}</div>
                <div style={{fontSize:11,color:'#6f8794'}}>{entry.date || '-'}</div>
              </div>
            ))}
          </div>
        </section>
      )}
      {editingTransfer && <TransferEditor
        key={editingTransfer.id}
        transfer={editingTransfer}
        seasons={seasons}
        onClose={()=>setEditingTransfer(null)}
        onSave={patch=>saveTransfer(editingTransfer, patch)}
      />}
    </div>
  )
}

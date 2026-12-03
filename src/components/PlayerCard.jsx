import React from 'react'
import { formatPlayerValueDisplay } from '../utils/format'
import {getPlayerOriginLabel, getPlayerPotentialDisplay, shouldShowPlayerPotential} from '../utils/playerOrigin'
import PlayerPortrait from './PlayerPortrait'

export default function PlayerCard({player, pending=false, onEdit, onSell, onLoan, onBuy, onTrade, onArchive, onRestore, onDelete, honorTier=null, honorMatches=0}){
  const loaned = player && player.loaned
  const roleClass = (p=>{
    if(!p) return 'mid'
    const pos = (p.position||'').toUpperCase()
    if(/(ST|LW|RW|CF|FW)/.test(pos)) return 'fwd'
    if(/(CB|LB|RB|LWB|RWB)/.test(pos)) return 'def'
    return 'mid'
  })(player)

  return (
    <div className="player-card">
      <PlayerPortrait player={player} size={84} radius={8} honorTier={honorTier} honorMatches={honorMatches} />
      <div style={{flex:1,display:'flex',flexDirection:'column'}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
          <div style={{fontWeight:800,fontSize:16,display:'flex',alignItems:'center',gap:6,flexWrap:'wrap'}}>
            {player.name || 'Nombre'}
            <span className={`player-origin-badge ${getPlayerOriginLabel(player).toLowerCase()}`}>{getPlayerOriginLabel(player)}</span>
            {player.potentialLimitReached && <span className="player-limit-badge" title="Alcanzó su límite de desarrollo">LÍM.</span>}
          </div>
          <div style={{display:'flex',gap:8,alignItems:'center'}}>
            <div className={`role-badge ${roleClass}`} title={player.position||'Posición'}>{player.position||'N/A'}</div>
            {loaned && <div style={{color:'#ffd27a',fontSize:12,fontWeight:700}}>CEDIDO</div>}
          </div>
        </div>

        <div style={{display:'flex',gap:12,marginTop:10,fontSize:13,color:'#9fb0c8'}}>
          <div>Dorsal <strong style={{color:'#e6eef8'}}>{player.number||'-'}</strong></div>
          <div>Edad <strong style={{color:'#e6eef8'}}>{player.age||'-'}</strong></div>
          <div>Media <strong style={{color:'#e6eef8'}}>{player.rating||'-'}</strong></div>
        </div>

        <div style={{display:'flex',gap:12,marginTop:8,fontSize:13,color:'#9fb0c8',alignItems:'center'}}>
          {shouldShowPlayerPotential(player) && <div>Potencial <strong style={{color:'#e6eef8'}}>{getPlayerPotentialDisplay(player) ?? '-'}</strong></div>}
          <div>Valor <strong style={{color:'#e6eef8'}}>{formatPlayerValueDisplay(player.value)}</strong></div>
          <div style={{marginLeft:'auto',fontSize:12,color:'#94a3b8'}}>{player.nationality||''}</div>
        </div>
        {player.currentClub && <div style={{marginTop:6,fontSize:12,color:'#9fb0c8'}}>Club actual <strong style={{color:'#e6eef8'}}>{player.currentClub}</strong></div>}
        <div style={{marginTop:8,fontSize:13,color:'#9fb0c8'}}>
          <div style={{fontWeight:700}}>{player.position||'-'}</div>
          <div style={{fontSize:12,marginTop:4}}>{(player.secondaryPositions||[]).join(', ')}</div>
        </div>
      </div>

      <div style={{display:'flex',flexDirection:'column',gap:8,marginLeft:8}}>
        {pending ? <div style={{fontSize:11,color:'#ffd27a',fontWeight:700}}>TRANSFERENCIA PENDIENTE</div> : <>
          {onEdit && <button className="icon-btn" title="Editar" onClick={()=>onEdit(player)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/></svg></button>}
          {onSell && !loaned && <button className="icon-btn" title="Vender" onClick={()=>onSell(player)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 3h18v4H3V3zm2 8h14v10H5V11z" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/></svg></button>}
          {onLoan && !loaned && <button className="icon-btn" title="Ceder" onClick={()=>onLoan(player)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 2v20M2 12h20" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/></svg></button>}
          {onBuy && <button className="icon-btn" title="Comprar" onClick={()=>onBuy(player)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M6 2l1.5 4.5L12 8l4.5-1.5L18 2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/></svg></button>}
          {onTrade && <button className="icon-btn" title="Intercambiar" onClick={()=>onTrade(player)}>⇄</button>}
          {(onArchive || onRestore || onDelete) && (
          <div className="player-card__interest-actions">
            {onArchive && <button className="icon-btn" title="Mover a largo plazo" aria-label={`Mover ${player.name} a intereses de largo plazo`} onClick={()=>onArchive(player)}>↘</button>}
            {onRestore && <button className="icon-btn" title="Volver a intereses" aria-label={`Volver a ${player.name} a intereses`} onClick={()=>onRestore(player)}>↗</button>}
            {onDelete && <button className="icon-btn" title="Eliminar interés" onClick={()=>onDelete(player)}>✕</button>}
          </div>
          )}
        </>}
      </div>
    </div>
  )
}

import React from 'react'
import { fallbackPlayerPhoto, getPlayerPhoto } from '../utils/playerPhoto'

const honorTitles = {
  bronce:'bronce',
  plata:'plata',
  oro:'oro',
}

export default function PlayerPortrait({
  player,
  size = 64,
  radius = 6,
  honorTier = null,
  honorMatches = 0,
}){
  const honorTitle = honorTitles[honorTier]
  const honorLabel = honorTitle
    ? `Leyenda de ${honorTitle} · ${honorMatches} partidos con el club`
    : undefined

  return (
    <span
      className={`player-portrait${honorTitle ? ` player-portrait--${honorTitle}` : ''}`}
      style={{width:size,height:size,'--player-portrait-radius':`${radius}px`}}
    >
      <img
        className="player-portrait__image"
        src={getPlayerPhoto(player)}
        onError={fallbackPlayerPhoto}
        alt={`Foto de ${player.name || 'jugador'}`}
        aria-label={honorLabel}
        title={honorLabel}
      />
    </span>
  )
}

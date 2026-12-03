export function isRealPlayer(player){
  return player?.origin === 'real' || player?.catalogId != null
}

export function isYouthPlayer(player){
  return Boolean(
    player?.academy?.promoted ||
    player?.academyTrainingMonths != null ||
    player?.academyReportsCount != null ||
    (player?.potentialMin != null && player?.potentialMax != null)
  )
}

export function shouldShowPlayerPotential(player){
  return isRealPlayer(player) || isYouthPlayer(player)
}

export function getPlayerOriginLabel(player){
  if(isRealPlayer(player)) return 'REAL'
  if(player?.academy?.promoted || player?.academyTrainingMonths != null || player?.academyReportsCount != null) return 'CANTERANO'
  if(isYouthPlayer(player)) return 'JUVENIL'
  return 'ORIGINAL'
}

export function getPlayerPotentialDisplay(player){
  if(!shouldShowPlayerPotential(player)) return null
  if(player?.potentialMin != null || player?.potentialMax != null){
    return `${player.potentialMin ?? '-'}–${player.potentialMax ?? '-'}`
  }
  return player?.potential ?? null
}

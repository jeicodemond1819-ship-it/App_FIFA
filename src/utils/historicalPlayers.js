import { aggregateCompetitionStats } from './performanceStats'
import { sortSeasonsChronologically } from './historicalNumbers'

function playerIdKey(id){
  return id === null || id === undefined ? '' : String(id)
}

function recordTimestamp(value, fallback = 0){
  if(typeof value === 'number' && Number.isFinite(value)) return value
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function findPlayerById(players, playerId){
  const id = playerIdKey(playerId)
  return (players || []).find(player => playerIdKey(player?.id) === id) || null
}

function getTransferPlayer(transfer){
  return transfer?.playerSnapshot || transfer?.player || null
}

function getExitPlayer(entry){
  if(entry?.snapshot) return entry.snapshot
  if(!entry?.playerId) return null
  return {
    id:entry.playerId,
    name:entry.name || '',
    age:entry.age ?? '',
    nationality:entry.nationality || '',
    position:entry.position || '',
    rating:entry.rating ?? '',
    potential:entry.potential ?? '',
    value:entry.value ?? '',
    number:entry.number ?? '',
    photo:entry.photo || null,
    secondaryPositions:entry.secondaryPositions || [],
  }
}

export function getHistoricalPlayerCandidates(career){
  const candidates = new Map()
  const addPlayer = (player, timestamp) => {
    const key = playerIdKey(player?.id)
    if(!key) return
    const existing = candidates.get(key)
    if(!existing || timestamp >= existing.timestamp){
      candidates.set(key, {
        timestamp,
        player:{
          ...(existing?.player || {}),
          ...player,
          id:player.id,
          secondaryPositions:Array.isArray(player.secondaryPositions)
            ? [...player.secondaryPositions]
            : existing?.player.secondaryPositions || [],
        },
      })
    }
  }

  const seasons = career?.seasons || []
  seasons.forEach((season, index) => {
    const timestamp = recordTimestamp(season.completedAt, recordTimestamp(season.startedAt, index))
    ;(season.players || []).forEach(player => addPlayer(player, timestamp))
  })

  ;(career?.transfers || [])
    .slice()
    .sort((first, second) => recordTimestamp(first.date) - recordTimestamp(second.date))
    .forEach(transfer => addPlayer(getTransferPlayer(transfer), recordTimestamp(transfer.date)))

  ;(career?.playerExitHistory || [])
    .slice()
    .sort((first, second) => recordTimestamp(first.date) - recordTimestamp(second.date))
    .forEach(entry => addPlayer(getExitPlayer(entry), recordTimestamp(entry.date)))

  ;(career?.players || []).forEach(player => addPlayer(player, Number.MAX_SAFE_INTEGER))

  return [...candidates.values()]
    .map(({player}) => player)
    .sort((first, second) => (first.name || '').localeCompare(second.name || ''))
}

export function getHistoricalPlayerSeasonHistory(career, historicalPlayer){
  const playerId = playerIdKey(historicalPlayer?.playerId ?? historicalPlayer?.snapshot?.id)
  if(!playerId) return []
  const currentPlayer = findPlayerById(career?.players, playerId)

  return (career?.seasons || []).map(season => {
    const seasonPlayer = findPlayerById(season.players, playerId)
    const stats = season.playerCompetitionStats?.[playerId]
    const transfer = (career?.transfers || []).find(entry =>
      playerIdKey(entry.playerId ?? getTransferPlayer(entry)?.id) === playerId &&
      entry.seasonId === season.id
    )
    const exit = (career?.playerExitHistory || []).find(entry =>
      playerIdKey(entry.playerId) === playerId && entry.seasonId === season.id
    )
    const activePlayer = season.id === career?.activeSeasonId ? currentPlayer : null
    if(!seasonPlayer && !stats && !transfer && !exit && !activePlayer) return null

    const seasonSnapshot = seasonPlayer || getTransferPlayer(transfer) || getExitPlayer(exit) || activePlayer
    return {
      season,
      number:getHistoricalPlayerSeasonNumber(
        historicalPlayer,
        season,
        seasonSnapshot?.number || ''
      ),
      player:seasonSnapshot || {},
      hasStats:Boolean(stats),
      stats:aggregateCompetitionStats(stats),
    }
  }).filter(Boolean)
}

export function getHistoricalPlayerSeasonNumber(historicalPlayer, season, sourceNumber = ''){
  const seasonNumbers = historicalPlayer?.seasonNumbers || {}
  return Object.prototype.hasOwnProperty.call(seasonNumbers, season?.id)
    ? seasonNumbers[season.id]
    : sourceNumber
}

function normalizeHistoricalDorsal(value){
  const raw = String(value ?? '').trim()
  if(!/^\d+$/.test(raw)) return null
  const number = Number(raw)
  return Number.isInteger(number) && number >= 1 && number <= 99 ? number : null
}

export function getDorsalAdjustmentKey(playerId, seasonId){
  return `${playerIdKey(playerId)}|${playerIdKey(seasonId)}`
}

export function validateManualDorsalAddition(playerId, seasonId, candidates = []){
  if(!playerIdKey(playerId) || !playerIdKey(seasonId)){
    return {valid:false, message:'Selecciona una temporada y un jugador.'}
  }
  const key = getDorsalAdjustmentKey(playerId, seasonId)
  if((Array.isArray(candidates) ? candidates : []).some(candidate => candidate.key === key)){
    return {valid:false, key, message:'Este jugador ya está agregado para esa temporada.'}
  }
  return {valid:true, key, message:''}
}

function getHistoricalPlayerProfiles(career){
  const profiles = new Map(
    getHistoricalPlayerCandidates(career)
      .map(player => [playerIdKey(player.id), player])
      .filter(([playerId]) => playerId)
  )
  for(const legend of career?.historicalPlayers || []){
    const playerId = playerIdKey(legend?.playerId ?? legend?.snapshot?.id)
    if(playerId && !profiles.has(playerId)){
      profiles.set(playerId, {...(legend.snapshot || {}), id:playerId})
    }
  }
  for(const season of career?.seasons || []){
    for(const playerId of Object.keys(season?.playerCompetitionStats || {})){
      if(!profiles.has(playerId)) profiles.set(playerId, {id:playerId})
    }
  }
  return [...profiles.values()]
}

export function getDorsalCandidates(dorsal, career, overrides = {}){
  const requestedNumber = normalizeHistoricalDorsal(dorsal)
  if(!requestedNumber) return []
  const profiles = getHistoricalPlayerProfiles(career)
  const legendByPlayerId = new Map(
    (career?.historicalPlayers || []).map(legend => [
      playerIdKey(legend?.playerId ?? legend?.snapshot?.id),
      legend,
    ]).filter(([playerId]) => playerId)
  )
  const seasonOrder = new Map(
    sortSeasonsChronologically(career?.seasons)
      .map((season, index) => [playerIdKey(season?.id), index])
  )
  const rowsByKey = new Map()

  for(const player of profiles){
    const playerId = playerIdKey(player?.id)
    if(!playerId) continue
    const historicalPlayer = legendByPlayerId.get(playerId) || {
      playerId,
      snapshot:player,
    }
    const seasonHistory = getHistoricalPlayerSeasonHistory(career, historicalPlayer)
    for(const entry of seasonHistory){
      const {season, number, stats} = entry
      const key = getDorsalAdjustmentKey(playerId, season?.id)
      const hasOverride = Object.prototype.hasOwnProperty.call(overrides || {}, key) &&
        typeof overrides[key] === 'boolean'
      const hasDorsal = normalizeHistoricalDorsal(number) === requestedNumber
      if(!hasDorsal && !hasOverride) continue
      const closingSnapshot = findPlayerById(season.players, playerId)
      const currentRosterPlayer = season?.id === career?.activeSeasonId
        ? findPlayerById(career?.players, playerId)
        : null
      const automatic = season?.completed === true &&
        Boolean(closingSnapshot) &&
        hasDorsal &&
        stats.matches >= 1
      const current = Boolean(currentRosterPlayer) &&
        season?.id === career?.activeSeasonId &&
        season?.completed !== true &&
        normalizeHistoricalDorsal(currentRosterPlayer.number) === requestedNumber
      const origin = automatic
        ? 'Cumple la regla'
        : current
          ? 'Temporada en curso'
          : 'Otras temporadas'
      rowsByKey.set(key, {
        key,
        season:season?.name || 'Temporada sin nombre',
        seasonId:season?.id || '',
        playerId,
        number,
        name:entry.player?.name || player.name || 'Nombre no registrado',
        photo:entry.player?.photo || entry.player?.faceUrl ||
          player.photo || player.faceUrl || null,
        position:entry.player?.position || player.position || 'Posición no registrada',
        nationality:entry.player?.nationality || player.nationality ||
          'Nacionalidad no registrada',
        matches:entry.hasStats ? stats.matches : null,
        goals:entry.hasStats ? stats.goals : null,
        assists:entry.hasStats ? stats.assists : null,
        stats,
        hasStats:entry.hasStats,
        automatic,
        current,
        hasDorsal,
        origin,
      })
    }
  }

  return [...rowsByKey.values()].sort((first, second) =>
    (seasonOrder.get(playerIdKey(first.seasonId)) ?? Number.MAX_SAFE_INTEGER) -
      (seasonOrder.get(playerIdKey(second.seasonId)) ?? Number.MAX_SAFE_INTEGER) ||
    first.name.localeCompare(second.name) ||
    first.playerId.localeCompare(second.playerId)
  )
}

export function applyDorsalOverrides(candidates, overrides = {}){
  return (candidates || []).map(candidate => {
    const hasManualOverride = Object.prototype.hasOwnProperty.call(overrides || {}, candidate.key) &&
      typeof overrides[candidate.key] === 'boolean'
    return {
      ...candidate,
      included:hasManualOverride ? overrides[candidate.key] : candidate.automatic,
      manuallyAdjusted:hasManualOverride,
    }
  })
}

export function getDorsalPlayersForSeason(career, seasonId){
  const season = (career?.seasons || []).find(item => playerIdKey(item?.id) === playerIdKey(seasonId))
  if(!season) return []
  const profiles = new Map(
    getHistoricalPlayerProfiles(career).map(player => [playerIdKey(player.id), player])
  )
  const legendByPlayerId = new Map(
    (career?.historicalPlayers || []).map(legend => [
      playerIdKey(legend?.playerId ?? legend?.snapshot?.id),
      legend,
    ]).filter(([playerId]) => playerId)
  )
  const players = []

  for(const playerId of Object.keys(season.playerCompetitionStats || {})){
    const player = profiles.get(playerId) || {id:playerId}
    const historicalPlayer = legendByPlayerId.get(playerId) || {
      playerId,
      snapshot:player,
    }
    const entry = getHistoricalPlayerSeasonHistory(career, historicalPlayer)
      .find(history => playerIdKey(history.season?.id) === playerIdKey(season.id))
    if(!entry?.hasStats) continue
    players.push({
      playerId,
      seasonId:season.id,
      season:season.name || 'Temporada sin nombre',
      name:entry.player?.name || player.name || 'Nombre no registrado',
      photo:entry.player?.photo || entry.player?.faceUrl ||
        player.photo || player.faceUrl || null,
      position:entry.player?.position || player.position || 'Posición no registrada',
      nationality:entry.player?.nationality || player.nationality ||
        'Nacionalidad no registrada',
      matches:entry.stats.matches,
      goals:entry.stats.goals,
      assists:entry.stats.assists,
      hasStats:true,
    })
  }
  return players.sort((first, second) =>
    first.name.localeCompare(second.name) || first.playerId.localeCompare(second.playerId)
  )
}

export function getDorsalHistory(dorsal, career){
  const requestedNumber = normalizeHistoricalDorsal(dorsal)
  if(!requestedNumber) return []
  const overrides = career?.ajustesDorsalesHistoricos?.[String(requestedNumber)] || {}
  return applyDorsalOverrides(
    getDorsalCandidates(requestedNumber, career, overrides),
    overrides
  ).filter(candidate => candidate.included)
}

export function hasUnregisteredSeasonDorsals(career){
  const legendsByPlayerId = new Map(
    (career?.historicalPlayers || []).map(legend => [
      playerIdKey(legend?.playerId ?? legend?.snapshot?.id),
      legend,
    ]).filter(([playerId]) => playerId)
  )
  for(const season of career?.seasons || []){
    if(season?.completed !== true) continue
    for(const [playerId, competitions] of Object.entries(season.playerCompetitionStats || {})){
      const stats = aggregateCompetitionStats(competitions)
      if(stats.matches < 1) continue
      const closingSnapshot = findPlayerById(season.players, playerId)
      const historicalPlayer = legendsByPlayerId.get(playerId)
      const history = historicalPlayer
        ? getHistoricalPlayerSeasonHistory(career, historicalPlayer)
        : []
      const sourceNumber = history.find(entry => entry.season.id === season.id)?.number ??
        closingSnapshot?.number ?? ''
      if(!closingSnapshot || !normalizeHistoricalDorsal(sourceNumber)) return true
    }
  }
  return false
}

export function getHistoricalPlayerStats(career, playerId, excludedSeasonIds = []){
  const total = {matches:0, goals:0, assists:0, cleanSheets:0, averageRating:0}
  let weightedRating = 0
  const excludedIds = new Set(excludedSeasonIds.map(playerIdKey))
  for(const season of career?.seasons || []){
    if(excludedIds.has(playerIdKey(season.id))) continue
    const seasonStats = aggregateCompetitionStats(season.playerCompetitionStats?.[playerId])
    total.matches += seasonStats.matches
    total.goals += seasonStats.goals
    total.assists += seasonStats.assists
    total.cleanSheets += seasonStats.cleanSheets
    weightedRating += seasonStats.averageRating * seasonStats.matches
  }
  total.averageRating = total.matches ? weightedRating / total.matches : 0
  return total
}
